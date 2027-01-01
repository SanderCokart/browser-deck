// End-to-end check of Zen Deck in the real Zen Browser: builds the extension,
// installs it in the installed Zen on a throwaway profile, then uses its search
// overlay and its Zen API and compares the result with Zen's own state.
//
//   pnpm verify:zen                    (builds first, then verifies)
//   VERIFY_SKIP_BUILD=1 pnpm verify:zen     (uses the build in .output)
//   VERIFY_HEADED=1 pnpm verify:zen         (show the browser window)
//   VERIFY_SHOTS=<dir> pnpm verify:zen      (save screenshots there)
//   ZEN_BINARY=<path> pnpm verify:zen       (another Zen than the installed one)
//
// Exits non-zero if any check fails. Never touches your own Zen or its profile.

/* global ChromeUtils, PointerEvent, window, getComputedStyle, browser, document, DataTransfer, DragEvent, Event, File, requestAnimationFrame, innerHeight, innerWidth, gBrowser, gZenWorkspaces, Services, WebExtensionPolicy, WheelEvent
   -- in functions that run inside Zen */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { buildMcp, MCP_OUTFILE } from "./build-mcp.mjs";
import { findZen, KEYS, launchZen, sleep, until } from "./zen-driver.mjs";

const ADDON_ID = "zen-deck@extension.example";
const OVERLAY = "[id^='zen-deck-omnibar-'] browser";
/** What Deck shows in a space without a selected tab. */
const HOME = "#zen-deck-empty-tab-home browser";
const CURRENT_PAGE = "#tabbrowser-tabpanels .deck-selected browser";
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = path.join(appDir, ".output", "firefox-mv2-verify");
// Its own port: the MCP server accepts any Zen Deck, so on the usual port these
// checks could reach the Zen in daily use.
const MCP_PORT = "47655";
const shotsDir = process.env.VERIFY_SHOTS && path.resolve(process.env.VERIFY_SHOTS);

const binary = findZen();
if (!binary) {
  console.error(
    process.env.ZEN_BINARY
      ? `No Zen Browser at ZEN_BINARY=${process.env.ZEN_BINARY}.`
      : "Zen Browser is not installed. Install it, or set ZEN_BINARY to its executable.",
  );
  process.exit(1);
}
if (process.env.VERIFY_SKIP_BUILD !== "1") {
  console.log("Building Zen Deck…");
  const build = spawnSync("pnpm exec wxt build -b firefox", {
    cwd: appDir,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, DECK_BUILD: "verify", WXT_BRIDGE_PORT: MCP_PORT },
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
  await buildMcp();
}
if (!existsSync(path.join(extensionPath, "manifest.json"))) {
  console.error(`No build at ${extensionPath}. Run pnpm build first.`);
  process.exit(1);
}
process.once("SIGINT", () => process.exit(130));
globalThis
  .setTimeout(() => {
    console.error("FAIL the run took longer than 3 minutes");
    process.exit(1);
  }, 180_000)
  .unref();

const failures = [];
let checkCount = 0;

async function check(name, fn) {
  checkCount += 1;
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** One MCP server and its client, as one Claude session has. */
async function startMcpSession() {
  const server = spawn("node", [MCP_OUTFILE], {
    env: { ...process.env, ZEN_BRIDGE_PORT: MCP_PORT },
    stdio: ["pipe", "pipe", "ignore"],
  });
  process.once("exit", () => server.kill());
  const waiting = new Map();
  let buffer = "";
  let nextId = 1;
  server.stdout.on("data", (chunk) => {
    const lines = (buffer + chunk).split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const message = JSON.parse(line);
      waiting.get(message.id)?.(message.result ?? message.error);
    }
  });
  const send = (message) =>
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const rpc = (method, params) =>
    new Promise((resolve) => {
      waiting.set(nextId, resolve);
      send({ id: nextId++, method, params });
    });
  await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "verify-zen", version: "0" },
  });
  send({ method: "notifications/initialized" });
  return {
    async call(name, args = {}) {
      const result = await rpc("tools/call", { name, arguments: args });
      const text = result.content?.[0]?.text ?? JSON.stringify(result);
      if (result.isError) throw new Error(`${name}: ${text}`);
      return JSON.parse(text);
    },
    end: () =>
      new Promise((resolve) => {
        server.once("exit", resolve);
        server.kill();
      }),
  };
}

/** Waits until `read()` equals `expected`, and shows both when it never does. */
async function expectEqual(read, expected, label) {
  let actual;
  await until(async () => isDeepStrictEqual((actual = await read()), expected), label, 5_000).catch(
    () => {
      const show = (value) => JSON.stringify(value);
      throw new Error(`${label}: expected ${show(expected)}, got ${show(actual)}`);
    },
  );
}

async function expectError(promise, pattern) {
  const message = await promise.then(
    () => "no error",
    (error) => error.message,
  );
  if (!pattern.test(message)) throw new Error(`expected ${pattern}, got ${message}`);
}

