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

/* global browser, document, innerHeight, innerWidth, gBrowser, gZenWorkspaces, WebExtensionPolicy
   -- in functions that run inside Zen */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { findZen, KEYS, launchZen, until } from "./zen-driver.mjs";

const ADDON_ID = "zen-deck@extension.example";
const OVERLAY = "[id^='zen-deck-omnibar-'] browser";
const CURRENT_PAGE = "#tabbrowser-tabpanels .deck-selected browser";
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = path.join(appDir, ".output", "firefox-mv2");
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
  const build = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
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
  // Skips the first-run card, and gives each row a key that shows an uploaded image.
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
