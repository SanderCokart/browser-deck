import { beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_HELPER_RELEASE } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import { hostOverrideListSchema } from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { createTabValues } from "@/features/deck/background/tab-values";
import { hostHelperSetup } from "../model/helper-setup";
import type { ProxyControl } from "./chrome-proxy";
import type { HelperRoutes, HostHelperState } from "./host-helper";
import { createHostOverrideService } from "./host-override-service";

const staging: HostOverrideGroup = {
  id: "s",
  ip: "10.0.0.12",
  description: "Staging",
  hostnames: ["app.acme.dev"],
  enabled: true,
};
const running: HostHelperState = {
  kind: "running",
  report: {
    type: "report",
    id: 1,
    protocolVersion: 2,
    release: HOST_HELPER_RELEASE,
    port: 4000,
    proxies: [],
  },
};
const off = { ...staging, enabled: false };

/** Two Deck tabs: "d1" is Chrome's tab 11, "d2" is not loaded. */
const LINKS = new Map([["d1", 11]]);

let stored: unknown;
let featureOn = true;
let local: Map<string, unknown>;
let rules: Browser.declarativeNetRequest.Rule[];
let tabStore: Record<string, unknown>;
let pac: string | undefined;
let control: ProxyControl;
let state: HostHelperState;
const calls: string[] = [];
const onChanged = vi.fn();
const setIndicator = vi.fn(async () => undefined);
const sync = vi.fn(async (routes: HelperRoutes | undefined): Promise<HostHelperState> => {
  calls.push("routes");
  return routes ? state : { kind: "missing" };
});
const certificates = vi.fn(async () => state);
const forAllTabs = (groups: HostOverrideGroup[]): HelperRoutes => ({
  ...{ groups, tabs: [], certificateNames: [] },
});

