import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import type { HostRoutesResult } from "@/features/bridge/model/chrome-bridge-messages";
import type { ProxyControl } from "./chrome-proxy";
import { createHostOverrideService } from "./host-override-service";

const staging: HostOverrideGroup = {
  id: "s",
  ip: "10.0.0.12",
  description: "Staging",
  hostnames: ["app.acme.dev"],
  enabled: true,
};
const off = { ...staging, enabled: false };

let stored: unknown;
let pac: string | undefined;
let control: ProxyControl;
let sent: HostRoutesResult;
let paired: boolean;
const calls: string[] = [];
const reconnect = vi.fn();
const onChanged = vi.fn();
const setIndicator = vi.fn(async () => undefined);
const sendRoutes = vi.fn(async (_groups: HostOverrideGroup[]) => {
  calls.push("routes");
  return sent;
});

function service() {
  return createHostOverrideService({
    sendRoutes,
    isPaired: async () => paired,
    reconnect,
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
  paired = true;
  sent = { ok: true, report: { proxies: [] } };
});

describe("host override service", () => {
  it("saves, gives the server its routes, then points Chrome at it", async () => {
    await expect(service().setOverrides([staging])).resolves.toEqual([staging]);
    expect(stored).toEqual([staging]);
    expect(sendRoutes).toHaveBeenCalledWith([staging]);
    expect(pac).toContain("app.acme.dev");
    expect(calls).toEqual(["routes", "pac"]);
    expect(setIndicator).toHaveBeenCalledWith("Staging (10.0.0.12): app.acme.dev");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("gives Chrome its proxy setting back once every group is off", async () => {
    const hosts = service();
    await hosts.setOverrides([staging]);
    await hosts.setOverrides([off]);
    expect(pac).toBeUndefined();
    expect(sendRoutes).toHaveBeenLastCalledWith([]);
    expect(setIndicator).toHaveBeenLastCalledWith("");
  });

  it("keeps routed names pointed at the proxy while the server is down", async () => {
    sent = { ok: false };
    const hosts = service();
    await hosts.setOverrides([staging]);
    expect(pac).toContain("app.acme.dev");
    expect((await hosts.getStatus()).problem).toMatch(/not connected/);
    expect(reconnect).toHaveBeenCalledOnce();
  });

  it("explains what stands in the way", async () => {
    stored = [staging];
    const hosts = service();
    sent = { ok: false };
    paired = false;
    expect((await hosts.getStatus()).problem).toMatch(/AI agents \(MCP\)/);
    expect(reconnect).not.toHaveBeenCalled();

    sent = { ok: true, report: { proxies: [], error: "Port taken." } };
    expect((await hosts.getStatus()).problem).toBe("Port taken.");
    control = "controlled_by_other_extensions";
    expect((await hosts.getStatus()).problem).toMatch(/Another extension/);
  });

  it("reports nothing wrong, and asks nobody, while no route is on", async () => {
    stored = [off];
    sent = { ok: false };
    await expect(service().getStatus()).resolves.toEqual({ logPath: "", proxies: [] });
    expect(sendRoutes).not.toHaveBeenCalled();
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