// Every page is titled after its path, and allows nothing, inline or remote.
const server = createServer((request, response) => {
  const name = decodeURIComponent(request.url.slice(1));
  response.setHeader("content-type", "text/html; charset=utf-8");
  response.setHeader("content-security-policy", "default-src 'none'");
  response.end(`<!doctype html><title>${name}</title><h1>${name}</h1>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const pageUrl = (name) => `http://127.0.0.1:${server.address().port}/${name}`;

let zen;
try {
  zen = await launchZen({ binary, headed: process.env.VERIFY_HEADED === "1" });
  console.log(`${zen.name} started (process ${zen.pid})`);

  // ---- Helpers: the extension's side ----

  /** Sends an extension message from the overlay's page and returns the background's answer. */
  const send = (message) =>
    zen.inBrowser(OVERLAY, (request) => browser.runtime.sendMessage(request), message);
  /** Calls the experiment API as `features/zen/adapter.ts` does. */
  const zenTabs = (method, ...args) =>
    zen.inBrowser(OVERLAY, (name, params) => browser.zenTabs[name](...params), method, args);
  // All three arguments, always: given two integers, Firefox reads the second as
  // `afterTabId`, the last optional one, and the tab lands on the wrong side.
  const moveTab = (name, { before, after }) =>
    zenTabs("moveTab", ids[name], ids[before] ?? -1, ids[after] ?? -1);
  const ids = {};
  /** Opens background tabs, each named after its page; `ids[name]` is the tab ID. */
  const openTabs = async (...names) => {
    for (const name of names) {
      ids[name] = await zen.inBrowser(
        OVERLAY,
        async (url) => (await browser.tabs.create({ url, active: false })).id,
        pageUrl(name),
      );
    }
    await until(
      async () => {
        const titles = (await zenState()).map((tab) => tab.name);
        return names.every((name) => titles.includes(name));
      },
      `tabs ${names.join(", ")} to load`,
    );
  };

  // ---- Helpers: Zen's side ----

  /** Zen's own tabs in sidebar order, read from its window and not through the extension. */
  const zenState = () =>
    zen.chrome((addonId) => {
      const { tabManager } = WebExtensionPolicy.getByID(addonId).extension;
      const spaces = new Map(gZenWorkspaces.getWorkspaces().map((s) => [s.uuid, s.name]));
      return gZenWorkspaces.allStoredTabs
        .filter((tab) => !tab.hasAttribute("zen-empty-tab"))
        .map((tab) => ({
          id: tabManager.getWrapper(tab).id,
          domId: tab.id,
          name: tab.label,
          pinned: tab.pinned,
          essential: tab.hasAttribute("zen-essential"),
          folder: tab.group?.isZenFolder ? tab.group.label : null,
          space: spaces.get(tab.getAttribute("zen-workspace-id")) ?? null,
          selected: tab.selected,
        }));
    }, ADDON_ID);
  const zenTab = async (name) => (await zenState()).find((tab) => tab.id === ids[name]);
  /** Names in sidebar order, of the given tabs only. */
  const orderOf = async (...names) =>
    (await zenState())
      .filter((tab) => names.some((name) => ids[name] === tab.id))
      .map((tab) => tab.name)
      .join(" ");
  const expectTab = (name, expected) =>
    expectEqual(
      async () => {
        const tab = await zenTab(name);
        return tab && Object.fromEntries(Object.keys(expected).map((key) => [key, tab[key]]));
      },
      expected,
      name,
    );
  const expectOrder = (names, label) =>
    expectEqual(() => orderOf(...names.split(" ")), names, label);
  const selectTab = (name) =>
    zen.chrome(
      (addonId, id) => {
        const { tabManager } = WebExtensionPolicy.getByID(addonId).extension;
        gBrowser.selectedTab = tabManager.get(id).nativeTab;
      },
      ADDON_ID,
      ids[name],
    );
  const overlay = () =>
    zen.chrome((selector) => {
      const { parentElement: frame } = document.querySelector(selector);
      const box = frame.getBoundingClientRect();
      return {
        shown: frame.style.opacity === "1",
        box: [box.x, box.y, box.width, box.height],
        window: [0, 0, innerWidth, innerHeight],
      };
    }, OVERLAY);
  const overlayShown = (shown) =>
    until(async () => (await overlay()).shown === shown, `overlay ${shown ? "open" : "closed"}`);
  const openOverlay = async () => {
    await zen.press(KEYS.alt, "f");
    await overlayShown(true);
  };
  const closeOverlay = async () => {
    await zen.press(KEYS.escape);
    await overlayShown(false);
  };
  const screenshot = async (name) => {
    if (!shotsDir) return;
    mkdirSync(shotsDir, { recursive: true });
    await zen.screenshot(path.join(shotsDir, `${name}.png`));
  };

  // ---- Checks ----

  await zen.installAddon(extensionPath);
  await until(() => send({ type: "getSnapshot" }), "the extension to answer", 20_000);
  await check("a new user gets the setup, which shows what it changes as it goes", async () => {
    await openOverlay();
    const atStep = (id) =>
      until(
        () =>
          zen.inBrowser(
            OVERLAY,
            (step) => document.querySelector("[data-testid='zen-setup']")?.dataset.step === step,
            id,
          ),
        `the ${id} step`,
      );
    const press = (id) =>
      zen.inBrowser(
        OVERLAY,
        (testId) => document.querySelector(`[data-testid='${testId}']`).click(),
        id,
      );
    const fill = (id, value) =>
      zen.inBrowser(
        OVERLAY,
        (testId, next) => {
          const input = document.querySelector(`[data-testid='${testId}']`);
          input.value = next;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        },
        id,
        value,
      );
    const exampleHeight = (id) =>
      zen.inBrowser(
        OVERLAY,
        (testId) =>
          document
            .querySelector(`[data-testid='zen-setup-demo'] [data-testid='${testId}']`)
            .getBoundingClientRect().height,
        id,
      );
    await atStep("complexity");
    await fill("zen-complexity-preset", "3");
    await screenshot("setup-complexity");
    await press("zen-setup-next");
    await atStep("theme");
    await press("zen-open-preview");
    await until(
      () =>
        zen.inBrowser(
          OVERLAY,
          () => document.querySelector("[data-omnibar]").style.visibility === "hidden",
        ),
      "the deck to go",
    );
    await until(
      () =>
        zen.inBrowser(
          OVERLAY,
          () => document.querySelector("[data-omnibar]").style.visibility === "",
        ),
      "the deck to come back",
    );
    await press("zen-setup-next");
    await atStep("actions");
    await press("zen-setup-skip");
    await atStep("size");
    const row = await exampleHeight("zen-search-item");
    await zen.inBrowser(OVERLAY, () => {
      const options = { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true };
      const demo = document.querySelector("[data-testid='zen-setup-demo']");
      for (let notch = 0; notch < 4; notch++) demo.dispatchEvent(new WheelEvent("wheel", options));
    });
    await until(async () => (await exampleHeight("zen-search-item")) > row, "a bigger example");
    await screenshot("setup-size");
    await press("zen-setup-skip");
    await atStep("sound");
    await press("zen-setup-next");
    await atStep("gaps");
    const list = await exampleHeight("zen-tab-list");
    await fill("zen-tabGap", "40");
    await until(async () => (await exampleHeight("zen-tab-list")) > list + 50, "wider gaps");
    await screenshot("setup-gaps");
    // Closed and opened again, it is still there.
    await closeOverlay();
    await openOverlay();
    await atStep("gaps");
    await press("zen-setup-skip");
    await atStep("extras");
    await screenshot("setup-extras");
    await press("zen-setup-next");
    await atStep("agents");
    await screenshot("setup-agents");
    await press("zen-setup-exit");
    await until(
      () =>
        zen.inBrowser(
          OVERLAY,
          () => document.querySelector("[data-testid='zen-search-input']") !== null,
        ),
      "the search",
    );
    const { complexitySetupDone, tutorialStep, displaySettings } = await zen.inBrowser(
      OVERLAY,
      () => browser.storage.local.get(),
    );
    const { fontSize, tabGap, forgeTree } = displaySettings;
    await expectEqual(
      () => ({ complexitySetupDone, tour: tutorialStep ?? null, fontSize, tabGap, forgeTree }),
      { complexitySetupDone: true, tour: null, fontSize: 14, tabGap: 4, forgeTree: true },
      "what the setup left",
    );
    await closeOverlay();
    await zen.inBrowser(OVERLAY, () => browser.storage.local.remove("displaySettings"));
  });
  // Skips the setup when that check failed, and gives each row a key that shows an uploaded image.
  await zen.inBrowser(OVERLAY, () =>
    browser.storage.local.set({
      complexitySetupDone: true,
      customIcons: {
        dot: {
          name: "Dot",
          data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
        },
      },
      quickActions: {
        builtins: {},
        custom: [{ id: "dot", title: "Dot", iconId: "image:dot", command: { type: "closeTab" } }],
      },
    }),
  );
  await openTabs("One", "Two", "Three");
  await selectTab("One");

  await check(
    "a tab keeps the search engine chosen on it, and others have the default",
    async () => {
      const engine = () =>
        zen.inBrowser(OVERLAY, () =>
          document.querySelector("[data-testid='zen-search-engine']")?.textContent.trim(),
        );
      await send({ type: "setTabSearchEngine", tabId: ids.One, engineId: "kagi" });
      for (const [name, expected] of [
        ["One", "Kagi"],
        ["Two", "Google"],
        ["One", "Kagi"],
      ]) {
        await selectTab(name);
        await openOverlay();
        await expectEqual(engine, expected, `the engine on ${name}`);
        await closeOverlay();
      }
    },
  );

  await check("two MCP sessions share Zen, and one carries on when the other ends", async () => {
    await zen.inBrowser(OVERLAY, () => browser.storage.local.set({ mcpBridgeEnabled: true }));
    const first = await startMcpSession();
    const start = Date.now();
    // Held by the server until Zen Deck has found it.
    const counts = await first.call("zen_list_tabs", { fields: "counts" });
    console.log(`     connected in ${Date.now() - start} ms`);
    const second = await startMcpSession();
    const status = await second.call("zen_status");
    if (!status.connected || status.bridge !== "shared") {
      throw new Error(`unexpected status ${JSON.stringify(status)}`);
    }
    const again = await second.call("zen_list_tabs", { fields: "counts" });
    await expectEqual(() => again.totalTabs, counts.totalTabs, "tabs seen by both");

    await first.end();
    const opened = await second.call("zen_open_tab", { url: pageUrl("ByAgent") });
    ids.ByAgent = opened.id;
    await expectTab("ByAgent", { name: "ByAgent", selected: true });

    const [space] = await zenTabs("getSpaces", -1);
    const zenIcon = Object.keys(await zenTabs("listSpaceIcons"))[0];
    for (const icon of ["lucide:shopping-cart", `zen:${zenIcon}`, "🛒", ""]) {
      await second.call("zen_set_space_icon", { spaceId: space.id, icon });
      await expectEqual(async () => (await zenTabs("getSpaces", -1))[0].icon, icon, "space icon");
      const read = await second.call("zen_get_space_icon", { spaceId: space.id });
      await expectEqual(() => read.icon, icon, "icon read back");
      if (icon.startsWith("zen:") && !read.path) throw new Error("no path for a Zen icon");
    }
    await second.end();
    await zen.inBrowser(OVERLAY, () => browser.storage.local.set({ mcpBridgeEnabled: false }));
    await zen.inBrowser(OVERLAY, (id) => browser.tabs.remove(id), ids.ByAgent);
    await selectTab("One");
  });

  await check("the experiment API lists spaces, tabs and folders", async () => {
    const [space] = await zenTabs("getSpaces", -1);
    if (!space?.isActive) throw new Error("no active space");
    const folderId = await zenTabs("createFolder", "Listed", "", [], "", -1);
    const folders = await zenTabs("listFolders", -1);
    if (!folders.some((folder) => folder.id === folderId && folder.spaceId === space.id)) {
      throw new Error(`folder missing from ${JSON.stringify(folders)}`);
    }
    await zenTabs("deleteFolder", [folderId]);
    const listed = (await send({ type: "getSnapshot" })).tabs.map((tab) => [tab.id, tab.title]);
    const own = (await zenState()).map((tab) => [tab.id, tab.name]);
    await expectEqual(() => listed, own, "snapshot tabs");
  });

  await check("Alt+F opens the overlay over the whole window, Escape closes it", async () => {
    await openOverlay();
    const { box, window } = await overlay();
    await expectEqual(() => box, window, "overlay size");
    const rows = () =>
      zen.inBrowser(OVERLAY, () =>
        [...document.querySelectorAll("[data-testid='zen-search-item']")].map(
          (row) => row.textContent,
        ),
      );
    await until(async () => {
      const text = (await rows()).join("\n");
      return ["One", "Two", "Three"].every((name) => text.includes(name));
    }, "the tabs in the list");
    await screenshot("overlay");
    await closeOverlay();
  });

  await check("the tutorial has its own space, comes along to a tab, and cleans up", async () => {
    const setStep = (value) =>
      zen.inBrowser(OVERLAY, (step) => browser.storage.local.set({ tutorialStep: step }), value);
    const tour = (where) =>
      zen.inBrowser(
        where,
        () => document.querySelector("[data-testid='zen-tutorial']")?.textContent ?? "",
      );
    const rows = () =>
      zen.inBrowser(HOME, () =>
        [...document.querySelectorAll("[data-testid='zen-search-item']")]
          .filter((row) => !row.dataset.spaceId)
          .map((row) => row.textContent),
      );
    const homeShown = () =>
      zen.chrome(() => {
        const home = document.getElementById("zen-deck-empty-tab-home");
        return getComputedStyle(home).visibility === "visible";
      });
    const own = async () => ({
      spaces: (await zenTabs("getSpaces", -1)).map((space) => [space.id, space.isActive]),
      folders: (await zenTabs("listFolders", -1)).length,
      tabs: (await zenState()).map((tab) => [tab.id, tab.name, tab.pinned]),
    });
    /** What the steps below need. */
    const features = (on) =>
      zen.inBrowser(
        OVERLAY,
        async (on) => {
          const { displaySettings } = await browser.storage.local.get("displaySettings");
          await browser.storage.local.set({
            displaySettings: {
              ...displaySettings,
              reuseExternalTabs: on,
              forgeTree: on,
              forgeLabels: on,
              hosts: on,
            },
          });
        },
        on,
      );
    const before = await own();
    await features(true);
    await setStep("welcome");
    // Its space has no tab on screen, so Deck fills the window, once and by itself.
    await until(async () => (await tour(HOME)).includes("Welcome to Deck"), "the tour", 20_000);
    await until(homeShown, "the home page");
    await overlayShown(false);
    await until(async () => (await rows()).some((row) => row.includes("Rabbit")), "its tabs");
    if ((await rows()).some((row) => /One|Two|Three/.test(row))) {
      throw new Error("the user's own tabs are in the list");
    }
    const labels = (await zenState()).map((tab) => tab.name);
    if (!labels.includes("Rabbit - Wikipedia")) throw new Error(`Zen lists ${labels}`);
    await screenshot("tutorial-welcome");
    await setStep("folders");
    await until(async () => (await tour(HOME)).includes("Folders"), "the folders step");
    await screenshot("tutorial-folders");
    // The keys in the texts are the ones set now: Zen's own, and Deck's after a change.
    const spaceKeys = await zenTabs("getSpaceShortcuts");
    console.log(`     space keys in Zen: ${JSON.stringify(spaceKeys)}`);
    const readKeys = () => zen.inBrowser(HOME, () => window.dispatchEvent(new Event("focus")));
    const setRenameKey = (shortcut) =>
      zen.inBrowser(
        OVERLAY,
        (key) => browser.commands.update({ name: "change-tab-label", shortcut: key }),
        shortcut,
      );
    const settings = (change) =>
      zen.inBrowser(
        OVERLAY,
        async (changes) => {
          const { displaySettings } = await browser.storage.local.get("displaySettings");
          await browser.storage.local.set({ displaySettings: { ...displaySettings, ...changes } });
        },
        change,
      );
    await settings({ hideSpacesInOverlay: false, hideEssentialsInOverlay: false });
    await setStep("spaces");
    await until(async () => (await tour(HOME)).includes("These are your spaces"), "the spaces");
    const asDeck = (key) => key.replace("Right Arrow", "→").replace("Left Arrow", "←");
    for (const key of [asDeck(spaceKeys.next), asDeck(spaceKeys.previous)]) {
      const says = await tour(HOME);
      if (!says.includes(key)) throw new Error(`no ${key} in: ${says}`);
    }
    await screenshot("tutorial-spaces");
    const at = (part) =>
      zen.inBrowser(HOME, (part) => document.querySelector(part)?.textContent ?? "", part);
    await setStep("filters");
    await until(async () => (await at("[role='tooltip']")).includes("Folder"), "the ? list");
    await until(() => at("[data-step='filters'][data-shown]"), "the popup beside it");
    await screenshot("tutorial-filters");
    await setStep("commands");
    await until(() => at("[data-step='commands'][data-shown]"), "the commands");
    await screenshot("tutorial-commands");
    await setStep("labels");
    await until(async () => (await at("[data-testid='zen-forge-label']")) === "bug", "a label");
    await until(() => at("[data-step='labels'][data-shown]"), "the labels");
    await screenshot("tutorial-labels");
    await setStep("hosts-file");
    await until(() => at("[data-testid='zen-hosts-paste']"), "Paste hosts file");
    await until(() => at("[data-step='hosts-file'][data-shown]"), "the hosts file step");
    await screenshot("tutorial-hosts-file");
    await setStep("names");
    await until(async () => (await tour(HOME)).includes("Alt+R renames"), "Alt+R");
    await setRenameKey("Ctrl+Alt+9");
    await readKeys();
    await until(async () => (await tour(HOME)).includes("Ctrl+Alt+9 renames"), "the new key");
    await setRenameKey("");
    await readKeys();
    await until(async () => (await tour(HOME)).includes("Alt+R renames"), "the default key");
    await setRenameKey("Alt+R");
    await setStep("find");
    await until(async () => (await rows()).length === 1, "only Octopus");
    await setStep("open");
    await until(async () => (await rows())[0]?.includes("Rabbit"), "only Rabbit");
    await zen.inBrowser(HOME, () =>
      document.querySelector("[data-testid='zen-search-item']").click(),
    );
    await overlayShown(true);
    await until(
      async () => (await tour(OVERLAY)).includes("There is your rabbit"),
      "the tour over the tab",
    );
    if (await homeShown()) throw new Error("the tour is there twice");
    await screenshot("tutorial");
    // A link from elsewhere to a page it has.
    await setStep("reuse");
    await until(async () => (await tour(OVERLAY)).includes("Lunch?"), "Sam's message");
    await zen.inBrowser(OVERLAY, () =>
      document.querySelector("[data-testid='zen-tutorial-link']").click(),
    );
    await until(async () => (await tour(OVERLAY)).includes("Still one Pizza"), "the same Pizza");
    await overlayShown(true);
    const pizzas = (await zenState()).filter((tab) => tab.name.startsWith("Pizza"));
    if (pizzas.length !== 1 || !pizzas[0].selected) {
      throw new Error(`not the one Pizza: ${JSON.stringify(pizzas)}`);
    }
    await screenshot("tutorial-reuse");
    await openTabs("Mine");
    // It ends on the settings page, which stays open.
    await setStep("finish");
    await until(async () => (await tour(OVERLAY)).includes("Changed your mind?"), "the way there");
    await until(
      () =>
        zen.inBrowser(OVERLAY, () => !!document.querySelector("[data-step='finish'][data-shown]")),
      "its popup",
    );
    await screenshot("tutorial-to-settings");
    await zen.inBrowser(OVERLAY, () =>
      document.querySelector("[data-testid='zen-tutorial-settings']").click(),
    );
    const inSettings = (fn) =>
      zen.chrome((script) => {
        for (const win of Services.wm.getEnumerator("navigator:browser")) {
          const shown = win.gBrowser?.selectedBrowser;
          if (!shown?.currentURI.spec.endsWith("/options.html")) continue;
          return shown.browsingContext.currentWindowGlobal
            .getActor("MarionetteCommands")
            .executeScript(script, [], { timeout: 20_000 });
        }
        return undefined;
      }, `return (${fn})(...arguments);`);
    const finish = "[data-testid='zen-tutorial'][data-shown] [data-testid='zen-tutorial-next']";
    await until(
      async () =>
        (await inSettings(`() => document.querySelector("${finish}")?.textContent`)) === "Finish",
      "Finish in Settings",
    );
    await inSettings(`() => document.querySelector("${finish}").click()`);
    await until(
      async () => (await zenTabs("getSpaces", -1)).length === before.spaces.length,
      "the space to go",
      20_000,
    );
    const title = await inSettings("() => document.querySelector('h1').textContent");
    await expectEqual(() => title, "Settings", "the page that stays open");
    await inSettings("() => window.close()");
    const mine = (await zenState()).find((tab) => tab.name === "Mine");
    if (!mine) throw new Error("the user's tab went with the tour");
    await closeOverlay();
    await zen.inBrowser(OVERLAY, (id) => browser.tabs.remove(id), ids.Mine);
    await selectTab("One");
    await expectEqual(own, before, "what the user had");
    await features(false);
  });

  const hasImage = () => {
    const root = document.querySelector("zen-deck")?.shadowRoot ?? document;
    return [...root.querySelectorAll("[data-testid='zen-custom-action-dot'] img")].some(
      (image) => image.complete && image.naturalWidth > 0,
    );
  };

  await check("an uploaded image shows in the overlay on a strict-CSP page", async () => {
    await openOverlay();
    await until(() => zen.inBrowser(OVERLAY, hasImage), "the image");
    await closeOverlay();
  });

  await check("an uploaded image shows in the in-page overlay on a strict-CSP page", async () => {
    const toggle = () =>
      zen.inBrowser(
        OVERLAY,
        (id) => browser.tabs.sendMessage(id, { type: "toggleOmnibar", anchorTabId: id }),
        ids.One,
      );
    await toggle();
    try {
      await until(() => zen.inBrowser(CURRENT_PAGE, hasImage), "the image");
      await screenshot("in-page-overlay");
    } finally {
      await toggle();
    }
  });

  await check("pin and unpin", async () => {
    await openTabs("Pin");
    await zenTabs("setPinned", [ids.Pin], true);
    await expectTab("Pin", { pinned: true, essential: false });
    await zenTabs("setPinned", [ids.Pin], false);
    await expectTab("Pin", { pinned: false });
  });

  await check("essential on and off; off unpins it into the active space", async () => {
    await openTabs("Star");
    const { space } = await zenTab("Star");
    await zenTabs("setEssential", [ids.Star]);
    await expectTab("Star", { essential: true, pinned: true, space: null });
    await expectError(zenTabs("setPinned", [ids.Star], false), /clear essential first/);
    await zenTabs("clearEssential", [ids.Star]);
    await expectTab("Star", { essential: false, pinned: false, space });
  });

  await check("folders take tabs in, pin them, and leave them pinned on the way out", async () => {
    await openTabs("In", "Out");
    const folderId = await zenTabs("createFolder", "Box", "", [], "", -1);
    await zenTabs("moveTabsToFolder", [ids.In, ids.Out], folderId);
    await expectTab("In", { folder: "Box", pinned: true });
    await expectOrder("In Out", "folder order");
    await expectError(zenTabs("deleteFolder", [folderId]), /not empty/);
    await send({ type: "removeTabFromFolder", tabId: ids.In });
    await expectTab("In", { folder: null, pinned: true });
    await zenTabs("setPinned", [ids.Out], false);
    await expectTab("Out", { folder: null, pinned: false });
    await zenTabs("deleteFolder", [folderId]);
  });

  await check("moveTab reorders, but never pins or unpins", async () => {
    await openTabs("M1", "M2", "M3");
    // New tabs open at the top, so this starts as M3 M2 M1.
    await moveTab("M1", { before: "M3" });
    await expectOrder("M1 M3 M2", "M1 before M3");
    await moveTab("M3", { after: "M2" });
    await expectOrder("M1 M2 M3", "M3 after M2");
    await zenTabs("setPinned", [ids.M3], true);
    await moveTab("M2", { before: "M3" });
    await expectTab("M2", { pinned: false });
    await expectOrder("M3 M2 M1", "a loose tab goes to the top of the loose tabs");
    await moveTab("M3", { after: "M1" });
    await expectTab("M3", { pinned: true });
  });

  await check("moveTab takes a pinned tab into and out of a folder", async () => {
    await openTabs("F1", "F2", "F3");
    await zenTabs("setPinned", [ids.F1], true);
    const folderId = await zenTabs("createFolder", "Drop", "", [], "", -1);
    await zenTabs("moveTabsToFolder", [ids.F2, ids.F3], folderId);
    await moveTab("F1", { before: "F3" });
    await expectTab("F1", { folder: "Drop" });
    await expectOrder("F2 F1 F3", "order in the folder");
    await openTabs("F4");
    await zenTabs("setPinned", [ids.F4], true);
    await moveTab("F2", { before: "F4" });
    await expectTab("F2", { folder: null, pinned: true });
  });

  await check("moveTab refuses essentials and tabs in another space", async () => {
    await openTabs("Fixed", "Free");
    await zenTabs("setEssential", [ids.Fixed]);
    await expectError(moveTab("Fixed", { before: "Free" }), /Essential tabs cannot be moved/);
    await expectError(moveTab("Free", { before: "Fixed" }), /must be in the same space/);
    await zenTabs("clearEssential", [ids.Fixed]);
  });

  await check("create and rename a space, and move tabs to it", async () => {
    await openTabs("Mover", "Kept");
    const spaceId = await zenTabs("createSpace", "Work", -1);
    await zenTabs("renameSpace", spaceId, "Job");
    const spaces = await send({ type: "getSpaces" });
    if (!spaces.some((space) => space.id === spaceId && space.name === "Job" && !space.isActive)) {
      throw new Error(`renamed space missing from ${JSON.stringify(spaces)}`);
    }
    await zenTabs("setPinned", [ids.Kept], true);
    await zenTabs("moveTabsToSpace", [ids.Mover, ids.Kept], spaceId);
    await expectTab("Mover", { space: "Job", pinned: false });
    await expectTab("Kept", { space: "Job", pinned: true });
  });

  await check("a duplicate of a pinned or essential tab is a loose tab", async () => {
    await openTabs("Dup pin", "Dup star");
    await zenTabs("setPinned", [ids["Dup pin"]], true);
    await zenTabs("setEssential", [ids["Dup star"]]);
    for (const name of ["Dup pin", "Dup star"]) {
      await send({ type: "duplicateTabs", tabIds: [ids[name]] });
      await expectEqual(
        async () =>
          (await zenState())
            .filter((tab) => tab.name === name && tab.id !== ids[name])
            .map(({ pinned, essential, selected }) => ({ pinned, essential, selected })),
        [{ pinned: false, essential: false, selected: true }],
        `copy of ${name}`,
      );
    }
  });

  // ---- The tab list's own requests (features/zen/list-requests.ts) ----

  /** DOM ids of tabs by name, which is how the list names its rows. */
  const domIds = async (...names) => {
    const state = await zenState();
    return names.map((name) => state.find((tab) => tab.id === ids[name]).domId);
  };
  const arrange = async (pinned, normal, moved) =>
    send({
      type: "arrangeDeckTabs",
      pinned: await domIds(...pinned),
      normal: await domIds(...normal),
      moved: await domIds(...moved),
    });
  const activeSpace = () =>
    zen.chrome(() => {
      const space = gZenWorkspaces.getActiveWorkspaceFromCache();
      return { id: space.uuid, name: space.name };
    });
  /** Switches the space as Zen's own sidebar does, without the extension. */
  const switchInZen = (spaceId) =>
    zen.chrome(async (id) => {
      await gZenWorkspaces.changeWorkspaceWithID(id);
    }, spaceId);

  await check("list: pin at a place, reorder both sections, unpin at a place", async () => {
    await openTabs("L1", "L2", "L3", "L4", "L5");
    // New tabs open at the top: L5 L4 L3 L2 L1.
    await arrange(["L2", "L1"], ["L5", "L4", "L3"], ["L2", "L1"]);
    await expectTab("L1", { pinned: true });
    await expectOrder("L2 L1", "pinned");
    await arrange(["L2", "L4", "L1"], ["L5", "L3"], ["L4"]);
    await expectTab("L4", { pinned: true });
    await expectOrder("L2 L4 L1", "pinned between two");
    await arrange(["L1", "L2", "L4"], ["L5", "L3"], ["L1"]);
    await expectOrder("L1 L2 L4", "a pin moved to the top");
    await arrange(["L1", "L2", "L4"], ["L3", "L5"], ["L3"]);
    await expectOrder("L3 L5", "a normal tab moved to the top");
    await arrange(["L1", "L4"], ["L3", "L2", "L5"], ["L2"]);
    await expectTab("L2", { pinned: false });
    await expectOrder("L1 L4 L3 L2 L5", "unpinned between two");
  });

  await check("list: into a folder, out of it, and out of a nested folder", async () => {
    await openTabs("N1", "N2");
    const outer = await zenTabs("createFolder", "Outer", "", [], "", -1);
    const inner = await zenTabs("createFolder", "Inner", "", [], outer, -1);
    await send({ type: "moveDeckTabsToFolder", ids: await domIds("N1"), folderId: outer });
    await send({ type: "moveDeckTabsToFolder", ids: await domIds("N2"), folderId: inner });
    await expectTab("N1", { folder: "Outer", pinned: true });
    await expectTab("N2", { folder: "Inner", pinned: true });
    await send({ type: "moveDeckTabsToFolder", ids: await domIds("N1", "N2") });
    await expectTab("N1", { folder: null, pinned: true });
    await expectTab("N2", { folder: null, pinned: true });
    await send({ type: "moveDeckTabsToFolder", ids: await domIds("N1", "N2"), folderId: inner });
    await arrange(["N2"], [], ["N2"]);
    await expectTab("N2", { folder: null, pinned: true });
    await arrange(["N2"], ["N1"], ["N1"]);
    await expectTab("N1", { folder: null, pinned: false });
  });

  await check("list: to the essentials and back", async () => {
    await openTabs("E1", "E2");
    const [first, second] = await domIds("E1", "E2");
    await send({ type: "placeDeckEssential", id: first });
    await send({ type: "setDeckTabsEssential", ids: [second], essential: true });
    await expectTab("E1", { essential: true });
    await expectTab("E2", { essential: true });
    await send({ type: "setDeckTabsEssential", ids: [first], essential: false });
    await expectTab("E1", { essential: false, pinned: true });
    await send({ type: "setDeckTabsPinned", ids: [second], pinned: false });
    await expectTab("E2", { essential: false, pinned: false });
  });

  const home = await activeSpace();
  /** Space names as the search shows them: the open one, and those on its icons. */
  const listedSpace = () =>
    zen.inBrowser(OVERLAY, () => ({
      name: document.querySelector("[data-space-name] span")?.textContent.trim(),
      rows: [...document.querySelectorAll("[data-deck-id]:not([data-essential])")].map((row) =>
        row.textContent.trim(),
      ),
    }));
  const spaceId = (name) =>
    zen.chrome(
      (wanted) => gZenWorkspaces.getWorkspaces().find((s) => s.name === wanted)?.uuid,
      name,
    );

  await check("list: a new space opens, and tabs move to it, the current one too", async () => {
    await openTabs("S1", "S2");
    await send({ type: "createDeckSpace", name: "Trips" });
    await expectEqual(async () => (await activeSpace()).name, "Trips", "active space");
    await switchInZen(home.id);
    await selectTab("S1");
    const trips = await spaceId("Trips");
    await send({ type: "moveDeckTabsToSpace", ids: await domIds("S1", "S2"), spaceId: trips });
    await expectTab("S1", { space: "Trips" });
    await expectTab("S2", { space: "Trips" });
    await expectEqual(async () => (await activeSpace()).name, home.name, "still the same space");
  });

  await check("the search follows a space switched in Zen, with and without tabs", async () => {
    await zenTabs("createSpace", "Bare", -1);
    const seen = [];
    for (const name of ["Trips", home.name, "Bare", home.name, "Bare", "Trips"]) {
      await switchInZen(await spaceId(name));
      await openOverlay();
      // What the user sees once it is open; a later refresh would be too late.
      await until(async () => (await listedSpace()).name === name, name, 1_500).catch(() => {});
      const shown = await listedSpace();
      seen.push(shown.name === name ? name : `${name} showed ${shown.name}`);
      if (name === "Trips" && !shown.rows.some((row) => row.includes("S1"))) seen.push("no S1");
      if (name === "Bare" && shown.rows.length > 0) seen.push(`${shown.rows.length} rows in Bare`);
      if (name === "Trips") await screenshot("list-trips");
      await closeOverlay();
    }
    await switchInZen(home.id);
    await expectEqual(
      () => seen,
      ["Trips", home.name, "Bare", home.name, "Bare", "Trips"],
      "spaces shown",
    );
  });

  await check("the search shows a space renamed in Zen", async () => {
    await zen.chrome((id) => {
      const space = gZenWorkspaces.getWorkspaceFromId(id);
      gZenWorkspaces.saveWorkspace({ ...space, name: "Base" });
    }, home.id);
    await openOverlay();
    await expectEqual(async () => (await listedSpace()).name, "Base", "space name");
    await closeOverlay();
  });

  // ---- The overlay by mouse ----

  /** Where an element of the overlay is in the window; `x` and `y` are parts of its box. */
  const pointOf = async (page, selector, x = 0.5, y = 0.5) => {
    const inner = await until(
      () =>
        zen.inBrowser(
          page,
          (query) => {
            const root = document.querySelector("zen-deck")?.shadowRoot ?? document;
            const box = root.querySelector(query)?.getBoundingClientRect();
            return box?.width ? [box.x, box.y, box.width, box.height] : null;
          },
          selector,
        ),
      selector,
      5_000,
    );
    const frame = await zen.chrome((query) => {
      const box = document.querySelector(query).getBoundingClientRect();
      return [box.x, box.y];
    }, page);
    return [frame[0] + inner[0] + inner[2] * x, frame[1] + inner[1] + inner[3] * y];
  };
  const click = async (page, selector, options) =>
    zen.mouse([await pointOf(page, selector)], options);
  const frameColor = (page) =>
    zen.inBrowser(page, () => {
      const root = document.querySelector("zen-deck")?.shadowRoot ?? document;
      const chassis = root.querySelector(".zs-chassis");
      return chassis && globalThis.getComputedStyle(chassis).getPropertyValue("--zs-chassis");
    });
  const shows = (page, selector) =>
    zen.inBrowser(
      page,
      (query) => {
        const root = document.querySelector("zen-deck")?.shadowRoot ?? document;
        return root.querySelector(query) !== null;
      },
      selector,
    );
  const DIALOG = "[data-testid='zen-space-look']";
  const openThemeDialog = async (page) => {
    await click(page, "[data-space-id][data-active-space]", { button: 2 });
    await click(page, "[data-testid='zen-space-menu'] [role='menuitem']");
    await until(() => shows(page, DIALOG), "the theme dialog");
  };
  const dragWheel = async (page) => {
    const wheel = "[data-testid='zen-color-wheel']";
    const before = await frameColor(page);
    const start = await pointOf(page, wheel, 0.6, 0.5);
    await zen.mouse([start]);
    const pressed = await frameColor(page);
    await zen.mouse([
      start,
      await pointOf(page, wheel, 0.5, 0.8),
      await pointOf(page, wheel, 0.1, 0.5),
    ]);
    const dragged = await frameColor(page);
    if (before === pressed || pressed === dragged) {
      throw new Error(`frame colour did not follow: ${[before, pressed, dragged].join(", ")}`);
    }
    return dragged;
  };

  await check("theme by mouse in the in-page overlay; Escape closes only the dialog", async () => {
    await selectTab("One");
    const page = CURRENT_PAGE;
    await zen.inBrowser(
      OVERLAY,
      (id) => browser.tabs.sendMessage(id, { type: "toggleOmnibar", anchorTabId: id }),
      ids.One,
    );
    const plain = await until(() => frameColor(page), "the in-page overlay");
    await openThemeDialog(page);
    await dragWheel(page);
    await screenshot("theme-in-page");
    await zen.press(KEYS.escape);
    await until(async () => !(await shows(page, DIALOG)), "the dialog to close");
    if (!(await shows(page, ".zs-chassis"))) throw new Error("Escape closed the search too");
    await expectEqual(() => frameColor(page), plain, "frame after Escape");

    await openThemeDialog(page);
    const color = await dragWheel(page);
    await click(page, "[role='dialog'] button[type='submit']");
    await expectEqual(
      async () =>
        (await send({ type: "getSnapshot" })).spaces.find((s) => s.id === home.id).look?.color,
      color,
      "saved colour",
    );
    await zen.press(KEYS.escape);
    await until(async () => !(await shows(page, ".zs-chassis")), "the search to close");
    await openOverlay();
    await expectEqual(() => frameColor(OVERLAY), color, "frame when opened again");
    await screenshot("theme-saved");
    await closeOverlay();
  });

  await check(
    "bookmark picked tabs, and one more, in a folder on the bookmarks toolbar",
    async () => {
      const inOverlay = (fn, ...args) => zen.inBrowser(OVERLAY, fn, ...args);
      await inOverlay(async () => {
        const { displaySettings } = await browser.storage.local.get("displaySettings");
        const next = { ...displaySettings, contextMenu: true };
        await browser.storage.local.set({ displaySettings: next });
      });
      const row = async (name) => `[data-deck-id="${(await zenTab(name)).domId}"]`;
      const bookmark = async (menuItem, folder) => {
        await inOverlay(
          (query) => document.querySelector(query).scrollIntoView({ block: "center" }),
          await row("Two"),
        );
        await click(OVERLAY, await row("Two"), { button: 2 });
        await click(OVERLAY, `[data-testid='${menuItem}']`);
        await until(() => shows(OVERLAY, ".zs-dialog-field"), "the question for a folder");
        await screenshot(menuItem);
        await inOverlay((name) => {
          const input = document.querySelector(".zs-dialog-field");
          input.value = name;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }, folder);
        await click(OVERLAY, "[role='dialog'] button[type='submit']");
      };
      /** As Zen has them, not as the extension says. */
      const saved = () =>
        zen.chrome(async () => {
          const { PlacesUtils } = ChromeUtils.importESModule(
            "resource://gre/modules/PlacesUtils.sys.mjs",
          );
          const bar = await PlacesUtils.promiseBookmarksTree(PlacesUtils.bookmarks.toolbarGuid);
          return (bar.children ?? [])
            .filter((node) => node.children)
            .map((node) => [node.title, node.children.map((child) => child.title).sort()]);
        });
      await selectTab("One");
      await openOverlay();
      await bookmark("zen-bookmark-tab-menu", "Reading");
      await expectEqual(saved, [["Reading", ["Two"]]], "one tab");
      await inOverlay(
        (rows) => {
          for (const query of rows) {
            document
              .querySelector(query)
              .dispatchEvent(
                new PointerEvent("pointerdown", { bubbles: true, button: 0, ctrlKey: true }),
              );
          }
        },
        [await row("Two"), await row("Three")],
      );
      await bookmark("zen-bookmark-tabs-menu", "Reading");
      await expectEqual(
        saved,
        // The tab on screen is part of a pick. The same folder is used again.
        [["Reading", ["One", "Three", "Two", "Two"]]],
        "several tabs",
      );
      await closeOverlay();
      await inOverlay(() => browser.storage.local.remove("displaySettings"));
    },
  );

  await check("space icons: Zen's own, a line icon, an image and an emoji, in both", async () => {
    const picker = "[data-testid='zen-icon-picker']";
    const inOverlay = (fn, ...args) => zen.inBrowser(OVERLAY, fn, ...args);
    const clickText = (selector, text) =>
      until(
        () =>
          inOverlay(
            (query, wanted) => {
              const found = [...document.querySelectorAll(query)].find((element) =>
                element.textContent.trim().startsWith(wanted),
              );
              found?.click();
              return found !== undefined;
            },
            selector,
            text,
          ),
        text,
      );
    const deckIcon = async (id) =>
      (await send({ type: "getSnapshot" })).spaces.find((space) => space.id === id)?.icon;
    const pickIcon = async (tab, search, ref) => {
      await openOverlay();
      await click(OVERLAY, "[data-space-id][data-active-space]", { button: 2 });
      await clickText("[role='menuitem']", "Change icon…");
      await until(() => shows(OVERLAY, picker), "the picker");
      await clickText(`${picker} [role='radio']`, tab);
      if (tab === "Zen") {
        await until(() => shows(OVERLAY, `${picker} [role='option']`), "Zen's icons");
        await screenshot("icon-picker");
      }
      await inOverlay((text) => {
        const input = document.querySelector("[data-testid='zen-icon-picker-search']");
        input.value = text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, search);
      await until(() => shows(OVERLAY, `[data-testid='zen-icon-${ref}']`), `${ref} in the picker`);
      await click(OVERLAY, `[data-testid='zen-icon-${ref}']`);
      await expectEqual(() => deckIcon(home.id), ref, "icon in Zen Deck");
    };
    const inZen = () =>
      zen.chrome((id) => {
        const { icon } = gZenWorkspaces.getWorkspaceFromId(id);
        const button = document.querySelector(`#zen-workspaces-button [zen-workspace-id="${id}"]`);
        const image = button?.querySelector("img.zen-workspace-icon");
        return {
          icon,
          drawn: image ? image.complete && image.naturalWidth > 0 : button?.textContent,
        };
      }, home.id);

    const zenIcons = await zenTabs("listSpaceIcons");
    if (Object.keys(zenIcons).length < 80) throw new Error("Zen's icons were not read");
    await pickIcon("Zen", "rocket", "zen:rocket");
    await expectEqual(
      inZen,
      { icon: "chrome://browser/skin/zen-icons/selectable/rocket.svg", drawn: true },
      "Zen's rocket",
    );
    await screenshot("icon-zen");
    await closeOverlay();

    await pickIcon("Icons", "coffee", "lucide:coffee");
    await expectEqual(async () => (await inZen()).drawn, true, "line icon drawn by Zen");
    await screenshot("icon-line");
    await closeOverlay();

    const image = "image:dot";
    await send({ type: "setDeckSpaceIcon", id: home.id, icon: image });
    await expectEqual(async () => (await inZen()).drawn, true, "image drawn by Zen");
    await expectEqual(() => deckIcon(home.id), image, "image in Zen Deck");

    await send({ type: "setDeckSpaceIcon", id: home.id, icon: "🦊" });
    await expectEqual(inZen, { icon: "🦊", drawn: "🦊" }, "emoji");
    await send({ type: "setDeckSpaceIcon", id: home.id, icon: "" });
    await expectEqual(() => deckIcon(home.id), "", "no icon");

    await send({ type: "createDeckSpace", name: "Iconic", icon: "zen:heart" });
    await expectEqual(
      async () => deckIcon(await spaceId("Iconic")),
      "zen:heart",
      "a new space with an icon",
    );
    await switchInZen(home.id);
  });

  /**
   * Drops row `dragged` on row `target`, at a part of its height. Drag events, not the
   * mouse: a mouse drag would start Windows' own drag and drop at the user's real cursor.
   * Returns what lit up on the way.
   */
  const dragRow = (dragged, target, at) =>
    zen.inBrowser(
      OVERLAY,
      async (from, onto, part) => {
        const row = (id) => document.querySelector(`[data-deck-id="${id}"]`);
        const dataTransfer = new DataTransfer();
        const fire = (type, element, y) => {
          const box = element.getBoundingClientRect();
          element.dispatchEvent(
            new DragEvent(type, {
              bubbles: true,
              cancelable: true,
              composed: true,
              dataTransfer,
              clientX: box.x + box.width / 2,
              clientY: box.y + box.height * y,
            }),
          );
        };
        const frame = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        if (!row(from).draggable) throw new Error("the row is not draggable");
        row(onto).scrollIntoView({ block: "center" });
        fire("dragstart", row(from), 0.5);
        await frame();
        fire("dragover", row(onto), part);
        await frame();
        const lit = {
          line: row(onto).dataset.drop,
          folder: document.querySelector("[data-drop-into]") !== null,
        };
        fire("drop", row(onto), part);
        fire("dragend", row(from), 0.5);
        return lit;
      },
      dragged,
      target,
      at,
    );

  await check("dropping a row on another row moves the tab in Zen", async () => {
    await openTabs("D1", "D2", "D3");
    await openOverlay();
    const [dragged, target] = await domIds("D1", "D3");
    await until(() => shows(OVERLAY, `[data-deck-id="${dragged}"]`), "the rows to drag");
    await dragRow(dragged, target, 0.2);
    await expectOrder("D1 D3 D2", "D1 dropped above D3");
    await screenshot("list");
    await closeOverlay();
  });

  await check("dropping a row between the tabs of a folder puts it there in Zen", async () => {
    await openTabs("G1", "G2", "G3", "Loose");
    const folderId = await zenTabs("createFolder", "Reading", "", [], "", -1);
    await zenTabs("moveTabsToFolder", [ids.G1, ids.G2, ids.G3], folderId);
    await expectOrder("G1 G2 G3", "before the drag");
    const drop = async (name, onto, at, line) => {
      const [dragged, target] = await domIds(name, onto);
      await openOverlay();
      await until(() => shows(OVERLAY, `[data-deck-id="${target}"]`), "the rows to drag");
      // Outside `expectEqual`, which would try the drag again.
      const lit = await dragRow(dragged, target, at);
      await expectEqual(() => lit, { line, folder: false }, `${name} on ${onto}`);
    };
    await drop("G3", "G1", 0.2, "before");
    await expectOrder("G3 G1 G2", "the last tab dropped above the first");
    await closeOverlay();
    await drop("G3", "G2", 0.8, "after");
    await expectOrder("G1 G2 G3", "the first tab dropped below the last");
    await closeOverlay();
    await drop("Loose", "G2", 0.2, "before");
    await expectTab("Loose", { folder: "Reading", pinned: true });
    await expectOrder("G1 Loose G2 G3", "a loose tab dropped between two");
    await screenshot("list-folder");
    await closeOverlay();
  });

  // ---- The settings page: export, import and sync ----

  const onPage = (fn, ...args) => zen.inBrowser(CURRENT_PAGE, fn, ...args);
  const press = (testId) =>
    onPage((id) => document.querySelector(`[data-testid="${id}"]`).click(), testId);
  const showsId = (testId) => shows(CURRENT_PAGE, `[data-testid="${testId}"]`);
  const stored = (area, key) =>
    onPage(async (name, k) => (await browser.storage[name].get(k))[k] ?? null, area, key);
  const store = (area, items) => onPage((name, i) => browser.storage[name].set(i), area, items);
  const tag = (id, name) => ({ id, name, color: "red" });
  const todo = { id: "todo", title: "Call", createdAt: 1 };
  const look = {
    [home.id]: { color: "#336699", texture: "none", strength: 40, scale: 100 },
  };
  const route = {
    ...{ id: "r", ip: "10.0.0.1", description: "" },
    ...{ hostnames: ["a.example.com"], enabled: false },
  };

  await check("export and import: settings only, then everything", async () => {
    ids.Settings = await zen.inBrowser(
      OVERLAY,
      async () => (await browser.tabs.create({ url: browser.runtime.getURL("options.html") })).id,
    );
    await selectTab("Settings");
    await until(() => showsId("zen-export"), "the settings page");
    await store("local", {
      tagDefinitions: [tag("1", "Work")],
      customTodos: [todo],
      spaceLooks: look,
    });
    await onPage(
      (groups) => browser.runtime.sendMessage({ type: "setGlobalHostOverrides", groups }),
      [{ ...route, enabled: true }],
    );
    await press("zen-export");
    const name = await until(
      () => readdirSync(zen.profile).find((file) => /^zen-deck-[\d-]+\.json$/.test(file)),
      "the export file",
    );
    const text = await until(() => readFileSync(path.join(zen.profile, name), "utf8"), "its text");

    await store("local", {
      ...{ tagDefinitions: [tag("2", "Home")], customTodos: [], spaceLooks: {} },
    });
    await onPage(() => browser.runtime.sendMessage({ type: "setGlobalHostOverrides", groups: [] }));
    const pick = async () => {
      await onPage((content) => {
        const input = document.querySelector("[data-testid='zen-import-file']");
        const files = new DataTransfer();
        files.items.add(new File([content], "export.json", { type: "application/json" }));
        input.files = files.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, text);
      await until(() => showsId("zen-import-choice"), "the choice");
    };
    const note = () =>
      onPage(() => document.querySelector("[data-testid='zen-import-note']")?.textContent ?? null);
    await pick();
    await onPage(() =>
      document.querySelector("[data-testid='zen-export']").scrollIntoView({ block: "center" }),
    );
    await screenshot("import-choice");
    await press("zen-import-settings");
    await expectEqual(note, "The settings are imported.", "note");
    await expectEqual(
      async () => (await stored("local", "tagDefinitions")).map((entry) => entry.name),
      ["Work", "Home"],
      "tags",
    );
    await expectEqual(() => stored("local", "spaceLooks"), look, "space themes");
    await expectEqual(() => stored("local", "customTodos"), [], "todos left alone");
    // What the background uses, not only what is stored.
    await expectEqual(
      () => onPage(() => browser.runtime.sendMessage({ type: "getGlobalHostOverrides" })),
      [route],
      "routes, turned off",
    );
    await pick();
    await press("zen-import-everything");
    await until(() => showsId("zen-import-confirm-yes"), "the question");
    await press("zen-import-confirm-yes");
    await expectEqual(note, "Everything is imported.", "note");
    await expectEqual(() => stored("local", "customTodos"), [todo], "todos");
    await expectEqual(() => stored("local", "tagDefinitions"), [tag("1", "Work")], "tags replaced");
  });

  await check("settings sync: both ways while on, nothing while off", async () => {
    await expectEqual(() => stored("sync", "tagDefinitions"), null, "account while off");
    await press("zen-settingsSync");
    await expectEqual(() => stored("sync", "tagDefinitions"), [tag("1", "Work")], "tags");
    await expectEqual(() => stored("sync", "spaceLooks"), look, "space themes");
    // As another computer would.
    await store("sync", { tagDefinitions: [tag("3", "Elsewhere")] });
    await expectEqual(
      () => stored("local", "tagDefinitions"),
      [tag("3", "Elsewhere")],
      "tags here",
    );
    await store("local", { spaceLooks: {} });
    await expectEqual(() => stored("sync", "spaceLooks"), {}, "a theme taken off");
    await screenshot("settings-sync");
    await press("zen-settingsSync");
    await expectEqual(() => stored("local", "settingsSyncEnabled"), false, "switch");
    await store("local", { tagDefinitions: [] });
    await sleep(2_500);
    await expectEqual(() => stored("sync", "tagDefinitions"), [tag("3", "Elsewhere")], "account");
  });
  await screenshot("sidebar");
} catch (error) {
  failures.push("run");
  console.error(`FAIL ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await zen?.close();
  server.close();
  server.closeAllConnections();
}

console.log(
  failures.length === 0
    ? `\nAll ${checkCount} checks passed.`
    : `\n${failures.length} failed: ${failures.join(", ")}`,
);
process.exitCode = failures.length === 0 ? 0 : 1;
