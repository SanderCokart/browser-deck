// End-to-end check of split view: drags tabs together in the real side panel page, and
// compares Deck's pairs with what Chromium itself has split.
//
//   pnpm build && pnpm verify:split
//   VERIFY_SHOTS=<folder> saves pictures of the side panel.
/* global document, DataTransfer, DragEvent, Event, setTimeout, window -- in functions that run in the page */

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
const profile = mkdtempSync(path.join(tmpdir(), "chrome-deck-split-"));
const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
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
  for (let tries = 0; tries < 30; tries++) {
    actual = await read();
    if (isDeepStrictEqual(actual, expected)) return;
    await sleep(200);
  }
  throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const server = createServer((request, response) => {
  response.setHeader("content-type", "text/html");
  response.end(`<title>Page ${request.url.slice(1)}</title>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  for (const name of ["a", "b", "c", "d"]) {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}`);
  }
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 320, height: 420 });
  await panel.goto(`chrome-extension://${new URL(worker.url()).hostname}/sidepanel.html`);
  panel.setDefaultTimeout(5_000);
  const row = (name) => panel.locator("li.cd-row").filter({ hasText: `Page ${name}` });
  await row("d").waitFor();

  const state = () =>
    worker.evaluate(async () => {
      const { deckState } = await globalThis.chrome.storage.local.get("deckState");
      const { deckSession } = await globalThis.chrome.storage.session.get("deckSession");
      const name = (url) => new URL(url).pathname.slice(1);
      const nameOf = (id) => name(deckState.tabs.find((tab) => tab.id === id).url);
      const all = await globalThis.chrome.tabs.query({});
      const views = Map.groupBy(
        all.filter((tab) => tab.splitViewId > 0),
        (tab) => tab.splitViewId,
      );
      return {
        deck: (deckState.splits ?? []).map((split) => split.map(nameOf)),
        chrome: [...views.values()].map((tabs) => tabs.map((tab) => name(tab.url))),
        // The panel is a tab of its own here.
        order: deckState.tabs
          .map((tab) => name(tab.url))
          .filter((page) => page.length === 1)
          .join(""),
        ids: Object.fromEntries(
          Object.entries(deckSession.links).map(([id, link]) => [nameOf(id), link.chromeTabId]),
        ),
        active: all.filter((tab) => tab.active).map((tab) => name(tab.url)),
      };
    });
  const expectSplits = (...pairs) =>
    expectEqual(
      async () => {
        const { deck, chrome } = await state();
        return { deck: deck.sort(), chrome: chrome.sort() };
      },
      { deck: pairs.toSorted(), chrome: pairs.toSorted() },
      "splits",
    );
  const shot = async (name) => {
    if (shots) await panel.screenshot({ path: path.join(shots, `split-${name}.png`) });
  };
  /** Drag events, not the mouse: the panel is a tab here, and Deck may put another on screen. */
  const drag = (from, onto, { x, y, hold, drop = true }) =>
    panel.evaluate(
      async ([fromName, ontoName, partX, partY, wait, letGo]) => {
        const find = (name) =>
          [...document.querySelectorAll("li.cd-row")].find((el) =>
            el.textContent.includes(`Page ${name}`),
          );
        const dataTransfer = new DataTransfer();
        const fire = (type, el) => {
          const box = el.getBoundingClientRect();
          el.dispatchEvent(
            new DragEvent(type, {
              ...{ bubbles: true, cancelable: true, dataTransfer },
              clientX: box.x + box.width * partX,
              clientY: box.y + box.height * partY,
            }),
          );
        };
        const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const source = find(fromName);
        fire("dragstart", source);
        await pause(50);
        fire("dragover", find(ontoName));
        await pause(wait);
        fire("dragover", find(ontoName));
        if (!letGo) return;
        await pause(50);
        fire("drop", find(ontoName));
        fire("dragend", source);
      },
      [from, onto, x, y, hold, drop],
    );

  const startIds = await worker.evaluate(async () => {
    const { deckState } = await globalThis.chrome.storage.local.get("deckState");
    return ["d", "c", "b", "a"].map(
      (page) => deckState.tabs.find((tab) => tab.url.endsWith(`/${page}`)).id,
    );
  });
  await panel.evaluate(
    (ids) => globalThis.chrome.runtime.sendMessage({ type: "reorderDeckTabs", ids }),
    startIds,
  );
  await expectEqual(async () => (await state()).order, "dcba", "start");

  await check("dropped on a tab that is not its neighbour, both are split", async () => {
    await panel.bringToFront();
    await drag("a", "c", { x: 0.8, y: 0.5, hold: 50, drop: false });
    await panel.locator("[data-testid='cd-split-slot']").waitFor({ timeout: 2_000 });
    await shot("slot");
    await panel.evaluate(() => window.dispatchEvent(new Event("pointermove")));
    await drag("a", "c", { x: 0.8, y: 0.5, hold: 50 });
    await expectSplits(["c", "a"]);
    await expectEqual(async () => (await state()).order, "dcab", "order");
    await expectEqual(async () => (await state()).active, ["a"], "on screen");
  });

  await check("near the edge the tab only moves; the left half goes left", async () => {
    await panel.bringToFront();
    await drag("b", "d", { x: 0.2, y: 0.1, hold: 50 });
    await expectEqual(async () => (await state()).order, "bdca", "order");
    await expectSplits(["c", "a"]);
    await panel.bringToFront();
    await drag("b", "d", { x: 0.2, y: 0.5, hold: 50 });
    await expectSplits(["c", "a"], ["b", "d"]);
    await panel.bringToFront();
    await shot("pairs");
  });

  await check("an unloaded half comes back into the split when the pair is opened", async () => {
    const { ids } = await state();
    await panel.evaluate(
      (id) => globalThis.chrome.runtime.sendMessage({ type: "sleepTabs", tabIds: [id] }),
      ids.b,
    );
    await expectEqual(async () => (await state()).chrome, [["c", "a"]], "Chrome's splits");
    await expectEqual(async () => (await state()).deck.length, 2, "Deck's pairs");
    await panel.bringToFront();
    await row("d").click();
    await expectSplits(["c", "a"], ["b", "d"]);
  });

  await check("separated in Chrome, Deck separates them too", async () => {
    const { ids } = await state();
    await worker.evaluate(async (id) => {
      const { splitViewId } = await globalThis.chrome.tabs.get(id);
      await globalThis.chrome.tabs.unsplit(splitViewId);
    }, ids.b);
    await expectSplits(["c", "a"]);
  });

  await check("split in Chrome, Deck shows the pair", async () => {
    const { ids } = await state();
    await worker.evaluate(([b, d]) => globalThis.chrome.tabs.createSplit([b, d]), [ids.b, ids.d]);
    await expectSplits(["c", "a"], ["b", "d"]);
  });

  await check("one half dragged out is a tab by itself; the other pair stays", async () => {
    await panel.bringToFront();
    await drag("d", "a", { x: 0.5, y: 0.9, hold: 50 });
    await expectSplits(["c", "a"]);
    await expectEqual(async () => (await state()).order, "bcad", "order");
    await panel.bringToFront();
    await drag("b", "d", { x: 0.2, y: 0.5, hold: 50 });
    await expectSplits(["b", "d"], ["c", "a"]);
    await expectEqual(async () => (await state()).order, "cabd", "order");
  });

  await check(
    "by mouse: a half drags out, dropped on a tab it pairs again, the button moves the pair",
    async () => {
      /** Playwright's mouse makes Chromium's own drag, without the system's cursor. */
      const mouse = async (from, to) => {
        await panel.bringToFront();
        const at = async ([target, x, y]) => {
          const box = await target.boundingBox();
          return [box.x + box.width * x, box.y + box.height * y];
        };
        // The rows slide to their new places after the last change.
        await sleep(500);
        await panel.mouse.move(...(await at(from)));
        await panel.mouse.down();
        const [x, y] = await at(to);
        await panel.mouse.move(x, y + 3, { steps: 6 });
        await panel.mouse.move(x, y, { steps: 2 });
        await panel.mouse.move(x + 1, y);
        await panel.mouse.move(x, y);
        await panel.mouse.up();
      };
      await mouse([row("d"), 0.5, 0.5], [row("c"), 0.5, 0.1]);
      await expectSplits(["c", "a"]);
      await expectEqual(async () => (await state()).order, "dcab", "order");
      await mouse([row("b"), 0.5, 0.5], [row("d"), 0.2, 0.3]);
      await expectSplits(["b", "d"], ["c", "a"]);
      await expectEqual(async () => (await state()).order, "bdca", "order");
      await panel.bringToFront();
      await row("b").hover();
      const button = panel
        .getByTestId("cd-split")
        .filter({ hasText: "Page b" })
        .getByTestId("cd-unsplit");
      await mouse([button, 0.5, 0.5], [row("a"), 0.5, 0.9]);
      await expectEqual(async () => (await state()).order, "cabd", "order");
      await expectSplits(["b", "d"], ["c", "a"]);
    },
  );

  await check("the button separates a pair, and closing half leaves the other", async () => {
    await panel.bringToFront();
    await row("b").hover();
    await shot("button");
    await panel
      .getByTestId("cd-split")
      .filter({ hasText: "Page b" })
      .getByTestId("cd-unsplit")
      .click();
    await expectSplits(["c", "a"]);
    const { ids } = await state();
    await worker.evaluate((id) => globalThis.chrome.tabs.remove(id), ids.c);
    await expectSplits();
    await expectEqual(async () => (await state()).order, "abd", "order");
  });
} catch (error) {
  failures.push("run");
  console.error(`FAIL ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await context?.close();
  server.close();
  server.closeAllConnections();
  rmSync(profile, { recursive: true, force: true });
}
console.log(
  failures.length === 0 ? `\nAll ${checks} checks passed.` : `\nFailed: ${failures.join(", ")}`,
);
process.exit(failures.length === 0 ? 0 : 1);
