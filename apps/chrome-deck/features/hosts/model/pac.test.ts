import { describe, expect, it } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { buildHostOverridePac } from "./pac";

function group(hostnames: string[], enabled = true): HostOverrideGroup {
  return { id: hostnames.join(), ip: "10.0.0.1", description: "", hostnames, enabled };
}

/** Runs the script the way Chrome does. */
function proxyFor(groups: HostOverrideGroup[], host: string): string {
  const script = buildHostOverridePac(groups, 4000)!;
  const find = new Function(`${script}; return FindProxyForURL;`)() as (
    url: string,
    host: string,
  ) => string;
  return find(`https://${host}/`, host);
}

describe("buildHostOverridePac", () => {
  const groups = [group(["app.acme.dev", "*.shop.test"]), group(["off.acme.dev"], false)];

  it("proxies routed names without a direct fallback", () => {
    expect(proxyFor(groups, "app.acme.dev")).toBe("PROXY 127.0.0.1:4000");
    expect(proxyFor(groups, "APP.acme.dev.")).toBe("PROXY 127.0.0.1:4000");
    expect(proxyFor(groups, "a.b.shop.test")).toBe("PROXY 127.0.0.1:4000");
  });

  it("leaves every other name alone", () => {
    for (const host of [
      "acme.dev",
      "x.app.acme.dev",
      "shop.test",
      "myshop.test",
      "off.acme.dev",
      "constructor",
    ]) {
      expect(proxyFor(groups, host)).toBe("DIRECT");
    }
  });

  it("needs no script when nothing is on", () => {
    expect(buildHostOverridePac([])).toBeUndefined();
    expect(buildHostOverridePac([group(["app.acme.dev"], false)])).toBeUndefined();
  });

  it("stays the same when only an IP changes", () => {
    const moved = groups.map((entry) => ({ ...entry, ip: "10.0.0.2" }));
    expect(buildHostOverridePac(moved)).toBe(buildHostOverridePac(groups));
  });
});
