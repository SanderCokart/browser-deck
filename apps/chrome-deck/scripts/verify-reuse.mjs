// End-to-end check of "Reuse tab": loads Chrome Deck unpacked in Chromium and
// opens pages that are already open, the way another app does (Chromium is
// started a second time with the address) and from links on a page.
//
//   pnpm verify:reuse                 (builds first, then verifies)
//   VERIFY_SKIP_BUILD=1               (use the last build)
//
// The window opens off-screen: a headless browser takes no links from outside.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extension = path.join(appDir, ".output", "chrome-mv3");
if (!process.env.VERIFY_SKIP_BUILD) {
  const result = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync(path.join(extension, "manifest.json"))) {
  console.error("No build: run without VERIFY_SKIP_BUILD first.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const profile = mkdtempSync(path.join(tmpdir(), "chrome-deck-verify-reuse-"));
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

const server = createServer((req, res) => {
  if (req.url === "/redirect") {
    res.writeHead(302, { location: "/open" });
    res.end();
    return;
  }
  res.setHeader("content-type", "text/html");
  res.end(`<title>${req.url}</title>
    <a id="new" target="_blank" href="/open">open</a> <a id="same" href="/open">same</a>
    <a id="self" target="_blank" href="/links">self</a>
    <a id="far" target="_blank" href="/elsewhere">far</a>
    <form method="post" action="/open" target="_blank"><button id="post">post</button></form>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: false,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      ...["--window-position=-3000,-3000", "--no-first-run", "--no-default-browser-check"],
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }));
  /** Open pages in Chrome with the one in front, and every Deck tab, by path. */
  const state = () =>
    worker.evaluate(async () => {
      const chrome = globalThis.chrome;
      const web = (await chrome.tabs.query({})).filter((tab) => tab.url.startsWith("http"));
      const pathOf = (url) => new URL(url).pathname;
      const { deckState } = await chrome.storage.local.get("deckState");
      return {
        open: web.map((tab) => pathOf(tab.url)).sort(),
        front: web.filter((tab) => tab.active).map((tab) => pathOf(tab.url)),
        deck: deckState.tabs
          .filter((tab) => tab.url.startsWith("http"))
          .map((tab) => pathOf(tab.url))
          .sort(),
      };
    });
  const reuse = (on) =>
    worker.evaluate(async (reuseExternalTabs) => {
      const { displaySettings } = await globalThis.chrome.storage.local.get("displaySettings");
      await globalThis.chrome.storage.local.set({
        displaySettings: { ...displaySettings, reuseExternalTabs },
      });
    }, on);
  /** As Slack or a mail client does it. */
  const fromApp = (url) =>
    new Promise((resolve) => {
      spawn(chromium.executablePath(), [`--user-data-dir=${profile}`, "--no-first-run", url]).on(
        "exit",
        resolve,
      );
    });
  /** Waits for the tabs to settle on `expected`; opening too many shows up as a difference. */
  const expectState = async (expected) => {
    let last;
    let stable = 0;
    for (let tries = 0; tries < 50 && stable < 5; tries += 1) {
      await sleep(100);
      const now = JSON.stringify(await state());
      stable = now === JSON.stringify(expected) ? stable + 1 : 0;
      last = now;
    }
    if (stable < 5) throw new Error(`got ${last}, expected ${JSON.stringify(expected)}`);
  };
  /** Back to one tab with the links and one with /open. */
  const links = await context.newPage();
  await links.goto(`${base}/links`);
  const reset = async ({ open = true } = {}) => {
    await links.bringToFront();
    for (const page of context.pages()) {
      if (page !== links && page.url().startsWith(base)) await page.close();
    }
    if (open) {
      const page = await context.newPage();
      await page.goto(`${base}/open`);
    }
    await links.bringToFront();
    await expectState({
      open: open ? ["/links", "/open"] : ["/links"],
      front: ["/links"],
      deck: open ? ["/links", "/open"] : ["/links"],
    });
  };
  const reused = { open: ["/links", "/open"], front: ["/open"], deck: ["/links", "/open"] };
  const twice = ["/links", "/open", "/open"];

  await check("the permission it needs adds no warning", async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${new URL(worker.url()).hostname}/options.html`);
    const [now, before] = await page.evaluate(async () => {
      const manifest = globalThis.chrome.runtime.getManifest();
      const ask = (permissions) =>
        globalThis.chrome.management.getPermissionWarningsByManifest(
          JSON.stringify({ ...manifest, permissions }),
        );
      return Promise.all([
        ask(manifest.permissions),
        ask(manifest.permissions.filter((name) => name !== "webNavigation")),
      ]);
    });
    await page.close();
    if (JSON.stringify(now) !== JSON.stringify(before)) {
      throw new Error(`${JSON.stringify(now)} instead of ${JSON.stringify(before)}`);
    }
  });

  await reuse(false);
  await check("switched off, every link opens its own tab", async () => {
    await reset();
    await fromApp(`${base}/open`);
    await expectState({ open: twice, front: ["/open"], deck: twice });
    await reset();
    await links.click("#new");
    await expectState({ open: twice, front: ["/open"], deck: twice });
  });

  await reuse(true);
  await check("a link from another app shows the open tab", async () => {
    await reset();
    await fromApp(`${base}/open?utm_source=slack`);
    await expectState(reused);
    await reset();
    await fromApp(`${base}/redirect`);
    await expectState(reused);
  });

  await check("a link from another app to a new page opens it", async () => {
    await reset({ open: false });
    await fromApp(`${base}/fresh`);
    await expectState({
      open: ["/fresh", "/links"],
      front: ["/fresh"],
      deck: ["/fresh", "/links"],
    });
  });

  await check("a link on a page shows the open tab", async () => {
    await reset();
    await links.click("#new");
    await expectState(reused);
  });

  await check("Ctrl+click, Ctrl+Shift+click and forms still open a second one", async () => {
    await reset();
    await links.click("#same", { modifiers: ["Control"] });
    await expectState({ open: twice, front: ["/links"], deck: twice });
    await reset();
    await links.click("#same", { modifiers: ["Control", "Shift"] });
    await expectState({ open: twice, front: ["/open"], deck: twice });
    await reset();
    await links.click("#post");
    await expectState({ open: twice, front: ["/open"], deck: twice });
  });

  await check("a link to the page it is on opens a new tab", async () => {
    await reset({ open: false });
    await links.click("#self");
    await expectState({
      open: ["/links", "/links"],
      front: ["/links"],
      deck: ["/links", "/links"],
    });
  });

  await check("an unloaded tab in another space is loaded, and Deck goes there", async () => {
    await reset({ open: false });
    const elsewhere = await context.newPage();
    await elsewhere.goto(`${base}/elsewhere`);
    await expectState({
      open: ["/elsewhere", "/links"],
      front: ["/elsewhere"],
      deck: ["/elsewhere", "/links"],
    });
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${new URL(worker.url()).hostname}/sidepanel.html`);
    const send = (message) =>
      panel.evaluate((msg) => globalThis.chrome.runtime.sendMessage(msg), message);
    const saved = () =>
      worker.evaluate(
        async () => (await globalThis.chrome.storage.local.get("deckState")).deckState,
      );
    const first = (await saved()).spaces[0].id;
    await send({ type: "createDeckSpace", name: "Other" });
    const { spaces, tabs } = await saved();
    const other = spaces.find((space) => space.name === "Other").id;
    const id = tabs.find((tab) => tab.url.endsWith("/elsewhere")).id;
    await send({ type: "moveDeckTabsToSpace", ids: [id], spaceId: other });
    await send({ type: "switchSpace", spaceId: first });
    await send({ type: "sleepTabs", tabIds: [], deckTabIds: [id] });
    await panel.close();
    await links.bringToFront();
    const both = ["/elsewhere", "/links"];
    await expectState({ open: ["/links"], front: ["/links"], deck: both });
    await links.click("#far");
    await expectState({ open: both, front: ["/elsewhere"], deck: both });
    const shown = await worker.evaluate(async () => {
      const { deckSession } = await globalThis.chrome.storage.session.get("deckSession");
      return Object.values(deckSession.windows).map((window) => window.spaceId);
    });
    if (!shown.includes(other)) throw new Error("Deck stayed in the first space");
  });
} catch (error) {
  checkCount += 1;
  failures.push("setup");
  console.log(`FAIL setup\n     ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await context?.close().catch(() => undefined);
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log(`\n${checkCount - failures.length}/${checkCount} reuse checks passed`);
process.exit(failures.length > 0 ? 1 : 0);
