// Starts the installed Zen Browser on a throwaway profile and drives it over
// Marionette, Firefox's own automation protocol. Needs nothing but Node.
// Used by verify-zen.mjs.

/* global document -- in functions that run inside Zen */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

export const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

export async function until(fn, label, timeout = 10_000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
      lastError = undefined;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

/** The Zen to test: `ZEN_BINARY`, else the usual install places. */
export function findZen() {
  const fromEnv = process.env.ZEN_BINARY;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : undefined;
  const { ProgramFiles = "C:\\Program Files", LOCALAPPDATA = "", HOME = "" } = process.env;
  const places = {
    win32: [
      path.join(ProgramFiles, "Zen Browser", "zen.exe"),
      path.join(LOCALAPPDATA, "Programs", "Zen Browser", "zen.exe"),
    ],
    darwin: ["/Applications/Zen.app/Contents/MacOS/zen"],
    linux: ["/usr/bin/zen-browser", "/opt/zen/zen", path.join(HOME, ".local/bin/zen")],
  };
  return places[process.platform]?.find((file) => existsSync(file));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// `default-browser-agent.enabled` and `datareporting.healthreport.uploadEnabled`
// are left out on purpose: Firefox copies those two into the Windows registry,
// where they would outlive the profile.
const PREFS = {
  "app.normandy.enabled": false,
  "app.update.disabledForTesting": true,
  "browser.aboutwelcome.enabled": false,
  "browser.sessionstore.resume_from_crash": false,
  "browser.shell.checkDefaultBrowser": false,
  "browser.startup.homepage": "about:blank",
  "browser.startup.page": 0,
  "browser.taskbar.lists.enabled": false,
  "browser.tabs.warnOnClose": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "dom.disable_open_during_load": false,
  "extensions.autoDisableScopes": 0,
  "extensions.experiments.enabled": true,
  "extensions.update.enabled": false,
  "network.captive-portal-service.enabled": false,
  "network.connectivity-service.enabled": false,
  "services.settings.server": "data:,#remote-settings-dummy/v1",
  "toolkit.telemetry.reportingpolicy.firstRun": false,
  "xpinstall.signatures.required": false,
  "zen.updates.show-update-notification": false,
  "zen.welcome-screen.seen": true,
};

const COMMAND_TIMEOUT = 25_000;

/** Marionette frames each message as `<byte length>:<json>`. */
class Marionette {
  #socket;
  #buffer = Buffer.alloc(0);
  #pending = new Map();
  #nextId = 1;
  #greeted;

  static async open(port) {
    const client = new Marionette();
    await new Promise((resolve, reject) => {
      client.#greeted = resolve;
      client.#socket = connect(port, "127.0.0.1");
      client.#socket.on("data", (chunk) => client.#read(chunk));
      client.#socket.on("error", reject);
      const giveUp = () => client.#socket.destroy(new Error("Marionette did not greet"));
      const timer = globalThis.setTimeout(giveUp, 5_000);
      client.#socket.once("data", () => globalThis.clearTimeout(timer));
      client.#socket.once("close", () => globalThis.clearTimeout(timer));
      client.#socket.on("close", () => {
        const gone = new Error("Zen closed the Marionette connection");
        reject(gone);
        for (const { reject: fail } of client.#pending.values()) fail(gone);
        client.#pending.clear();
      });
    });
    return client;
  }

  #read(chunk) {
    this.#buffer = Buffer.concat([this.#buffer, chunk]);
    for (;;) {
      const colon = this.#buffer.indexOf(":");
      if (colon < 0) return;
      const end = colon + 1 + Number(this.#buffer.subarray(0, colon));
      if (this.#buffer.length < end) return;
      const message = JSON.parse(this.#buffer.subarray(colon + 1, end).toString());
      this.#buffer = this.#buffer.subarray(end);
      if (!Array.isArray(message)) {
        this.#greeted();
        continue;
      }
      const [, id, error, result] = message;
      const waiting = this.#pending.get(id);
      this.#pending.delete(id);
      if (error) waiting?.reject(new Error(`${error.error}: ${error.message}`));
      else waiting?.resolve(result);
    }
  }

  send(command, params = {}) {
    const id = this.#nextId++;
    const body = Buffer.from(JSON.stringify([0, id, command, params]));
    return new Promise((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`${command} got no answer in ${COMMAND_TIMEOUT / 1000} seconds`));
      }, COMMAND_TIMEOUT);
      const settle = (done) => (value) => {
        globalThis.clearTimeout(timer);
        done(value);
      };
      this.#pending.set(id, { resolve: settle(resolve), reject: settle(reject) });
      this.#socket.write(Buffer.concat([Buffer.from(`${body.length}:`), body]));
    });
  }

  close() {
    this.#socket.destroy();
  }
}

/** WebDriver's code points for keys that type nothing. */
export const KEYS = { alt: "\uE00A", escape: "\uE00C" };

const asScript = (fn) => `return (${fn})(...arguments);`;

/**
 * Starts Zen and resolves to its remote control. `close()` stops only the
 * processes started here and deletes the profile.
 */
