/**
 * What Deck remembers of tabs, in a real Chromium with the built extension: the last tab of
 * each space, the pinned URL Ctrl+W goes back to, and the search engine of a tab. It also
 * filters by a right-clicked tag and label. `pnpm build` first.
 */
/* global chrome, document, setTimeout -- in functions that run in the page */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const extensionPath = path.resolve(import.meta.dirname, "../.output/chrome-mv3");
const profile = await mkdtemp(path.join(tmpdir(), "deck-tabs-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = false;
const check = async (name, run) => {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed = true;
    console.log(
      `FAIL ${name}\n     ${String(error.message).split("\n").slice(0, 6).join("\n     ")}`,
    );
  }
};

let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
  // Every page is a title and its address, without the internet. /home sends on to /start.
  await context.route(/^https?:\/\//, (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1) || url.hostname;
    const onward = name === "home" ? `<script>location.replace("/start")</script>` : "";
    // /app goes on to /start too, but by changing its own address a moment later.
    const later = `setTimeout(() => history.pushState({}, "", "/start"), 300)`;
    const app = `<button onclick='history.pushState({}, "", "/off")'>in the app</button>
      ${name === "app" ? `<script>${later}</script>` : ""}`;
    const issue = /issues\/(\d+)$/.exec(name);
    const title = issue ? `Fix ${issue[1]} · Issue #${issue[1]} · o/r` : name;
    const body = `<meta charset="utf-8"><title>${title}</title>${onward}<h1>${title}</h1><a href="/off">off</a>${app}`;
    return route.fulfill({ contentType: "text/html", body });
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const extension = `chrome-extension://${new URL(worker.url()).hostname}`;
  await worker.evaluate(() =>
    chrome.storage.local.set({
      complexitySetupDone: true,
      displaySettings: {
        ...{ tags: true, todos: true, forgeTree: true, forgeLabels: true, fullscreen: true },
        ...{ statusColors: true, contextMenu: true, soundEnabled: false },
      },
    }),
  );
  for (const name of ["a", "b", "c", "d", "e", "f"]) {
    const page = await context.newPage();
    await page.goto(`https://x.test/${name}`);
  }

  // The settings page is a popup window, so no tab of Deck: a place to send messages from.
  const opened = context.waitForEvent("page");
  await worker.evaluate(
    (url) => chrome.windows.create({ url, type: "popup", focused: false }),
    `${extension}/settings.html`,
  );
  const remote = await opened;
  const windowId = await worker.evaluate(
    async () => (await chrome.windows.getAll({ windowTypes: ["normal"] }))[0].id,
  );
  const send = (message) =>
    remote.evaluate((request) => chrome.runtime.sendMessage(request), {
      ...message,
      senderWindowId: windowId,
    });
  const read = () =>
    worker.evaluate(async (id) => {
      const { deckState } = await chrome.storage.local.get("deckState");
      const { deckSession } = await chrome.storage.session.get("deckSession");
      const [active] = await chrome.tabs.query({ active: true, windowId: id });
      return { state: deckState, links: deckSession.links, screen: active?.url ?? "" };
    }, windowId);
  const row = async (name) =>
    (await read()).state.tabs.find((tab) => tab.url === `https://x.test/${name}`);
  const expectScreen = async (wanted, what) => {
    let screen;
    for (let tries = 0; tries < 30; tries++) {
      ({ screen } = await read());
      if (screen.includes(wanted)) break;
      await sleep(100);
    }
    // Chrome's own events come after Deck's: it must still be there then.
    await sleep(250);
    ({ screen } = await read());
    if (!screen.includes(wanted)) throw new Error(`${what}: expected ${wanted}, got ${screen}`);
  };
  const open = async (name) => {
    await send({ type: "switchTab", domId: (await row(name)).id });
    await expectScreen(`/${name}`, `opening ${name}`);
  };
  const press = (command) =>
    worker.evaluate((id) => chrome.commands.onCommand.dispatch(id), command);

  await send({ type: "createDeckSpace", name: "Two" });
  const [one, two] = (await read()).state.spaces.map((space) => space.id);
  const toTwo = await Promise.all(["d", "e", "f"].map(async (name) => (await row(name)).id));
  await send({ type: "moveDeckTabsToSpace", ids: toTwo, spaceId: two });
  const go = (spaceId) => send({ type: "switchSpace", spaceId });

  await check("a space comes back on the tab it was left on", async () => {
    await open("b");
    await go(two);
    await open("e");
    await go(one);
    await expectScreen("/b", "space one");
    await go(two);
    await expectScreen("/e", "space two");
  });

  await check(
    "also after a tab was closed Chrome's own way, beside one of that space",
    async () => {
      await open("c");
      const id = (await row("c")).id;
      const { links } = await read();
      await worker.evaluate((tabId) => chrome.tabs.remove(tabId), links[id].chromeTabId);
      await expectScreen("/b", "after closing c");
      await go(two);
      await expectScreen("/e", "space two");
      await go(one);
      await expectScreen("/b", "space one");
    },
  );

  await check(
    "a space with nothing open is a New Tab page, and loads none of its tabs",
    async () => {
      // Used last of all, and then unloaded: still not opened by going there.
      await go(two);
      await open("d");
      const { state, links } = await read();
      const inTwo = state.tabs.filter((tab) => tab.spaceId === two);
      const tabIds = inTwo.flatMap((tab) => links[tab.id]?.chromeTabId ?? []);
      await go(one);
      await expectScreen("/b", "space one");
      await send({ type: "sleepTabs", tabIds });
      await go(two);
      await expectScreen("newtab", "space two");
      const loaded = async () => {
        const now = await read();
        return inTwo.filter((tab) => now.links[tab.id]).map((tab) => tab.url);
      };
      if ((await loaded()).length > 0) throw new Error(`loaded ${await loaded()}`);

      // From that page to another space with nothing open: the same page stays.
      const page = () =>
        worker.evaluate(async (id) => {
          const tabs = await chrome.tabs.query({ windowId: id });
          return tabs.filter((tab) => tab.url.includes("newtab")).map((tab) => tab.id);
        }, windowId);
      const before = await page();
      await send({ type: "createDeckSpace", name: "Three" });
      await go(two);
      await expectScreen("newtab", "space two again");
      const after = await page();
      if (after.length !== 1 || after[0] !== before[0]) {
        throw new Error(`New Tab pages ${before} became ${after}`);
      }
      if ((await loaded()).length > 0) throw new Error(`loaded ${await loaded()}`);
      await go(one);
      await expectScreen("/b", "space one");
    },
  );

  await check("Ctrl+W on a pin that browsed away goes home first, then closes it", async () => {
    await open("a");
    const pin = (await row("a")).id;
    await send({ type: "setDeckTabsPinned", ids: [pin], pinned: true });
    const page = context.pages().find((candidate) => candidate.url() === "https://x.test/a");
    await page.goto("https://x.test/a/article");
    await expectScreen("/a/article", "browsing on");
    await press("3-close-or-unload");
    await expectScreen("x.test/a", "the first press");
    if ((await read()).screen !== "https://x.test/a") throw new Error("not the pinned URL");
    await press("3-close-or-unload");
    await expectScreen("/b", "the second press");
    const after = await read();
    if (after.links[pin]) throw new Error("the pin is still loaded");
    if (!after.state.tabs.some((tab) => tab.id === pin)) throw new Error("the pin is gone");
  });

  await check("also right after the pin was opened, by a link or inside an app", async () => {
    const pinned = "https://x.test/a";
    const pin = (await read()).state.tabs.find((tab) => tab.pinnedUrl === pinned).id;
    // A link, twice in a row, and an app that changes its own address, twice too.
    const ways = ["a", "a", "button", "button"];
    await send({ type: "switchTab", domId: pin });
    await expectScreen(pinned, "opening the pin");
    // Deck's own tab asked the internet before the pages above were in place for it.
    const failed = context.pages().find((page) => page.url().startsWith("chrome-error:"));
    await failed?.goto(pinned);
    for (const [index, leave] of ways.entries()) {
      const page = context.pages().find((candidate) => candidate.url() === pinned);
      await page.click(leave);
      await expectScreen("/off", `browsing on, way ${index}`);
      await press("3-close-or-unload");
      await expectScreen(pinned, `the key after way ${index}`);
    }
    await press("3-close-or-unload");
    await expectScreen("/b", "the key on the pinned URL");
    if ((await read()).links[pin]) throw new Error("the pin is still loaded");
  });

  for (const [address, how] of [
    ["home", "a redirect"],
    ["app", "an app that starts"],
  ]) {
    await check(`it closes where a pinned URL leads by itself: ${how}`, async () => {
      const page = await context.newPage();
      await page.goto(`https://x.test/${address}-page`);
      await expectScreen(`/${address}-page`, "the page");
      const pin = (await row(`${address}-page`)).id;
      await send({ type: "setDeckTabsPinned", ids: [pin], pinned: true });
      const url = `https://x.test/${address}`;
      await send({ type: "setPinnedUrl", deckTabId: pin, url });
      await page.click("a");
      await expectScreen("/off", "browsing on");
      await press("3-close-or-unload");
      await expectScreen("/start", "the first press");
      await page.click("a");
      await expectScreen("/off", "browsing on from there");
      await press("3-close-or-unload");
      await expectScreen("/start", "the press after that");
      await press("3-close-or-unload");
      await expectScreen("/b", "the last press");
    });
  }

  /** The search over the tab on screen, as Alt+F shows it. */
  const overlayOver = async (page) => {
    await page.bringToFront();
    await sleep(200);
    await worker.evaluate(async (id) => {
      const [tab] = await chrome.tabs.query({ active: true, windowId: id });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content-scripts/overlay.js"],
      });
    }, windowId);
    for (let tries = 0; tries < 50; tries++) {
      const frame = page.frames().find((candidate) => candidate.url().includes("overlay"));
      if (frame && (await frame.getByTestId("zen-search-engine").count())) return frame;
      await sleep(100);
    }
    throw new Error("no search over the page");
  };
  const engineIs = (surface, name) =>
    surface.getByTestId("zen-search-engine").filter({ hasText: name }).waitFor({ timeout: 4_000 });

  await check("a tab keeps the search engine used on it, and others have the default", async () => {
    const searched = await context.newPage();
    await searched.goto("https://duckduckgo.com/?q=rabbits");
    await sleep(500);
    await searched.goto("https://x.test/rabbits");
    await sleep(300);
    const other = context.pages().find((page) => page.url() === "https://x.test/b");
    const overOther = await overlayOver(other);
    await engineIs(overOther, "Google");
    await overOther.getByTestId("zen-search-engine").click();
    await overOther.getByRole("menuitemradio", { name: "Kagi" }).click();
    await engineIs(overOther, "Kagi");
    await engineIs(await overlayOver(searched), "DDG");
    await other.reload();
    await engineIs(await overlayOver(other), "Kagi");
    const { displaySettings } = await worker.evaluate(() =>
      chrome.storage.local.get("displaySettings"),
    );
    if ((displaySettings.searchEngine ?? "google") !== "google") throw new Error("new default");
  });

  await check("a right-clicked tag or label is searched for", async () => {
    for (const number of [1, 2]) {
      const page = await context.newPage();
      await page.goto(`https://github.com/o/r/issues/${number}`);
    }
    await sleep(500);
    await worker.evaluate(() =>
      chrome.storage.local.set({
        forgeLabels: {
          "github.com/o/r/issue/1": {
            labels: [{ name: "help wanted", color: "#008672" }],
            savedAt: Date.now(),
          },
        },
      }),
    );
    const tab = await context.newPage();
    tab.setDefaultTimeout(5_000);
    await tab.goto(`${extension}/newtab.html`);
    const entries = tab.getByTestId("zen-issue-entry");
    const input = tab.getByTestId("zen-search-input");
    const searchedFor = async (query) => {
      await tab.waitForFunction(
        ([wanted]) =>
          document.querySelector("[data-testid='zen-search-input']").value === wanted &&
          document.querySelectorAll("[data-testid='zen-issue-entry']").length === 1,
        [query],
      );
      if (await tab.getByTestId("zen-tab-context-menu").count()) throw new Error("the tab menu");
    };
    await tab.getByTestId("zen-forge-label").click({ button: "right" });
    await searchedFor('tag:"help wanted"');
    await input.fill("");
    await entries.nth(1).hover();
    await entries.nth(1).getByTestId("zen-tag-button").click();
    await tab.keyboard.type("Later");
    await tab.keyboard.press("Enter");
    await tab.keyboard.press("Escape");
    await tab.getByTestId("zen-tag-chip").click({ button: "right" });
    await searchedFor("tag:Later");
  });
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
