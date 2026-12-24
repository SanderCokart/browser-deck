import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { HOST_HELPER_NAME } from "@browser-deck/deck/shared/messaging/host-helper-protocol";

const SCRIPT_NAME = "tabdeck-host-helper.mjs";

/** Where Chromium browsers keep a user's data, relative to the platform's config folder. */
const MAC_BROWSERS = [
  "Google/Chrome",
  "Google/Chrome Beta",
  "Google/Chrome Dev",
  "Google/Chrome Canary",
  "Google/Chrome for Testing",
  "Chromium",
  "Microsoft Edge",
  "BraveSoftware/Brave-Browser",
  "Vivaldi",
  "Arc/User Data",
];
const LINUX_BROWSERS = [
  "google-chrome",
  "google-chrome-beta",
  "google-chrome-unstable",
  "google-chrome-for-testing",
  "chromium",
  "microsoft-edge",
  "BraveSoftware/Brave-Browser",
  "vivaldi",
];
const WINDOWS_KEYS = [
  "Google\\Chrome",
  "Chromium",
  "Microsoft\\Edge",
  "BraveSoftware\\Brave-Browser",
  "Vivaldi",
];

export interface InstallTarget {
  platform: NodeJS.Platform;
  home: string;
  env: Partial<Record<string, string>>;
  /** The Node.js that runs the helper. */
  node: string;
  /** Only for browsers started with their own `--user-data-dir`. */
  userDataDir?: string | undefined;
  /** Runs `reg` on Windows. Returns whether it worked. */
  registry?: (args: string[]) => boolean;
}

function runRegistry(args: string[]): boolean {
  return spawnSync("reg", args, { stdio: "ignore", windowsHide: true }).status === 0;
}

/** The helper's own folder. */
export function installDir({ platform, home, env }: InstallTarget): string {
  if (platform === "win32") {
    return path.join(env.LOCALAPPDATA ?? path.join(home, "AppData", "Local"), "TabDeck");
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", "TabDeck");
  }
  return path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), "tabdeck");
}

/** The folders each browser looks for native messaging hosts in. Not used on Windows. */
function manifestDirs({ platform, home, env, userDataDir }: InstallTarget): string[] {
  if (userDataDir) {
    return [path.join(path.resolve(userDataDir), "NativeMessagingHosts")];
  }
  const mac = platform === "darwin";
  const base = mac
    ? path.join(home, "Library", "Application Support")
    : env.XDG_CONFIG_HOME || path.join(home, ".config");
  const all = (mac ? MAC_BROWSERS : LINUX_BROWSERS).map((name) => path.join(base, name));
  const found = all.filter((dir) => existsSync(dir));
  return (found.length > 0 ? found : all.slice(0, 1)).map((dir) =>
    path.join(dir, "NativeMessagingHosts"),
  );
}

const shellQuote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * What Chrome runs. It gets no shell profile, so `node` is not on its PATH:
 * the Node.js that ran the installer is named, with the usual places as a
 * fallback for when an upgrade moved it.
 */
export function launcherScript(platform: NodeJS.Platform, node: string): string {
  if (platform === "win32") {
    const quoted = `"${node.replaceAll("%", "%%")}"`;
    return [
      "@echo off",
      // Only when needed: batch files are read in the old DOS code page.
      ...(/[^\x20-\x7e]/.test(node) ? ["chcp 65001 >nul"] : []),
      `if exist ${quoted} (`,
      `  ${quoted} "%~dp0${SCRIPT_NAME}" serve`,
      ") else (",
      `  node "%~dp0${SCRIPT_NAME}" serve`,
      ")",
      "",
    ].join("\r\n");
  }
  return `#!/bin/sh
dir=$(cd "$(dirname "$0")" && pwd)
for node in ${shellQuote(node)} /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
  if [ -x "$node" ]; then
    exec "$node" "$dir/${SCRIPT_NAME}" serve
  fi
done
exec node "$dir/${SCRIPT_NAME}" serve
`;
}

/** Extensions an earlier install already allowed, such as another build of TabDeck. */
function allowedOrigins(manifestPath: string): string[] {
  try {
    const { allowed_origins: origins } = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      allowed_origins?: unknown;
    };
    return Array.isArray(origins) ? origins.filter((origin) => typeof origin === "string") : [];
  } catch {
    return [];
  }
}

/** Copies the helper to the user's own folder and registers it. Returns where Chrome will look. */
export function install(script: string, extensionId: string, target: InstallTarget): string[] {
  if (!/^[a-p]{32}$/.test(extensionId)) {
    throw new Error("Copy the whole command from TabDeck: the extension's id is missing.");
  }
  const windows = target.platform === "win32";
  const dir = installDir(target);
  const installed = path.join(dir, SCRIPT_NAME);
  const launcher = path.join(dir, windows ? "tabdeck-host-helper.bat" : "tabdeck-host-helper");
  mkdirSync(dir, { recursive: true });
  if (path.resolve(script) !== path.resolve(installed)) {
    copyFileSync(script, installed);
  }
  writeFileSync(launcher, launcherScript(target.platform, target.node));
  if (!windows) {
    chmodSync(launcher, 0o755);
  }

  const writeManifest = (folder: string) => {
    mkdirSync(folder, { recursive: true });
    const file = path.join(folder, `${HOST_HELPER_NAME}.json`);
    const origins = new Set([...allowedOrigins(file), `chrome-extension://${extensionId}/`]);
    const manifest = {
      name: HOST_HELPER_NAME,
      description: "TabDeck host overrides",
      path: launcher,
      type: "stdio",
      allowed_origins: [...origins],
    };
    writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    return file;
  };
  if (!windows) {
    return manifestDirs(target).map(writeManifest);
  }
  const manifest = writeManifest(dir);
  const registry = target.registry ?? runRegistry;
  const added = WINDOWS_KEYS.map((key) => registryKey(key)).filter((key) =>
    registry(["add", key, "/ve", "/t", "REG_SZ", "/d", manifest, "/f"]),
  );
  if (added.length === 0) {
    throw new Error("Windows refused the registry entry that tells Chrome about the helper.");
  }
  return added;
}

function registryKey(browser: string): string {
  return `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${HOST_HELPER_NAME}`;
}

/** Removes everything `install` made, and nothing else. */
export function uninstall(target: InstallTarget): void {
  const dir = installDir(target);
  const manifest = `${HOST_HELPER_NAME}.json`;
  if (target.platform === "win32") {
    const registry = target.registry ?? runRegistry;
    for (const key of WINDOWS_KEYS) {
      registry(["delete", registryKey(key), "/f"]);
    }
    rmSync(path.join(dir, manifest), { force: true });
  } else {
    for (const folder of manifestDirs(target)) {
      rmSync(path.join(folder, manifest), { force: true });
    }
  }
  for (const name of [SCRIPT_NAME, "tabdeck-host-helper", "tabdeck-host-helper.bat"]) {
    rmSync(path.join(dir, name), { force: true });
  }
}
