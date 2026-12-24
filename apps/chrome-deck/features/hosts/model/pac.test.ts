import { describe, expect, it } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { buildHostOverridePac } from "./pac";

function group(hostnames: string[], ip = "10.0.0.1", enabled = true): HostOverrideGroup {
  return { id: hostnames.join(), ip, description: "", hostnames, enabled };
}

/** Runs the script the way Chrome does. */
function proxyFor(groups: HostOverrideGroup[], url: string, helperPort?: number): string {
  const script = buildHostOverridePac(groups, helperPort)!;
  const find = new Function(`${script}; return FindProxyForURL;`)() as (
    url: string,
    host: string,
  ) => string;
  return find(url, /^\w+:\/\/([^/:]+)/.exec(url)![1]!);
}

const groups = [
  group(["app.acme.dev", "*.shop.test"]),
  group(["a.shop.test", "*.test"], "10.0.0.2"),
  group(["six.acme.dev"], "fd00::1"),
  group(["off.acme.dev"], "10.0.0.3", false),
];

describe("buildHostOverridePac without the helper", () => {
  it("connects plain HTTP to the group's IP, on the port of the address", () => {
    expect(proxyFor(groups, "http://app.acme.dev/")).toBe("PROXY 10.0.0.1:80");
    expect(proxyFor(groups, "http://app.acme.dev:8080/x?u=http://a:9/")).toBe(
      "PROXY 10.0.0.1:8080",
    );
    expect(proxyFor(groups, "http://app.acme.dev/x:99")).toBe("PROXY 10.0.0.1:80");
    expect(proxyFor(groups, "http://APP.acme.dev./")).toBe("PROXY 10.0.0.1:80");
    expect(proxyFor(groups, "http://six.acme.dev/")).toBe("PROXY [fd00::1]:80");
  });

  it("prefers an exact name, then the first matching wildcard", () => {
    expect(proxyFor(groups, "http://a.shop.test/")).toBe("PROXY 10.0.0.2:80");
    expect(proxyFor(groups, "http://b.shop.test/")).toBe("PROXY 10.0.0.1:80");
    expect(proxyFor(groups, "http://other.test/")).toBe("PROXY 10.0.0.2:80");
  });

  it("refuses HTTPS and WebSockets instead of reaching the real server", () => {
    for (const scheme of ["https", "wss", "ws"]) {
      expect(proxyFor(groups, `${scheme}://app.acme.dev/`)).toBe("PROXY 127.0.0.1:1");
    }
  });
});

describe("buildHostOverridePac", () => {
  it("sends every routed scheme to the helper once it runs", () => {
    for (const scheme of ["http", "https", "wss"]) {
      expect(proxyFor(groups, `${scheme}://app.acme.dev:81/`, 4000)).toBe("PROXY 127.0.0.1:4000");
    }
  });

  it("leaves every other name alone", () => {
    for (const host of ["acme.dev", "x.app.acme.dev", "off.acme.dev", "constructor"]) {
      expect(proxyFor(groups, `http://${host}/`)).toBe("DIRECT");
      expect(proxyFor(groups, `https://${host}/`, 4000)).toBe("DIRECT");
    }
  });

  it("needs no script when nothing is on", () => {
    expect(buildHostOverridePac([])).toBeUndefined();
    expect(buildHostOverridePac([group(["app.acme.dev"], "10.0.0.1", false)])).toBeUndefined();
  });
});

describe("buildHostOverridePac for names that only some tabs route", () => {
  const run = (script: string | undefined, host: string) =>
    (new Function(`${script}; return FindProxyForURL;`)() as (url: string, host: string) => string)(
      `https://${host}/`,
      host,
    );

  it("sends every tab's traffic for them to the helper", () => {
    const script = buildHostOverridePac([], 4000, ["app.acme.dev", "*.shop.test"]);
    expect(run(script, "app.acme.dev")).toBe("PROXY 127.0.0.1:4000");
    expect(run(script, "a.shop.test")).toBe("PROXY 127.0.0.1:4000");
    expect(run(script, "acme.dev")).toBe("DIRECT");
  });

  it("leaves them alone without the helper", () => {
    expect(buildHostOverridePac([], undefined, ["app.acme.dev"])).toBeUndefined();
    expect(run(buildHostOverridePac(groups, undefined, ["x.dev"]), "x.dev")).toBe("DIRECT");
  });
});
