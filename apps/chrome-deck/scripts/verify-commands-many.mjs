/**
 * Every `>` command with `*`, on several tabs of another space, from the real
 * Alt+F overlay in a web page: that page can close or go behind another tab
 * halfway. `verify-commands.mjs` runs them on one tab, from a page of its own.
 *
 *   pnpm verify:commands                            both files
 *   node scripts/verify-commands-many.mjs           only these
 *   node scripts/verify-commands-many.mjs group     those with "group" in the name
 *
 * Runs `.output/chrome-mv3`, or the build in VERIFY_OUTPUT.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extension = path.resolve(appDir, process.env.VERIFY_OUTPUT ?? ".output/chrome-mv3");
const AT_ONCE = 4;
const SITE = "https://x.test/";
const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

/** Home has p1, n1 and a copy of it; Other has t1, t2 and o1. Nothing is loaded. */
const tab = (id, kind, spaceId, extra = {}) => ({
  ...{ id, kind, title: `Tab ${id}`, url: SITE + id, lastUsed: 0 },
  ...(spaceId ? { spaceId } : {}),
  ...(kind === "normal" ? {} : { pinnedUrl: SITE + id }),
  ...extra,
});
const folder = (id, spaceId, name) => ({ id, spaceId, name, collapsed: false, pinned: true });
const seed = {
  version: 1,
  spaces: [
    { id: "home", name: "Home" },
    { id: "other", name: "Other" },
  ],
  folders: [folder("work-home", "home", "Work"), folder("work-other", "other", "Work")],
  tabs: [
    tab("e1", "essential"),
    tab("p1", "pinned", "home"),
    tab("n1", "normal", "home"),
    tab("copy", "normal", "home", { url: `${SITE}n1` }),
    tab("t1", "pinned", "other"),
    tab("t2", "pinned", "other"),
    tab("o1", "normal", "other"),
  ],
  closedTabs: [],
  lastSpaceId: "home",
};
const OTHERS = ["o1", "t1", "t2"];

