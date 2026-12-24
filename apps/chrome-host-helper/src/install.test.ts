import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { install, launcherScript, uninstall, type InstallTarget } from "./install";

const ID = "a".repeat(32);
const OTHER_ID = "b".repeat(32);
const FILE = "com.tabdeck.host_helper.json";

let home: string;
let script: string;
beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "tabdeck helper '"));
  script = path.join(home, "download.mjs");
  writeFileSync(script, "console.log(process.argv[2])");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const target = (platform: NodeJS.Platform, more: Partial<InstallTarget> = {}): InstallTarget => ({
  ...{ platform, home, env: {}, node: process.execPath },
  ...more,
});
const readManifest = (file: string) =>
  JSON.parse(readFileSync(file, "utf8")) as { path: string; allowed_origins: string[] };

describe("install", () => {
  // Windows has no file modes or `sh`.
  it.skipIf(process.platform === "win32").each([
    ["linux", ".config/chromium"],
    ["darwin", "Library/Application Support/Google/Chrome"],
  ] as const)("registers a launcher that runs, on %s", (platform, browserDir) => {
    mkdirSync(path.join(home, browserDir), { recursive: true });
    const places = install(script, ID, target(platform));
    expect(places).toEqual([path.join(home, browserDir, "NativeMessagingHosts", FILE)]);
    const manifest = readManifest(places[0]!);
    expect(manifest.allowed_origins).toEqual([`chrome-extension://${ID}/`]);
    expect(statSync(manifest.path).mode & 0o111).toBe(0o111);
    // As Chrome starts it: no shell profile, so no `node` on the PATH.
    const run = spawnSync(manifest.path, { env: { PATH: "/usr/bin:/bin" }, encoding: "utf8" });
    expect(run.stdout.trim()).toBe("serve");
  });

  it("keeps other copies of the extension allowed, and assumes Chrome when none is found", () => {
    install(script, ID, target("linux"));
    const [place] = install(script, OTHER_ID, target("linux"));
    install(script, OTHER_ID, target("linux"));
    expect(place).toContain("google-chrome");
    expect(readManifest(place!).allowed_origins).toEqual([
      `chrome-extension://${ID}/`,
      `chrome-extension://${OTHER_ID}/`,
    ]);
  });

  it("uses the registry on Windows", () => {
    const registry = vi.fn((_args: string[]) => true);
    const windows = target("win32", { registry, env: { LOCALAPPDATA: path.join(home, "local") } });
    install(script, ID, windows);
    const manifest = path.join(home, "local", "TabDeck", FILE);
    expect(registry.mock.calls[0]![0]).toEqual([
      "add",
      "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.tabdeck.host_helper",
      ...["/ve", "/t", "REG_SZ", "/d", manifest, "/f"],
    ]);
    expect(readManifest(manifest).path).toMatch(/\.bat$/);

    uninstall(windows);
    expect(registry.mock.lastCall![0][0]).toBe("delete");
    expect(existsSync(manifest)).toBe(false);
    registry.mockReturnValue(false);
    expect(() => install(script, ID, windows)).toThrow(/registry/);
  });

  it("refuses a command without the extension's id", () => {
    expect(() => install(script, "", target("linux"))).toThrow(/Copy the whole command/);
    expect(existsSync(path.join(home, ".local"))).toBe(false);
  });

  it("uninstalls what it made", () => {
    const [place] = install(script, ID, target("linux"));
    const { path: launcher } = readManifest(place!);
    uninstall(target("linux"));
    expect([place!, launcher].map((file) => existsSync(file))).toEqual([false, false]);
    expect(existsSync(script)).toBe(true);
  });
});

describe("launcherScript for Windows", () => {
  it("quotes Node's path and changes the code page only when it has to", () => {
    const plain = launcherScript("win32", "C:\\Program Files\\nodejs\\node.exe");
    expect(plain).toContain('"C:\\Program Files\\nodejs\\node.exe" "%~dp0tabdeck-host-helper.mjs"');
    expect(plain).not.toContain("chcp");
    expect(launcherScript("win32", "C:\\Users\\Zoë\\node.exe")).toContain("chcp 65001 >nul");
  });
});