export async function launchZen({ binary, headed = false }) {
  const profile = mkdtempSync(path.join(tmpdir(), "zen-deck-verify-"));
  const port = await freePort();
  writeFileSync(
    path.join(profile, "user.js"),
    Object.entries({
      ...PREFS,
      "marionette.port": port,
      // Never in the user's own Downloads folder.
      "browser.download.folderList": 2,
      "browser.download.dir": profile,
    })
      .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});\n`)
      .join(""),
  );
  const child = spawn(
    binary,
    [
      "-no-remote",
      "-profile",
      profile,
      "-marionette",
      // zen.exe is a launcher that starts the browser; keep it as its parent.
      "-wait-for-browser",
      // No URL here: Zen opens those in a "Little Zen" window without a sidebar.
      ...(headed ? [] : ["--headless"]),
    ],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        MOZ_CRASHREPORTER_DISABLE: "1",
        // Marionette refuses scripts in Zen's own window without it.
        MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1",
        ...(headed ? {} : { MOZ_HEADLESS_WIDTH: "1400", MOZ_HEADLESS_HEIGHT: "900" }),
      },
    },
  );
  let exited = false;
  let startError;
  child.once("exit", () => (exited = true));
  child.once("error", (error) => {
    exited = true;
    startError = error;
  });

  function kill() {
    if (exited || child.pid === undefined) return;
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    } else {
      child.kill("SIGKILL");
    }
  }
  function removeProfile() {
    // Content processes can hold files for a moment after the parent is gone.
    rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
  // For a run that stops without close(), such as Ctrl+C.
  function abandon() {
    kill();
    removeProfile();
  }
  process.once("exit", abandon);

  let client;
  async function close() {
    if (client && !exited) {
      await Promise.race([
        client.send("Marionette:Quit", { flags: ["eForceQuit"] }).catch(() => undefined),
        sleep(5_000),
      ]);
    }
    await until(() => exited, "Zen to quit", 10_000).catch(kill);
    client?.close();
    removeProfile();
    process.off("exit", abandon);
  }

  try {
    client = await until(
      () => {
        if (exited) return "gone";
        return Marionette.open(port);
      },
      "Zen to start",
      45_000,
    );
    if (client === "gone") {
      client = undefined;
      throw startError ?? new Error("Zen exited before it could be driven");
    }
    const { capabilities } = await client.send("WebDriver:NewSession", {});
    await client.send("Marionette:SetContext", { value: "chrome" });

    /** Runs a function in Zen's own window, with `gBrowser`, `gZenWorkspaces` and so on. */
    const chrome = async (fn, ...args) => {
      const params = { script: asScript(fn), args, sandbox: "system" };
      return (await client.send("WebDriver:ExecuteScript", params)).value;
    };

    /**
     * Runs a function in the page shown by one of the window's <browser>
     * elements: a tab, or the search overlay, which Marionette does not list.
     */
    const inBrowser = (selector, fn, ...args) =>
      chrome(
        (query, script, scriptArgs) => {
          const browser = document.querySelector(query);
          if (!browser) throw new Error(`No browser element for ${query}`);
          return browser.browsingContext.currentWindowGlobal
            .getActor("MarionetteCommands")
            .executeScript(script, scriptArgs, { timeout: 20_000 });
        },
        selector,
        asScript(fn),
        args,
      );

    return {
      name: `${capabilities.browserName} ${capabilities.browserVersion}`,
      pid: capabilities["moz:processID"],
      profile,
      chrome,
      inBrowser,
      installAddon: (addonPath) =>
        client.send("Addon:Install", { path: addonPath, temporary: true }),
      /** Presses keys together in the window, where they go to whatever has focus. */
      async press(...keys) {
        await client.send("WebDriver:PerformActions", {
          actions: [
            {
              type: "key",
              id: "keyboard",
              actions: [
                ...keys.map((value) => ({ type: "keyDown", value })),
                ...keys.toReversed().map((value) => ({ type: "keyUp", value })),
              ],
            },
          ],
        });
      },
      /**
       * Moves the mouse through window points and presses its button at the
       * first (0 left, 2 right). Never use it to drag something `draggable`:
       * that starts Windows' own drag, at the user's real cursor.
       */
      async mouse(points, { button = 0 } = {}) {
        const [start, ...rest] = points.map(([x, y]) => ({
          type: "pointerMove",
          duration: 50,
          x: Math.round(x),
          y: Math.round(y),
        }));
        await client.send("WebDriver:PerformActions", {
          actions: [
            {
              type: "pointer",
              id: "mouse",
              parameters: { pointerType: "mouse" },
              actions: [
                start,
                { type: "pointerDown", button },
                ...rest,
                { type: "pointerUp", button },
              ],
            },
          ],
        });
      },
      /** The whole window, sidebar and overlay included, as a PNG. */
      async screenshot(file) {
        const { value } = await client.send("WebDriver:TakeScreenshot", { full: false });
        writeFileSync(file, Buffer.from(value, "base64"));
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
