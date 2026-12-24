import { X509Certificate } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCertificate } from "./certificate";
import { CertificateStore } from "./certificate-store";
import { windowsTrust, type SystemTrust } from "./system-trust";

describe("createCertificate", () => {
  it("is valid for its hostnames only, and is no authority", () => {
    const { cert } = createCertificate(["app.acme.dev", "*.shop.test"], 90);
    const parsed = new X509Certificate(cert);
    expect(parsed.verify(parsed.publicKey)).toBe(true);
    expect(parsed.ca).toBe(false);
    expect(parsed.subject).toContain("TabDeck: app.acme.dev and 1 more");
    expect(parsed.subjectAltName).toBe("DNS:app.acme.dev, DNS:*.shop.test");
    expect(parsed.checkHost("app.acme.dev")).toBe("app.acme.dev");
    expect(parsed.checkHost("a.shop.test")).toBeTruthy();
    expect(parsed.checkHost("other.dev")).toBeUndefined();
    const days = (Date.parse(parsed.validTo) - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(90);
  });

  it("keeps the shown name within the 64 characters X.509 allows", () => {
    const { cert } = createCertificate([`${"a".repeat(60)}.example.com`, "b.test"], 1);
    const name = /CN=(.*)/.exec(new X509Certificate(cert).subject)![1]!;
    expect(name.length).toBeLessThanOrEqual(64);
  });
});

describe("CertificateStore", () => {
  let dir: string;
  let trusted: Set<string>;
  let answer: boolean;
  let system: SystemTrust;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "tabdeck-certificates-"));
    trusted = new Set();
    answer = true;
    system = {
      has: async (thumbprint) => trusted.has(thumbprint),
      add: vi.fn(async (file: string) => {
        if (answer) trusted.add(path.basename(file, ".crt"));
        return answer;
      }),
      remove: async (thumbprint) => answer && trusted.delete(thumbprint),
    };
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("asks once for every new name together, and finds them after a restart", async () => {
    const store = new CertificateStore(dir, system);
    expect(store.status(["a.test", "*.b.test"]).missing).toEqual(["a.test", "*.b.test"]);
    await store.trust(["a.test", "*.b.test"]);
    await store.trust(["a.test", "*.b.test"]);
    expect(system.add).toHaveBeenCalledOnce();

    const next = new CertificateStore(dir, system);
    expect(next.find("a.test")).toBeUndefined();
    await next.refresh();
    expect(next.find("a.test")?.hostnames).toEqual(["a.test", "*.b.test"]);
    expect(next.find("x.b.test")).toBeDefined();
    // A certificate's wildcard is one level deep.
    expect(next.find("y.x.b.test")).toBeUndefined();
    expect(next.status(["a.test", "c.test"])).toEqual({
      ...{ supported: true, installed: ["a.test"], missing: ["c.test"], unused: [] },
    });
  });

  it("keeps no key when the user says no", async () => {
    answer = false;
    const store = new CertificateStore(dir, system);
    await expect(store.trust(["a.test"])).rejects.toThrow(/did not add/);
    expect(readdirSync(dir)).toEqual([]);
    expect(store.find("a.test")).toBeUndefined();
  });

  it("stops using a certificate that was removed from the system", async () => {
    const store = new CertificateStore(dir, system);
    await store.trust(["a.test"]);
    trusted.clear();
    await store.refresh();
    expect(store.status(["a.test"]).missing).toEqual(["a.test"]);
  });

  it("removes only what no route uses", async () => {
    const store = new CertificateStore(dir, system);
    await store.trust(["a.test"]);
    await store.trust(["b.test"]);
    expect(store.status(["a.test"]).unused).toEqual(["b.test"]);
    await store.removeUnused(["a.test"]);
    expect(trusted.size).toBe(1);
    expect(readdirSync(dir)).toHaveLength(1);
    expect(store.isInstalled("a.test")).toBe(true);
    answer = false;
    await expect(store.removeUnused()).rejects.toThrow(/did not remove/);
    expect(store.isInstalled("a.test")).toBe(true);
  });

  it("deletes every key when uninstalling, and names what is still trusted", async () => {
    const own = path.join(dir, "certificates");
    const store = new CertificateStore(own, system);
    await store.trust(["a.test"]);
    await store.trust(["b.test"]);
    expect(store.list().map((entry) => entry.trusted)).toEqual([true, true]);
    // The user removed one in Windows and says no to the other.
    trusted.delete(store.list()[0]!.thumbprint);
    answer = false;
    const left = await new CertificateStore(own, system).removeAll();
    expect(left.map((entry) => entry.hostnames)).toEqual([["b.test"]]);
    expect(existsSync(own)).toBe(false);
  });

  it("says so where certificates do not work yet", async () => {
    const store = new CertificateStore(dir, undefined);
    expect(store.status(["a.test"]).supported).toBe(false);
    await expect(store.trust(["a.test"])).rejects.toThrow(/only work on Windows/);
  });
});

it("uses the user's own root list on Windows, never the computer's", async () => {
  const run = vi.fn(async (_args: string[], _asksUser: boolean) => true);
  const trust = windowsTrust(run);
  await trust.add("x.crt");
  await trust.has("AB");
  await trust.remove("AB");
  expect(
    run.mock.calls.map(([args, asksUser]) => `${args.join(" ")}${asksUser ? " (asks)" : ""}`),
  ).toEqual([
    "-user -addstore Root x.crt (asks)",
    "-user -store Root AB",
    "-user -delstore Root AB (asks)",
  ]);
});