async function withBrowser(run) {
  const profile = mkdtempSync(path.join(tmpdir(), "deck-commands-"));
  const launch = async () => {
    const context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    await context.route(`${SITE}**`, (route) => {
      const title = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>Tab ${title}</title><body>${title}`,
      });
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    return { context, worker };
  };
  let { context, worker } = await launch();
  try {
    await worker.evaluate(
      (deckState) => globalThis.chrome.storage.local.set({ deckState, complexitySetupDone: true }),
      seed,
    );
    await context.close();
    ({ context, worker } = await launch());
    await sleep(1_000);
    await run(deck(context, worker));
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

function deck(context, worker) {
  const stored = (area, key) =>
    worker.evaluate(
      async ([from, name]) => (await globalThis.chrome.storage[from].get(name))[name],
      [area, key],
    );
  const state = () => stored("local", "deckState");
  const session = () => stored("session", "deckSession");
  const ids = (list) => list.map((row) => row.id).sort();
  return {
    state,
    session,
    stored,
    everything: () => worker.evaluate(() => globalThis.chrome.storage.local.get()),
    tabsIn: async (spaceId) => ids((await state()).tabs.filter((row) => row.spaceId === spaceId)),
    folderTabs: async (folderId) =>
      ids((await state()).tabs.filter((row) => row.folderId === folderId)),
    loaded: async () => Object.keys((await session()).links).sort(),
    onScreen: async () => {
      const { links, windows } = await session();
      const shown = Object.values(windows).map((view) => view.activeChromeTabId);
      return Object.keys(links).find((id) => shown.includes(links[id].chromeTabId));
    },
    shownSpace: async () => Object.values((await session()).windows)[0]?.spaceId,
    /** A page of its own under the search; a normal tab of the space on screen. */
    async host(name = "host") {
      const page = await context.newPage();
      await page.goto(SITE + name);
      await sleep(600);
      return page;
    },
    async runOnNewTab(command) {
      const page = await context.newPage();
      await page.goto("chrome://newtab/");
      const input = page.locator("[data-testid='zen-search-input']");
      await input.waitFor({ timeout: 8_000 });
      await sleep(700);
      await input.fill(command);
      await sleep(500);
      await input.press("Shift+Enter");
      await sleep(2_500);
    },
    pageOf: (id) => context.pages().find((page) => page.url() === SITE + id),
    /** Alt+F on that page, the command, Shift+Enter. */
    async run(page, command) {
      await page.bringToFront();
      const search = () =>
        page
          .frames()
          .find((frame) => frame.url().includes("popup.html"))
          ?.locator("[data-testid='zen-search-input']");
      // Most commands leave the search open for the next one.
      if (
        !(await search()
          ?.isVisible()
          .catch(() => false))
      ) {
        await worker.evaluate(async (url) => {
          const { tabs, scripting } = globalThis.chrome;
          const target = (await tabs.query({})).find((row) => row.url === url);
          await scripting.executeScript({
            target: { tabId: target.id },
            files: ["content-scripts/overlay.js"],
          });
        }, page.url());
        for (let tries = 0; !search() && tries < 40; tries++) await sleep(200);
      }
      const input = search();
      if (!input) throw new Error("the search did not open");
      await input.waitFor({ timeout: 8_000 });
      await sleep(700);
      await input.fill(command);
      await sleep(500);
      await input.press("Shift+Enter");
      await sleep(2_500);
    },
  };
}

function equal(actual, expected, what) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

const checks = {
  ">open * loads every match and shows the last": async (d) => {
    await d.run(await d.host(), ">open * space:Other");
    equal(
      (await d.loaded()).filter((id) => OTHERS.includes(id)),
      OTHERS,
      "loaded",
    );
    equal(await d.onScreen(), "o1", "on screen");
  },
  ">reload * loads every match, and stays on the page": async (d) => {
    const page = await d.host();
    const before = await d.onScreen();
    await d.run(page, ">reload * space:Other");
    equal(
      (await d.loaded()).filter((id) => OTHERS.includes(id)),
      OTHERS,
      "loaded",
    );
    equal(await d.onScreen(), before, "on screen");
  },
  ">close * unloads every match, the page under the search too": async (d) => {
    await d.run(await d.host(), ">open * space:Other");
    if (!d.pageOf("o1")) throw new Error(">open * did not show o1");
    await d.run(d.pageOf("o1"), ">close * space:Other");
    equal(
      (await d.loaded()).filter((id) => OTHERS.includes(id)),
      [],
      "still loaded",
    );
    equal(await d.tabsIn("other"), OTHERS, "rows kept");
  },
  ">delete * removes every match and nothing else": async (d) => {
    await d.run(await d.host(), ">delete * space:Other");
    equal(await d.tabsIn("other"), [], "left in Other");
    equal(
      (await d.tabsIn("home")).filter((id) => id.length < 5),
      ["copy", "n1", "p1"],
      "Home",
    );
  },
  ">delete * without a filter leaves the essentials and the window": async (d) => {
    await d.run(await d.host(), ">delete *");
    equal(
      (await d.state()).tabs.map((row) => row.id),
      ["e1"],
      "left",
    );
    equal(Object.keys((await d.session()).windows).length, 1, "windows");
  },
  ">group * makes one folder, in the space of the tabs": async (d) => {
    await d.run(await d.host(), ">group * space:Other -- Trips");
    const made = (await d.state()).folders.filter((row) => row.name === "Trips");
    equal(
      made.map((row) => row.spaceId),
      ["other"],
      "folders called Trips",
    );
    equal(await d.folderTabs(made[0].id), OTHERS, "tabs in it");
  },
  ">group * uses the folder that is there": async (d) => {
    await d.run(await d.host(), ">group * space:Other -- Work");
    const { folders } = await d.state();
    equal(folders.filter((row) => row.name === "Work").length, 2, "folders called Work");
    equal(await d.folderTabs("work-other"), OTHERS, "tabs in it");
  },
  ">space * moves every match to a space that is there": async (d) => {
    await d.run(await d.host(), ">space * space:Other -- home");
    equal(await d.tabsIn("other"), [], "left in Other");
    equal((await d.state()).spaces.length, 2, "spaces");
  },
  ">space * makes the space, and the window stays where it is": async (d) => {
    const page = await d.host();
    const before = await d.onScreen();
    await d.run(page, ">space * space:Other -- Voyage");
    const made = (await d.state()).spaces.find((row) => row.name === "Voyage");
    equal(await d.tabsIn(made?.id), OTHERS, "in Voyage");
    equal(await d.shownSpace(), "home", "space on screen");
    equal(await d.onScreen(), before, "on screen");
  },
  ">space * makes the space, from a New Tab page": async (d) => {
    await d.runOnNewTab(">space * space:Other -- Voyage");
    const made = (await d.state()).spaces.find((row) => row.name === "Voyage");
    equal(await d.tabsIn(made?.id), OTHERS, "in Voyage");
    equal(await d.shownSpace(), "home", "space on screen");
  },
  ">todo * and >done * mark and clear every match": async (d) => {
    const page = await d.host();
    await d.run(page, ">todo * space:Other");
    const on = await all(d);
    for (const id of OTHERS) if (!on.includes(`"${id}"`)) throw new Error(`${id} has no todo`);
    await d.run(page, ">done * space:Other");
    if ((await all(d)) === on) throw new Error("nothing was cleared");
  },
  ">timer * sets a timer on every match": async (d) => {
    await d.run(await d.host(), "space:Other >timer * 20m");
    const on = await all(d);
    for (const id of OTHERS) if (!on.includes(`"${id}"`)) throw new Error(`${id} has no timer`);
  },
  ">alarm makes a timer without a tab": async (d) => {
    await d.run(await d.host(), ">alarm Stretch in 20m");
    equal(
      ((await d.stored("local", "tablessTimers")) ?? []).map((row) => row.title),
      ["Stretch"],
      "alarms",
    );
  },
  ">dedupe deletes the copy and keeps the first": async (d) => {
    await d.run(await d.host(), ">dedupe");
    const same = (await d.state()).tabs.filter((row) => row.url === `${SITE}n1`);
    equal(same.length, 1, "tabs on that page");
    equal(await d.tabsIn("other"), OTHERS, "Other");
  },
  ">fold and >unfold": async (d) => {
    const page = await d.host();
    await d.run(page, ">group * space:Other -- Work");
    await d.run(page, ">fold");
    equal(await d.stored("local", "tabFolderCollapsed"), ["folder:work-other"], "folded");
    await d.run(page, ">unfold");
    equal(await d.stored("local", "tabFolderCollapsed"), [], "after unfold");
  },
};

/** Everything stored per tab, but not the tabs themselves. */
async function all(d) {
  const stored = await d.everything();
  delete stored.deckState;
  return JSON.stringify(stored);
}

const only = process.argv[2]?.toLowerCase();
const queue = Object.entries(checks).filter(([name]) => !only || name.toLowerCase().includes(only));
const total = queue.length;
let failed = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      try {
        await withBrowser(run);
        console.log(`PASS ${name}`);
      } catch (error) {
        failed += 1;
        console.log(`FAIL ${name}\n     ${String(error?.message ?? error).split("\n")[0]}`);
      }
    }
  }),
);
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
