import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findInstallation,
  install,
  launcherScript,
  uninstall,
  uninstallCommand,
  type InstallTarget,
} from "./install";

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

/** A registry that holds only keys: `reg query` prints what is below one, or fails. */
function fakeRegistry(existing: string[] = []) {
  const keys = new Set<string>();
  const add = (key: string) => {
    const parts = key.split("\\");
    parts.forEach((_part, index) => keys.add(parts.slice(0, index + 1).join("\\")));
  };
  existing.forEach(add);
  const registry = vi.fn(([verb, key = ""]: string[]): string | undefined => {
    if (verb === "add") {
      add(key);
      return "";
    }
    if (!keys.has(key)) {
      return undefined;
    }
    const below = [...keys].filter((name) => name.startsWith(`${key}\\`));
    if (verb === "delete") {
      [key, ...below].forEach((name) => keys.delete(name));
      return "";
    }
    return `\r\n${below.join("\r\n")}`;
  });
  return { keys, registry };
}

describe("install", () => {
  // Windows has no file modes or `sh`.
  it.skipIf(process.platform === "win32").each([
    ["linux", ".config/chromium"],
    ["darwin", "Library/Application Support/Google/Chrome"],
  ] as const)("registers a launcher that runs, on %s", (platform, browserDir) => {
    mkdirSync(path.join(home, browserDir), { recursive: true });
    const { files } = install(script, ID, target(platform));
    expect(files[2]).toBe(path.join(home, browserDir, "NativeMessagingHosts", FILE));
    const manifest = readManifest(files[2]!);
    expect(manifest.allowed_origins).toEqual([`chrome-extension://${ID}/`]);
    expect(statSync(manifest.path).mode & 0o111).toBe(0o111);
    // As Chrome starts it: no shell profile, so no `node` on the PATH.
    const run = spawnSync(manifest.path, { env: { PATH: "/usr/bin:/bin" }, encoding: "utf8" });
    expect(run.stdout.trim()).toBe("serve");
  });

  it("keeps other copies of the extension allowed, and assumes Chrome when none is found", () => {
    install(script, ID, target("linux"));
    install(script, OTHER_ID, target("linux"));
    const { files, extensionIds } = install(script, OTHER_ID, target("linux"));
    const place = files[2];
    expect(extensionIds).toEqual([ID, OTHER_ID]);
    expect(place).toContain("google-chrome");
    expect(readManifest(place!).allowed_origins).toEqual([
      `chrome-extension://${ID}/`,
      `chrome-extension://${OTHER_ID}/`,
    ]);
  });

  it("uses the registry on Windows, and leaves none of its own keys behind", () => {
    const { keys, registry } = fakeRegistry(["HKCU\\Software\\Google\\Chrome\\BLBeacon"]);
    const before = [...keys];
    const windows = target("win32", { registry, env: { LOCALAPPDATA: path.join(home, "local") } });
    const made = install(script, ID, windows);
    const dir = path.join(home, "local", "TabDeck");
    const manifest = path.join(dir, FILE);
    expect(registry.mock.calls[0]![0]).toEqual([
      "add",
      "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.tabdeck.host_helper",
      ...["/ve", "/t", "REG_SZ", "/d", manifest, "/f"],
    ]);
    expect(readManifest(manifest).path).toMatch(/\.bat$/);
    expect(made.registryKeys).toHaveLength(5);
    expect(made.files.map((file) => path.basename(file)).sort()).toEqual(readdirSync(dir).sort());
    expect(findInstallation(windows)).toEqual(made);

    expect(uninstall(windows)).toEqual({ files: [], registryKeys: [], extensionIds: [] });
    expect([...keys]).toEqual(before);
    expect(existsSync(dir)).toBe(false);
  });

  it("says so when Windows refuses the registry", () => {
    const local = { LOCALAPPDATA: path.join(home, "local") };
    const refusing = target("win32", { registry: () => undefined, env: local });
    expect(() => install(script, ID, refusing)).toThrow(/registry/);

    const { registry } = fakeRegistry();
    install(script, ID, target("win32", { registry, env: local }));
    const keeps = (args: string[]) => (args[0] === "delete" ? undefined : registry(args));
    const left = uninstall(target("win32", { registry: keeps, env: local }));
    expect(left.registryKeys).toHaveLength(5);
    expect(left.files).toEqual([]);
  });

  it("refuses a command without the extension's id", () => {
    expect(() => install(script, "", target("linux"))).toThrow(/Copy the whole command/);
    expect(existsSync(path.join(home, ".local"))).toBe(false);
  });

  it("uninstalls what it made, with the folders that leaves empty", () => {
    const config = path.join(home, ".config");
    install(script, ID, target("linux"));
    uninstall(target("linux"));
    expect(readdirSync(config)).toEqual([]);
    expect(existsSync(path.join(home, ".local", "share", "tabdeck"))).toBe(false);
    expect(existsSync(script)).toBe(true);
  });

  it("keeps folders that hold something else, and clears a browser's own data folder too", () => {
    const hosts = path.join(home, ".config", "chromium", "NativeMessagingHosts");
    mkdirSync(hosts, { recursive: true });
    writeFileSync(path.join(hosts, "other.json"), "{}");
    const own = target("linux", { userDataDir: path.join(home, "profile") });
    install(script, ID, target("linux"));
    install(script, ID, own);
    expect(findInstallation(own).files).toHaveLength(4);
    uninstall(own);
    expect(readdirSync(hosts)).toEqual(["other.json"]);
    expect(existsSync(path.join(home, "profile"))).toBe(false);
  });

  it("names a command that removes it without the downloaded file", () => {
    const windows = target("win32", { home: "C:\\Users\\O'Neil", userDataDir: undefined });
    expect(uninstallCommand(windows)).toMatch(
      /^node 'C:.*O''Neil.*tabdeck-host-helper\.mjs' uninstall$/,
    );
    const own = target("linux", { userDataDir: path.join(home, "profile") });
    expect(uninstallCommand(own)).toContain(" uninstall --user-data-dir='");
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
