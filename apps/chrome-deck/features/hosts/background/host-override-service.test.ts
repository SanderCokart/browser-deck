import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { hostHelperSetup } from "../model/helper-setup";
import type { ProxyControl } from "./chrome-proxy";
import type { HostHelperState } from "./host-helper";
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
  report: { type: "report", id: 1, protocolVersion: 1, port: 4000, proxies: [] },
};
const off = { ...staging, enabled: false };

let stored: unknown;
let pac: string | undefined;
let control: ProxyControl;
let state: HostHelperState;
const calls: string[] = [];
const onChanged = vi.fn();
const setIndicator = vi.fn(async () => undefined);
const sync = vi.fn(async (_groups: HostOverrideGroup[]) => {
  calls.push("routes");
  return state;
});

function service() {
  return createHostOverrideService({
    helper: { sync },
    helperSetup: (reason) => hostHelperSetup({ id: "x", url: "u" }, reason),
    onChanged,
    proxy: {
      set: async (next) => {
        calls.push("pac");
        pac = next;
      },
      control: async () => control,
    },
    read: async () => stored,
    write: async (groups) => {
      stored = groups;
    },
    setIndicator,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  stored = undefined;
  pac = undefined;
  control = "controlled_by_this_extension";
  state = running;
});

describe("host override service", () => {
  it("saves, gives the helper its routes, then points Chrome at it", async () => {
    await expect(service().setOverrides([staging])).resolves.toEqual([staging]);
    expect(stored).toEqual([staging]);
    expect(sync).toHaveBeenCalledWith([staging]);
    expect(pac).toContain("127.0.0.1:4000");
    expect(calls).toEqual(["routes", "pac"]);
    expect(setIndicator).toHaveBeenCalledWith("Staging (10.0.0.12): app.acme.dev");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("gives Chrome its proxy setting back once every group is off", async () => {
    const hosts = service();
    await hosts.setOverrides([staging]);
    await hosts.setOverrides([off]);
    expect(pac).toBeUndefined();
    expect(sync).toHaveBeenLastCalledWith([]);
    expect(setIndicator).toHaveBeenLastCalledWith("");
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

  it("explains what stands in the way", async () => {
    stored = [staging];
    const hosts = service();
    state = { kind: "failed", error: "Native host has exited." };
    expect((await hosts.getStatus()).problem).toMatch(/helper stopped.*has exited/);
    state = {
      kind: "running",
      report: { type: "report", id: 1, protocolVersion: 1, proxies: [], error: "No port." },
    };
    expect((await hosts.getStatus()).problem).toBe("No port.");
    control = "controlled_by_other_extensions";
    expect((await hosts.getStatus()).problem).toMatch(/Another extension/);
  });

  it("reports nothing wrong, and asks nobody, while no route is on", async () => {
    stored = [off];
    state = { kind: "missing" };
    await expect(service().getStatus()).resolves.toEqual({ logPath: "", proxies: [] });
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