function service() {
  return createHostOverrideService({
    helper: { sync, certificates },
    tabValues: createTabValues("hostOverrides", hostOverrideListSchema, {
      storage: {
        get: async (key) => tabStore[key],
        set: async (key, value) => void (tabStore[key] = value),
      },
      index: async () => ({ links: LINKS, tabs: [] }),
    }),
    tokens: { of: async (ids) => Object.fromEntries(ids.map((id) => [id, `token-of-${id}`])) },
    setRules: async (next) => {
      calls.push("rules");
      rules = next;
    },
    helperSetup: (reason) => hostHelperSetup({ id: "x", url: "u", windows: true }, reason),
    onChanged,
    isEnabled: async () => featureOn,
    proxy: {
      set: async (next) => {
        calls.push("pac");
        pac = next;
      },
      control: async () => control,
    },
    read: async (key) => (key === "globalHostOverrides" ? stored : local.get(key)),
    write: async (key, value) => {
      if (key === "globalHostOverrides") stored = value;
      else local.set(key, value);
    },
    setIndicator,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  stored = undefined;
  featureOn = true;
  local = new Map();
  rules = [];
  tabStore = {};
  pac = undefined;
  control = "controlled_by_this_extension";
  state = running;
});

describe("host override service", () => {
  it("saves, gives the helper its routes, then points Chrome at it", async () => {
    await expect(service().setOverrides([staging])).resolves.toEqual([staging]);
    expect(stored).toEqual([staging]);
    expect(sync).toHaveBeenCalledWith(forAllTabs([staging]));
    expect(pac).toContain("127.0.0.1:4000");
    expect(calls).toEqual(["routes", "rules", "pac"]);
    expect(setIndicator).toHaveBeenCalledWith("Staging (10.0.0.12): app.acme.dev", true, []);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("gives Chrome its proxy setting back once every group is off", async () => {
    const hosts = service();
    await hosts.setOverrides([staging]);
    await hosts.setOverrides([off]);
    expect(pac).toBeUndefined();
    expect(sync).toHaveBeenLastCalledWith(undefined);
    expect(setIndicator).toHaveBeenLastCalledWith("", false, []);
  });

  it("routes plain HTTP itself and offers the setup without a helper", async () => {
    const hosts = service();
    for (const kind of ["missing", "outdated", "restart"] as const) {
      state = { kind };
      await hosts.setOverrides([staging]);
      expect(pac).toContain("10.0.0.12");
      expect(pac).not.toContain("4000");
      const status = await hosts.getStatus();
      expect(status.problem).toBeUndefined();
      expect(status.helperSetup).toMatchObject({
        outdated: kind === "outdated",
        needsRestart: kind === "restart",
      });
    }
  });

  it("starts using a helper that was installed while the editor polls", async () => {
    state = { kind: "missing" };
    const hosts = service();
    await hosts.setOverrides([staging]);
    state = running;
    expect((await hosts.getStatus()).helperSetup).toBeUndefined();
    expect(pac).toContain("127.0.0.1:4000");
  });

  it("offers a newer helper while the installed one keeps routing", async () => {
    state = {
      kind: "running",
      report: { type: "report", id: 1, protocolVersion: 2, port: 4000, proxies: [] },
    };
    const hosts = service();
    await hosts.setOverrides([staging]);
    const status = await hosts.getStatus();
    expect(status.helperSetup).toMatchObject({ outdated: true, stillWorks: true });
    expect(pac).toContain("4000");
  });

  it("uses no route while the feature is off, and says so", async () => {
    const hosts = service();
    await hosts.setOverrides([staging]);
    await hosts.setTabOverrides(11, [staging]);
    featureOn = false;
    await hosts.apply();
    expect(pac).toBeUndefined();
    expect(rules).toEqual([]);
    expect(sync).toHaveBeenLastCalledWith(undefined);
    expect((await hosts.getStatus()).problem).toMatch(/turned off in Settings/);
    await expect(hosts.beforeTabLoads("d1")).resolves.toBeUndefined();
    expect(stored).toEqual([staging]);
    featureOn = true;
    await hosts.apply();
    expect(pac).toContain("app.acme.dev");
  });

  it("explains what stands in the way", async () => {
    stored = [staging];
    const hosts = service();
    state = { kind: "failed", error: "Native host has exited." };
    expect((await hosts.getStatus()).problem).toMatch(/helper stopped.*has exited/);
    state = {
      kind: "running",
      report: {
        type: "report",
        id: 1,
        protocolVersion: 2,
        release: HOST_HELPER_RELEASE,
        proxies: [],
        error: "No port.",
      },
    };
    expect((await hosts.getStatus()).problem).toBe("No port.");
    control = "controlled_by_other_extensions";
    expect((await hosts.getStatus()).problem).toMatch(/Another extension/);
  });

  it("reports nothing wrong, and asks nobody, while no route is on", async () => {
    stored = [off];
    state = { kind: "missing" };
    await expect(service().getStatus()).resolves.toEqual({
      ...{ logPath: "", proxies: [], decryptsTabRoutes: true },
    });
    expect(sync).not.toHaveBeenCalled();
  });

  it("refuses an invalid list without touching what is saved", async () => {
    stored = [staging];
    await expect(
      service().setOverrides([staging, { ...staging, id: "t", ip: "10.0.0.13" }]),
    ).rejects.toThrow(/already routed/);
    expect(stored).toEqual([staging]);
    expect(calls).toEqual([]);
  });

  it("ends on the last of two quick saves", async () => {
    const hosts = service();
    await Promise.all([hosts.setOverrides([staging]), hosts.setOverrides([off])]);
    expect(stored).toEqual([off]);
    expect(pac).toBeUndefined();
  });
});

describe("routes of one tab", () => {
  const withCertificates = (installed: string[], missing: string[]): HostHelperState => ({
    kind: "running",
    report: {
      ...{
        type: "report",
        id: 1,
        protocolVersion: 2,
        release: HOST_HELPER_RELEASE,
        port: 4000,
        proxies: [],
      },
      certificates: { supported: true, installed, missing, unused: [] },
    },
  });
  const actions = () => rules.map((rule) => [rule.action.type, rule.condition.tabIds]);

  it("marks only that tab's requests, before Chrome sends them to the helper", async () => {
    state = withCertificates(["app.acme.dev"], []);
    const hosts = service();
    await expect(hosts.setTabOverrides(11, [staging])).resolves.toEqual([staging]);
    expect(calls).toEqual(["routes", "rules", "pac"]);
    expect(sync).toHaveBeenCalledWith({
      groups: [],
      tabs: [{ token: "token-of-d1", groups: [staging] }],
      certificateNames: ["app.acme.dev"],
    });
    expect(actions()).toEqual([["modifyHeaders", [11]]]);
    expect(rules[0]!.action.requestHeaders).toEqual([
      { header: "x-tabdeck-route", operation: "set", value: "token-of-d1" },
    ]);
    expect(pac).toContain("app.acme.dev");
    expect(setIndicator).toHaveBeenLastCalledWith(expect.stringContaining("One tab"), false, [11]);
  });

  it("matches exactly the routed names", async () => {
    state = withCertificates(["app.acme.dev", "*.shop.test"], []);
    await service().setTabOverrides(11, [
      { ...staging, hostnames: ["app.acme.dev", "*.shop.test"] },
    ]);
    const matches = (url: string) =>
      rules.some((rule) => new RegExp(rule.condition.regexFilter!).test(url));
    for (const url of [
      "https://app.acme.dev/x",
      "ws://app.acme.dev:81/",
      "http://a.b.shop.test/",
    ]) {
      expect(matches(url), url).toBe(true);
    }
    for (const url of [
      "https://x.app.acme.dev/",
      "https://shop.test/",
      "https://appxacme.dev/",
      "https://other.test/?u=https://app.acme.dev/",
    ]) {
      expect(matches(url), url).toBe(false);
    }
  });

  it("blocks HTTPS in that tab until the certificate is trusted", async () => {
    state = withCertificates([], ["app.acme.dev"]);
    await service().setTabOverrides(11, [staging]);
    expect(actions()).toEqual([
      ["modifyHeaders", [11]],
      ["block", [11]],
    ]);
    const block = new RegExp(rules[1]!.condition.regexFilter!);
    expect(block.test("https://app.acme.dev/")).toBe(true);
    expect(block.test("wss://app.acme.dev/")).toBe(true);
    expect(block.test("http://app.acme.dev/")).toBe(false);
  });

  it("blocks that tab, and leaves the others alone, without a helper", async () => {
    state = { kind: "missing" };
    const hosts = service();
    await hosts.setTabOverrides(11, [staging]);
    expect(actions()).toEqual([["block", [11]]]);
    expect(pac).toBeUndefined();
    expect((await hosts.getStatus()).helperSetup).toBeDefined();
  });

  it("keeps a closed tab's routes and gives them back when it opens", async () => {
    state = withCertificates(["app.acme.dev"], []);
    const hosts = service();
    await hosts.setTabOverrides("d2", [staging]);
    expect(rules).toEqual([]);
    await expect(hosts.getAllTabOverrides()).resolves.toEqual([
      { tabId: 0, domId: "d2", groups: [staging] },
    ]);
    await expect(hosts.beforeTabLoads("d1")).resolves.toBeUndefined();
    const prepare = await hosts.beforeTabLoads("d2");
    LINKS.set("d2", 12);
    try {
      await prepare!();
      expect(actions()).toEqual([["modifyHeaders", [12]]]);
      calls.length = 0;
      await hosts.applyTabChanges();
      expect(calls).toEqual([]);
      await expect(hosts.routedPages(async () => "https://app.acme.dev/login")).resolves.toEqual([
        12,
      ]);
      await expect(hosts.routedPages(async () => "https://acme.dev/")).resolves.toEqual([]);
    } finally {
      LINKS.delete("d2");
    }
  });

  it("gives a tab that was closed for good its routes back when it is reopened", async () => {
    const hosts = service();
    await hosts.setTabOverrides("d2", [staging]);
    await hosts.keepForReopen("d2");
    tabStore = {};
    await expect(hosts.getAllTabOverrides()).resolves.toEqual([]);
    await expect(hosts.beforeTabLoads("d2")).resolves.toBeDefined();
    await expect(hosts.getTabOverrides("d2")).resolves.toEqual([staging]);
    // Once: routes removed after that stay removed.
    await hosts.setTabOverrides("d2", []);
    await expect(hosts.beforeTabLoads("d2")).resolves.toBeUndefined();
  });

  it("copies a tab's routes to its duplicate, and nothing when it has none", async () => {
    const hosts = service();
    await hosts.setTabOverrides("d2", [staging]);
    await hosts.copyTabOverrides("d2", "d3");
    await expect(hosts.getTabOverrides("d3")).resolves.toEqual([staging]);
    await hosts.copyTabOverrides("d4", "d5");
    await expect(hosts.getTabOverrides("d5")).resolves.toEqual([]);
  });

  it("offers to remove a certificate after the last route is gone", async () => {
    state = withCertificates(["app.acme.dev"], []);
    const hosts = service();
    await hosts.setTabOverrides(11, [staging]);
    await hosts.setTabOverrides(11, []);
    expect(tabStore["deckTabValues:hostOverrides"]).toEqual({});
    expect((await hosts.getStatus()).certificates?.unused).toEqual(["app.acme.dev"]);

    state = withCertificates([], []);
    const status = await hosts.changeCertificates("removeCertificates");
    expect(certificates).toHaveBeenCalledWith("removeCertificates");
    expect(status.certificates).toBeUndefined();
    expect(sync).toHaveBeenLastCalledWith(undefined);
  });

  it("refuses localhost, which Chrome never sends to a proxy", async () => {
    await expect(
      service().setTabOverrides(11, [{ ...staging, hostnames: ["app.localhost"] }]),
    ).rejects.toThrow(/cannot be routed/);
  });
});
