import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { HOST_HELPER_NAME } from "@browser-deck/deck/shared/messaging/host-helper-protocol";

const SCRIPT_NAME = "tabdeck-host-helper.mjs";
const MANIFEST_NAME = `${HOST_HELPER_NAME}.json`;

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
  /** Runs `reg` on Windows. Returns what it printed, or undefined when it failed. */
  registry?: (args: string[]) => string | undefined;
}

/** What is registered on this computer. */
export interface Installation {
  files: string[];
  registryKeys: string[];
  /** The only extensions that may start the helper. */
  extensionIds: string[];
}

function runRegistry(args: string[]): string | undefined {
  // By its full path: Windows would otherwise look in the current folder first.
  const program = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
  const { status, stdout } = spawnSync(program, args, { encoding: "utf8", windowsHide: true });
  return status === 0 ? stdout : undefined;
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

/** Every manifest an install can have written, for `status` and `uninstall`. */
function manifestFiles(target: InstallTarget): string[] {
  if (target.platform === "win32") {
    return [path.join(installDir(target), MANIFEST_NAME)];
  }
  const folders = [
    ...manifestDirs({ ...target, userDataDir: undefined }),
    ...(target.userDataDir ? manifestDirs(target) : []),
  ];
  return folders.map((folder) => path.join(folder, MANIFEST_NAME));
}

/** The helper's own files. */
function helperFiles(target: InstallTarget): { script: string; launcher: string } {
  const dir = installDir(target);
  return {
    script: path.join(dir, SCRIPT_NAME),
    launcher: path.join(
      dir,
      target.platform === "win32" ? "tabdeck-host-helper.bat" : "tabdeck-host-helper",
    ),
  };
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

/** Copies the helper to the user's own folder and registers it. Returns everything it wrote. */
export function install(script: string, extensionId: string, target: InstallTarget): Installation {
  if (!/^[a-p]{32}$/.test(extensionId)) {
    throw new Error("Copy the whole command from TabDeck: the extension's id is missing.");
  }
  const windows = target.platform === "win32";
  const dir = installDir(target);
  const { script: installed, launcher } = helperFiles(target);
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
    const file = path.join(folder, MANIFEST_NAME);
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
  const written = (manifests: string[], registryKeys: string[]): Installation => ({
    files: [installed, launcher, ...manifests],
    registryKeys,
    extensionIds: extensionIdsIn(manifests),
  });
  if (!windows) {
    return written(manifestDirs(target).map(writeManifest), []);
  }
  const manifest = writeManifest(dir);
  const registry = target.registry ?? runRegistry;
  const added = WINDOWS_KEYS.map((key) => registryKey(key)).filter(
    (key) => registry(["add", key, "/ve", "/t", "REG_SZ", "/d", manifest, "/f"]) !== undefined,
  );
  if (added.length === 0) {
    throw new Error("Windows refused the registry entry that tells Chrome about the helper.");
  }
  return written([manifest], added);
}

function extensionIdsIn(manifests: readonly string[]): string[] {
  const ids = manifests
    .flatMap(allowedOrigins)
    .map((origin) => origin.replace(/^chrome-extension:\/\/|\/$/g, ""));
  return [...new Set(ids)];
}

/** What is installed now. Changes nothing. */
export function findInstallation(target: InstallTarget): Installation {
  const registry = target.registry ?? runRegistry;
  const manifests = manifestFiles(target).filter((file) => existsSync(file));
  const { script, launcher } = helperFiles(target);
  return {
    files: [...[script, launcher].filter((file) => existsSync(file)), ...manifests],
    registryKeys:
      target.platform === "win32"
        ? WINDOWS_KEYS.map(registryKey).filter((key) => registry(["query", key]) !== undefined)
        : [],
    extensionIds: extensionIdsIn(manifests),
  };
}

/** The command that undoes the install. It runs the installed copy, so no download is needed. */
export function uninstallCommand(target: InstallTarget): string {
  const { script } = helperFiles(target);
  // Single quotes: both PowerShell and a POSIX shell leave `$` alone between them.
  const quote = (text: string) =>
    target.platform === "win32" ? `'${text.replaceAll("'", "''")}'` : shellQuote(text);
  const folder = target.userDataDir
    ? ` --user-data-dir=${quote(path.resolve(target.userDataDir))}`
    : "";
  return `node ${quote(script)} uninstall${folder}`;
}

function registryKey(browser: string): string {
  return `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${HOST_HELPER_NAME}`;
}

/** Removes a folder only when nothing is in it. */
function removeEmptyFolder(folder: string): boolean {
  try {
    rmdirSync(folder);
    return true;
  } catch {
    return false;
  }
}

/** Removes the keys above ours that hold nothing, as for a browser that is not installed. */
function removeEmptyParents(key: string, registry: (args: string[]) => string | undefined): void {
  const parent = key.slice(0, key.lastIndexOf("\\"));
  if (parent === "HKCU\\Software" || registry(["query", parent])?.trim() !== "") {
    return;
  }
  if (registry(["delete", parent, "/f"]) !== undefined) {
    removeEmptyParents(parent, registry);
  }
}

/** Removes everything `install` made, and nothing else. Returns what is still there. */
export function uninstall(target: InstallTarget): Installation {
  const { files, registryKeys } = findInstallation(target);
  const registry = target.registry ?? runRegistry;
  for (const key of registryKeys) {
    if (registry(["delete", key, "/f"]) !== undefined) {
      removeEmptyParents(key, registry);
    }
  }
  for (const file of files) {
    try {
      rmSync(file, { force: true });
    } catch {
      // Reported below, so the rest is still removed.
    }
  }
  if (target.platform !== "win32") {
    for (const file of files.filter((name) => path.basename(name) === MANIFEST_NAME)) {
      const folder = path.dirname(file);
      if (removeEmptyFolder(folder)) {
        removeEmptyFolder(path.dirname(folder));
      }
    }
  }
  removeEmptyFolder(installDir(target));
  return findInstallation(target);
}
