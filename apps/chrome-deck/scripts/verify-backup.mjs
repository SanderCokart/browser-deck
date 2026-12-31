// End-to-end check of export, import and settings sync in a real Chromium: exports
// from one throwaway profile and imports the file in another, through the settings page.
// Chrome's own servers are not part of it: `storage.sync` stays in the profile.
//
//   pnpm build && pnpm verify:backup
//   VERIFY_SHOTS=<folder> saves pictures of the settings page.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = path.join(appDir, ".output", "chrome-mv3");
if (!existsSync(path.join(extensionPath, "manifest.json"))) {
  console.error(`No build at ${extensionPath}: run pnpm build first.`);
  process.exit(1);
}
const shots = process.env.VERIFY_SHOTS;
const work = mkdtempSync(path.join(tmpdir(), "chrome-deck-backup-"));
const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const show = (value) => JSON.stringify(value);
const failures = [];
let checks = 0;

async function check(name, fn) {
  checks += 1;
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectEqual(read, expected, label) {
  let actual;
  for (let tries = 0; tries < 40; tries++) {
    actual = await read();
    if (isDeepStrictEqual(actual, expected)) return;
    await sleep(200);
  }
  throw new Error(`${label}: expected ${show(expected)}, got ${show(actual)}`);
}

const server = createServer((request, response) => {
  response.setHeader("content-type", "text/html");
  response.end(`<title>Page ${request.url.slice(1)}</title>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const page = (name) => `http://127.0.0.1:${server.address().port}/${name}`;

const contexts = [];
async function profile(name) {
  const context = await chromium.launchPersistentContext(path.join(work, name), {
    channel: "chromium",
    headless: true,
    acceptDownloads: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
  contexts.push(context);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  // Its own window, as the toolbar button opens it: Deck leaves such a window alone.
  const opened = context.waitForEvent("page", (candidate) =>
    candidate.url().includes("settings.html"),
  );
  await worker.evaluate(() =>
    globalThis.chrome.windows.create({ url: "/settings.html", type: "popup" }),
  );
  const settings = await opened;
  await settings.getByTestId("zen-export").waitFor();
  const run = (fn, arg) => settings.evaluate(fn, arg);
  return {
    context,
    settings,
    send: (message) => run((m) => globalThis.chrome.runtime.sendMessage(m), message),
    get: (area, key) =>
      run(async ([a, k]) => (await globalThis.chrome.storage[a].get(k))[k], [area, key]),
    set: (area, items) => run(([a, i]) => globalThis.chrome.storage[a].set(i), [area, items]),
    openTab: async (name) => {
      const tab = await context.newPage();
      await tab.goto(page(name));
    },
  };
}
const shot = async (settings, name) => {
  if (!shots) return;
  await settings.getByTestId("zen-export").scrollIntoViewIfNeeded();
  await settings.screenshot({ path: path.join(shots, `${name}.png`) });
};

try {
  const [from, to] = await Promise.all([profile("from"), profile("to")]);
  const deck = async (browser) => {
    const state = await browser.get("local", "deckState");
    const spaceOf = new Map(state.spaces.map((space) => [space.id, space.name]));
    const folderOf = new Map(state.folders.map((folder) => [folder.id, folder.name]));
    return state.tabs
      .map((tab) =>
        [new URL(tab.url).pathname, tab.kind, spaceOf.get(tab.spaceId), folderOf.get(tab.folderId)]
          .filter(Boolean)
          .join(" "),
      )
      .sort();
  };
  const file = path.join(work, "export.json");
  const tag = { id: "t1", name: "Work", color: "red" };

  await check("export downloads a file with the spaces, tabs and settings", async () => {
    for (const name of ["one", "two"]) await from.openTab(name);
    await expectEqual(() => deck(from).then((tabs) => tabs.length), 2, "tabs");
    const state = await from.get("local", "deckState");
    const two = state.tabs.find((tab) => tab.url.endsWith("/two"));
    const { id: folderId } = await from.send({ type: "createDeckFolder", name: "Reading" });
    await from.send({ type: "moveDeckTabsToFolder", ids: [two.id], folderId });
    await from.send({ type: "setTabTags", deckTabId: two.id, tagIds: [tag.id] });
    await from.set("local", {
      tagDefinitions: [tag],
      displaySettings: { fontSize: 17 },
      mcpBridgeEnabled: false,
    });
    await expectEqual(
      () => deck(from),
      ["/one normal Default", "/two pinned Default Reading"],
      "deck",
    );
    const download = from.settings.waitForEvent("download");
    await from.settings.getByTestId("zen-export").click();
    const saved = await download;
    if (!/^tabdeck-\d{4}-\d\d-\d\d\.json$/.test(saved.suggestedFilename())) {
      throw new Error(`file name ${saved.suggestedFilename()}`);
    }
    await saved.saveAs(file);
  });

  const pick = (choice) => to.settings.getByTestId("zen-import-file").setInputFiles(choice);
  const note = () => to.settings.getByTestId("zen-import-note").textContent();

  await check("import refuses another file", async () => {
    await pick({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await expectEqual(note, "This is not a TabDeck export file.", "note");
  });

  await check("settings only leaves the tabs alone", async () => {
    await to.openTab("mine");
    await to.openTab("two");
    await expectEqual(() => deck(to).then((tabs) => tabs.length), 2, "tabs before");
    await pick(file);
    await to.settings.getByTestId("zen-import-choice").waitFor();
    await shot(to.settings, "choice");
    await to.settings.getByTestId("zen-import-settings").click();
    await expectEqual(note, "The settings are imported.", "note");
    await expectEqual(() => to.get("local", "tagDefinitions"), [tag], "tags");
    await expectEqual(
      () => to.settings.getByTestId("zen-fontSize").inputValue(),
      "17",
      "font size shown on the page",
    );
    await expectEqual(() => deck(to), ["/mine normal Default", "/two normal Default"], "deck");
  });

  await check("everything replaces the tabs, and links the pages that are open", async () => {
    const pages = to.context.pages().length;
    await pick(file);
    await to.settings.getByTestId("zen-import-everything").click();
    await shot(to.settings, "confirm");
    await to.settings.getByTestId("zen-import-confirm-yes").click();
    await expectEqual(note, "Everything is imported.", "note");
    // `two` is the imported pin now; `mine` is open, so it stays as a tab.
    await expectEqual(
      () => deck(to),
      ["/mine normal Default", "/one normal Default", "/two pinned Default Reading"],
      "deck",
    );
    await expectEqual(() => to.context.pages().length, pages, "open pages");
    const { tabs } = await to.get("local", "deckState");
    const two = tabs.find((tab) => tab.url.endsWith("/two"));
    const values = await to.get("local", "deckTabValues:tags");
    await expectEqual(() => Object.keys(values), [two.id], "tagged tab");
    // Deck still follows Chrome.
    await to.openTab("later");
    await expectEqual(
      () => deck(to).then((all) => all.includes("/later normal Default")),
      true,
      "later",
    );
  });

  const sync = () => to.settings.getByTestId("zen-settingsSync");
  await check("sync sends settings to the account once it is on", async () => {
    await sleep(2_000);
    await expectEqual(() => to.get("sync", "tagDefinitions"), undefined, "account while off");
    await sync().click({ force: true });
    await expectEqual(() => to.get("sync", "tagDefinitions"), [tag], "tags in the account");
    await shot(to.settings, "sync");
    await to.set("local", { tagDefinitions: [tag, { id: "t2", name: "Home", color: "blue" }] });
    await expectEqual(
      () => to.get("sync", "tagDefinitions").then((tags) => tags.length),
      2,
      "a later change",
    );
  });

  await check("a change in the account shows here, and the next one builds on it", async () => {
    const account = await to.get("sync", "displaySettings");
    await to.set("sync", { displaySettings: { ...account, fontSize: 19 } });
    await expectEqual(
      () => to.settings.getByTestId("zen-fontSize").inputValue(),
      "19",
      "font size shown on the page",
    );
    const before = await to.settings.getByTestId("zen-truncateTabTitles").isChecked();
    await to.settings.getByTestId("zen-truncateTabTitles").click({ force: true });
    await expectEqual(
      () => to.get("sync", "displaySettings").then((settings) => settings.fontSize),
      19,
      "font size in the account",
    );
    await expectEqual(
      () => to.get("sync", "displaySettings").then((settings) => settings.truncateTabTitles),
      !before,
      "the change made here",
    );
  });

  await check("off, changes stay here", async () => {
    await sync().click({ force: true });
    await expectEqual(() => to.get("local", "settingsSyncEnabled"), false, "switch");
    await to.set("local", { tagDefinitions: [] });
    await sleep(2_500);
    await expectEqual(
      () => to.get("sync", "tagDefinitions").then((tags) => tags.length),
      2,
      "account",
    );
  });
} catch (error) {
  failures.push("run");
  console.error(`FAIL ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  server.close();
  server.closeAllConnections();
  rmSync(work, { recursive: true, force: true });
}
console.log(
  failures.length === 0 ? `\nAll ${checks} checks passed.` : `\nFailed: ${failures.join(", ")}`,
);
process.exit(failures.length === 0 ? 0 : 1);
