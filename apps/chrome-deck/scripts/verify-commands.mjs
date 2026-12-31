// End-to-end check of the `>` omnibar commands against the real extension:
// builds Chrome Deck, loads it unpacked in Chromium (Playwright), seeds Deck
// tabs through the real background, then types each command into the actual
// SearchApp (New Tab surface) and asserts on Deck state in storage.
//
//   pnpm verify:commands              (builds first, then verifies)
//   VERIFY_HEADED=1 pnpm verify:commands   (show the browser window)
//
// Exits non-zero if any command fails. The browser profile is a temp dir
// that is deleted afterwards (set VERIFY_KEEP_PROFILE=1 to keep it).

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = path.join(appDir, ".output", "chrome-mv3");

if (!process.env.VERIFY_SKIP_BUILD) {
  const manifest = path.join(extensionPath, "manifest.json");
  if (!existsSync(manifest) || process.env.VERIFY_BUILD) {
    console.log("Building Chrome Deck…");
    const build = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
}
if (!existsSync(path.join(extensionPath, "manifest.json"))) {
  console.error(`No build at ${extensionPath} — run pnpm build first.`);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const failures = [];
let checkCount = 0;

async function until(fn, label, timeout = 20_000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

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

const userDataDir = mkdtempSync(path.join(tmpdir(), "chrome-deck-verify-"));
let context;

async function launch(headed) {
  return chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: !headed,
    // The browser's own dark mode. Playwright's emulation would hide a frame that
    // hands the search the wrong system theme.
    colorScheme: null,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--force-dark-mode",
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
}

async function waitForServiceWorker(ctx) {
  const existing = ctx.serviceWorkers()[0];
  if (existing) return existing;
  return ctx.waitForEvent("serviceworker", { timeout: 20_000 });
}

try {
  const headed = process.env.VERIFY_HEADED === "1";
  context = await launch(headed);
  let worker;
  try {
    worker = await waitForServiceWorker(context);
  } catch {
    if (headed) throw new Error("Extension service worker never started");
    console.log("Headless launch did not load the extension retrying headed…");
    await context.close();
    context = await launch(true);
    worker = await waitForServiceWorker(context);
  }
  const extensionId = new URL(worker.url()).hostname;
  console.log(`Extension ${extensionId} loaded (headed=${headed})`);

  // The surface under test: the overlay search page in its own tab (the
  // full SearchApp). The New Tab page cannot be used: Deck closes its own
  // New Tab tab as soon as real tabs arrive in the window.
  const surfaceUrl = `chrome-extension://${extensionId}/popup.html?overlay`;
  const surface = await context.newPage();
  await surface.goto(surfaceUrl, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  const send = (message) =>
    surface.evaluate(async (msg) => globalThis.chrome.runtime.sendMessage(msg), message);
  const storageGet = (keys) =>
    surface.evaluate(async (k) => globalThis.chrome.storage.local.get(k), keys);
  const snapshot = () => send({ type: "getSnapshot" });
  const deckState = async () => (await storageGet("deckState")).deckState;
  const tabByName = (state, name) => state?.tabs?.find((tab) => tab.name === name);

  // Skip the first-run complexity card, then reload into the real search.
  // The issue navigator is off in the default settings, so turn it on: the
  // organize/pin checks at the end live there.
  await surface.evaluate(async () =>
    globalThis.chrome.storage.local.set({
      complexitySetupDone: true,
      displaySettings: { forgeTree: true, detectForgeIssues: true },
    }),
  );
  await surface.reload({ waitUntil: "domcontentloaded" });
  await surface.locator("[data-testid='zen-search-input']").waitFor({ timeout: 20_000 });
  await surface.locator("[data-testid='zen-search-item']").first().waitFor({ timeout: 20_000 });

  // Seed seven real Chrome tabs; Deck adopts them as its own. The GitHub
  // pair (404 pages, but real URLs) is for the navigator checks at the end.
  const seeds = [
    { url: "https://example.com/", name: "Alpha main" },
    { url: "https://example.org/", name: "Beta parked" },
    { url: "https://www.iana.org/", name: "Gamma pin" },
    { url: "https://example.com/", name: "Alpha copy" },
    { url: "https://example.net/", name: "Delta gone" },
    { url: "https://github.com/acme/app/issues/4", name: "Issue four" },
    { url: "https://github.com/acme/app/pull/8", name: "PR: #4 - !8 - Login fix" },
  ];
  for (const seed of seeds) {
    const page = await context.newPage();
    await page.goto(seed.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  }
  const live = await until(async () => {
    const snap = await snapshot();
    const wanted = [
      "https://example.com/",
      "https://example.org/",
      "https://www.iana.org/",
      "https://example.net/",
      "https://github.com/acme/app/issues/4",
      "https://github.com/acme/app/pull/8",
    ];
    const found = wanted.map((url) => snap.tabs.filter((tab) => tab.url === url && tab.domId));
    return found.every((list) => list.length > 0) ? snap.tabs : null;
  }, "seed tabs to be adopted");

  const byUrl = (url) => live.filter((tab) => tab.url === url && tab.domId);
  const [alpha, alphaCopy] = byUrl("https://example.com/");
  const beta = byUrl("https://example.org/")[0];
  const gamma = byUrl("https://www.iana.org/")[0];
  const delta = byUrl("https://example.net/")[0];
  const issueFour = byUrl("https://github.com/acme/app/issues/4")[0];
  const mrEight = byUrl("https://github.com/acme/app/pull/8")[0];
  for (const [tab, name] of [
    [alpha, "Alpha main"],
    [alphaCopy, "Alpha copy"],
    [beta, "Beta parked"],
    [gamma, "Gamma pin"],
    [delta, "Delta gone"],
    [issueFour, "Issue four"],
    [mrEight, "PR: #4 - !8 - Login fix"],
  ]) {
    await send({ type: "renameDeckTab", deckTabId: tab.domId, name });
  }
  await send({ type: "setDeckTabsPinned", ids: [gamma.domId], pinned: true });
  const spacesBefore = await send({ type: "getSpaces" });
  const defaultSpace = spacesBefore.find((space) => space.isActive) ?? spacesBefore[0];
  await send({ type: "createDeckSpace", name: "Home" });
  await send({ type: "switchSpace", spaceId: defaultSpace.id });
  const homeSpace = (await send({ type: "getSpaces" })).find((space) => space.name === "Home");
  // Park Beta (normal), Gamma (pin), Delta and the forge pair unloaded.
  await send({
    type: "sleepTabs",
    tabIds: [],
    deckTabIds: [beta.domId, gamma.domId, delta.domId, issueFour.domId, mrEight.domId],
  });
  await until(async () => {
    const snap = await snapshot();
    const parked = [
      "Beta parked",
      "Gamma pin",
      "Delta gone",
      "Issue four",
      "PR: #4 - !8 - Login fix",
    ].map((name) => snap.tabs.find((tab) => tab.customLabel === name));
    return parked.every((tab) => tab && tab.loaded === false) ? parked : null;
  }, "seed tabs to unload");
  console.log(
    "Seeded: Alpha live, Alpha copy live, Beta/Gamma/Delta unloaded, Gamma pinned, Home space exists",
  );

  async function runCommand(text, waitTitle) {
    await surface.bringToFront();
    // A command like >open closes the overlay; reopen the surface if so.
    const inputNow = surface.locator("[data-testid='zen-search-input']");
    if (!(await inputNow.isVisible().catch(() => false))) {
      await surface.goto(surfaceUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await inputNow.waitFor({ timeout: 20_000 });
      await surface.locator("[data-testid='zen-search-item']").first().waitFor({ timeout: 20_000 });
    }
    const input = surface.locator("[data-testid='zen-search-input']");
    await input.click();
    await input.fill(text);
    if (waitTitle) {
      // Poll instead of scrollIntoViewIfNeeded: countdown ticks and snapshot
      // refetches re-render the list constantly, detaching rows mid-scroll.
      await until(
        async () =>
          (await surface
            .locator("[data-testid='zen-search-item']")
            .filter({ hasText: waitTitle })
            .first()
            .isVisible()
            .catch(() => false))
            ? true
            : null,
        `filtered list to show ${waitTitle}`,
        10_000,
      );
      await sleep(300);
    }
    await surface.keyboard.press("Shift+Enter");
    await sleep(300);
  }

  const todosOf = async (deckTabId) =>
    send({ type: "getTodos", tabIds: [], deckTabIds: [deckTabId] });

  await check(">timer sets a timer on an unloaded tab", async () => {
    await runCommand("Beta >timer 20m", "Beta parked");
    await until(async () => {
      const snap = await snapshot();
      return snap.timers.some((timer) => timer.domId === beta.domId) ? true : null;
    }, "timer on Beta in snapshot");
  });

  await check(">todo marks an unloaded pin", async () => {
    await runCommand("Gamma >todo", "Gamma pin");
    await until(async () => ((await todosOf(gamma.domId))?.length ?? 0) > 0 || null, "Gamma todo");
  });

  await check(">done clears the todo again", async () => {
    await runCommand("Gamma >done", "Gamma pin");
    await until(
      async () => ((await todosOf(gamma.domId))?.length ?? 0) === 0 || null,
      "Gamma todo cleared",
    );
  });

  await check(">reload loads an unloaded tab", async () => {
    await runCommand("Beta >reload", "Beta parked");
    await until(async () => {
      const snap = await snapshot();
      const row = snap.tabs.find((tab) => tab.domId === beta.domId);
      return row?.loaded !== false ? true : null;
    }, "Beta loaded again");
  });

  await check(">open switches to an unloaded pin", async () => {
    await runCommand("Gamma >open", "Gamma pin");
    await until(async () => {
      const snap = await snapshot();
      const row = snap.tabs.find((tab) => tab.domId === gamma.domId);
      return row?.active === true ? true : null;
    }, "Gamma active");
  });

  await check(">close unloads a live tab but keeps its row", async () => {
    await runCommand("Alpha main >close", "Alpha main");
    await until(async () => {
      const snap = await snapshot();
      const row = snap.tabs.find((tab) => tab.domId === alpha.domId);
      return row && row.loaded === false ? true : null;
    }, "Alpha unloaded, row kept");
  });
  await send({ type: "reloadTabs", tabIds: [], deckTabIds: [alpha.domId] });

  await check(">close on a pin unloads it instead of deleting the row", async () => {
    await runCommand("Gamma >close", "Gamma pin");
    await until(async () => {
      const snap = await snapshot();
      const row = snap.tabs.find((tab) => tab.domId === gamma.domId);
      return row && row.loaded === false && row.pinned === true ? true : null;
    }, "Gamma pin unloaded, row kept");
  });

  await check(">dedupe deletes the spare copy by Deck id", async () => {
    // The copy used last is the one that stays.
    await send({ type: "switchTab", domId: alpha.domId });
    await sleep(1_000);
    await runCommand(">dedupe");
    await until(async () => {
      const state = await deckState();
      return !tabByName(state, "Alpha copy") && tabByName(state, "Alpha main") ? true : null;
    }, "Alpha copy removed, Alpha main kept");
  });

  await check(">group files the tab into a new Deck folder", async () => {
    await runCommand("Alpha main >group -- Trips", "Alpha main");
    await until(async () => {
      const state = await deckState();
      const alphaRow = tabByName(state, "Alpha main");
      const folder = state.folders.find((row) => row.name === "Trips");
      return folder && alphaRow?.folderId === folder.id && folder.pinned === false ? true : null;
    }, "Alpha in Trips folder (normal section)");
  });

  await check(">fold and >unfold collapse and expand folder sections", async () => {
    const state = await deckState();
    const trips = state.folders.find((row) => row.name === "Trips");
    const collapsedKey = `folder:${trips.id}`;
    await runCommand(">fold");
    await until(async () => {
      const stored = await storageGet("tabFolderCollapsed");
      const list = stored.tabFolderCollapsed ?? [];
      return (Array.isArray(list) ? list : []).includes(collapsedKey) ? true : null;
    }, "Trips recorded collapsed");
    await runCommand(">unfold");
    await until(async () => {
      const stored = await storageGet("tabFolderCollapsed");
      const list = stored.tabFolderCollapsed ?? [];
      return (Array.isArray(list) ? list : []).includes(collapsedKey) ? null : true;
    }, "Trips expanded again");
  });

  await check(">space moves the tab to an existing Deck space", async () => {
    await runCommand("Alpha main >space -- Home", "Alpha main");
    await until(async () => {
      const state = await deckState();
      return tabByName(state, "Alpha main")?.spaceId === homeSpace.id ? true : null;
    }, "Alpha in Home");
    await send({ type: "moveDeckTabsToSpace", ids: [alpha.domId], spaceId: defaultSpace.id });
  });

  await check(">space creates a missing space and leaves the window put", async () => {
    await runCommand("Alpha main >space -- Voyage", "Alpha main");
    await until(async () => {
      const state = await deckState();
      const voyage = state.spaces.find((space) => space.name === "Voyage");
      return voyage && tabByName(state, "Alpha main")?.spaceId === voyage.id ? true : null;
    }, "Alpha in Voyage");
    const session = (
      await surface.evaluate(async () => globalThis.chrome.storage.session.get("deckSession"))
    ).deckSession;
    const windowViews = Object.values(session?.windows ?? {});
    if (!windowViews.some((view) => view.spaceId === defaultSpace.id)) {
      throw new Error(
        `window views ${JSON.stringify(windowViews)} — expected one back on ${defaultSpace.id}`,
      );
    }
    await send({ type: "moveDeckTabsToSpace", ids: [alpha.domId], spaceId: defaultSpace.id });
  });

  await check(">delete removes an unloaded tab outright", async () => {
    await runCommand("Delta >delete", "Delta gone");
    await until(async () => {
      const state = await deckState();
      return !tabByName(state, "Delta gone") ? true : null;
    }, "Delta removed from Deck state");
  });

  await check(">alarm creates a tabless timer", async () => {
    await runCommand(">alarm Stretch in 20m");
    await until(async () => {
      const stored = await storageGet("tablessTimers");
      const list = stored.tablessTimers ?? [];
      return list.some((timer) => timer.title === "Stretch") ? true : null;
    }, "Stretch in tablessTimers storage");
  });

  await check(">clear-todos clears tab and tabless todos", async () => {
    await send({ type: "setTodo", deckTabId: alpha.domId, status: "todo" });
    await send({ type: "setTodo", deckTabId: gamma.domId, status: "todo" });
    await surface.evaluate(async () =>
      globalThis.chrome.storage.local.set({
        customTodos: [{ id: "e2e-custom", title: "Call Sam", createdAt: Date.now() }],
      }),
    );
    await runCommand(">clear-todos");
    await until(
      async () =>
        ((await todosOf(alpha.domId))?.length ?? 0) === 0 &&
        ((await todosOf(gamma.domId))?.length ?? 0) === 0 &&
        ((await storageGet("customTodos")).customTodos ?? []).length === 0
          ? true
          : null,
      "all todos cleared",
    );
  });

  // (">fold" is checked right after ">group", while Trips still holds Alpha.)

  await check("pin-all button pins every unpinned issue tab, still unloaded", async () => {
    await surface.bringToFront();
    const pinButton = surface.locator("[data-testid='zen-pin-unpinned-forge']");
    await pinButton.waitFor({ state: "visible", timeout: 15_000 });
    if (!((await pinButton.textContent()) ?? "").includes("2")) {
      throw new Error(
        `pin button badge should count 2 unpinned, got: ${await pinButton.textContent()}`,
      );
    }
    const marks = await surface.locator("[data-testid='zen-unpinned-mark']").count();
    if (marks !== 2) throw new Error(`expected 2 unpinned marks, got ${marks}`);
    await pinButton.click();
    await until(async () => {
      const state = await deckState();
      return tabByName(state, "Issue four")?.kind === "pinned" &&
        tabByName(state, "PR: #4 - !8 - Login fix")?.kind === "pinned"
        ? true
        : null;
    }, "both forge tabs pinned");
    const snap = await snapshot();
    for (const domId of [issueFour.domId, mrEight.domId]) {
      const row = snap.tabs.find((tab) => tab.domId === domId);
      if (!row || row.loaded !== false)
        throw new Error(`${domId} should stay unloaded after pinning`);
    }
  });

  await check(
    "open-all opens every listed issue tab, grouped by issue in the navigator",
    async () => {
      // A todo-marked issue leaves the navigator list; Open all must still load it.
      await send({ type: "setTodo", deckTabId: issueFour.domId, status: "todo" });
      await surface.bringToFront();
      // The MR sits in its issue's own collapsible section, not a branch folder.
      const group = surface.locator("[data-testid='zen-issue-folder']").filter({ hasText: "#4" });
      await group.first().waitFor({ state: "visible", timeout: 15_000 });
      await surface.locator("[data-testid='zen-open-all-forge']").click();
      await until(async () => {
        const snap = await snapshot();
        const rows = [issueFour.domId, mrEight.domId].map((domId) =>
          snap.tabs.find((tab) => tab.domId === domId),
        );
        return rows.every((row) => row && row.loaded !== false) ? true : null;
      }, "both forge tabs opened (loaded)");
    },
  );

  await check("grouping toggle switches by-issue to by-branch and back", async () => {
    await surface.bringToFront();
    const toggle = surface.locator("[data-testid='zen-forge-grouping-toggle']");
    await toggle.click();
    await surface
      .locator("[data-testid='zen-issue-folder']")
      .filter({ hasText: "target unknown" })
      .first()
      .waitFor({ state: "visible", timeout: 15_000 });
    await toggle.click();
    await surface
      .locator("[data-testid='zen-issue-folder']")
      .filter({ hasText: "#4" })
      .first()
      .waitFor({ state: "visible", timeout: 15_000 });
  });

  const chromeTabs = () => surface.evaluate(async () => globalThis.chrome.tabs.query({}));
  const activeUrl = async () => (await chromeTabs()).find((tab) => tab.active)?.url;
  const copiesOf = async (name) => (await deckState()).tabs.filter((tab) => tab.name === name);

  await check("duplicating a pick copies it in the background, next to the originals", async () => {
    await send({ type: "reloadTabs", tabIds: [], deckTabIds: [alpha.domId] });
    await surface.bringToFront();
    await until(async () => (await activeUrl())?.startsWith(surfaceUrl), "search on screen");
    const before = (await chromeTabs()).length;
    await send({ type: "duplicateTabs", tabIds: [], deckTabIds: [alpha.domId, beta.domId] });
    const state = await until(async () => {
      const now = await deckState();
      return now.tabs.filter((tab) => tab.name === "Alpha main").length === 2 ? now : null;
    }, "a second Alpha row");
    const at = state.tabs.findIndex((tab) => tab.id === alpha.domId);
    if (state.tabs[at + 1]?.name !== "Alpha main") throw new Error("copy is not next to Alpha");
    if (!(await activeUrl())?.startsWith(surfaceUrl)) throw new Error("a copy took the screen");
    await sleep(1_000);
    const betaLoaded = (await snapshot()).tabs.find((tab) => tab.domId === beta.domId)?.loaded;
    const added = (await chromeTabs()).length - before;
    const expected = betaLoaded === false ? 1 : 2;
    if (added !== expected) throw new Error(`expected ${expected} new Chrome tabs, got ${added}`);
    if ((await copiesOf("Alpha main")).length !== 2) throw new Error("a copy was adopted twice");
  });

  const drag = async (page, from, to) => {
    const at = async (locator, x, y) => {
      const box = await locator.boundingBox();
      return [box.x + box.width * x, box.y + box.height * y];
    };
    const [x, y] = await at(from, 0.3, 0.5);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 8, { steps: 3 });
    // Aim again on the way, as a hand does: a slot opening or closing moves the rows.
    for (let i = 0; i < 5; i++) {
      const [toX, toY] = await at(to.locator, to.x ?? 0.3, to.y);
      await page.mouse.move(toX + (i % 2), toY, { steps: 5 });
      await sleep(120);
    }
    await to.held?.();
    await page.mouse.up();
  };
  const kindOf = async (id) => (await deckState()).tabs.find((tab) => tab.id === id)?.kind;

  await check("overlay: follows the system theme, over a page that stays visible", async () => {
    // Chrome paints a white canvas behind the frame when the colour schemes differ.
    const url = "https://dark-by-meta.test/";
    const head = '<meta name="color-scheme" content="dark">';
    await context.route(url, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html>${head}<body style="margin:0;background:#202124">`,
      }),
    );
    const page = await context.newPage();
    await page.goto(url);
    await surface.evaluate(async (address) => {
      const { tabs, scripting } = globalThis.chrome;
      const target = (await tabs.query({})).find((tab) => tab.url === address);
      await scripting.executeScript({
        target: { tabId: target.id },
        files: ["content-scripts/overlay.js"],
      });
    }, url);
    await until(() => page.frames().some((frame) => frame.url().includes("overlay")), "the frame");
    await sleep(1_500);
    const corner = await sharp(await page.screenshot({ clip: { x: 2, y: 2, width: 8, height: 8 } }))
      .stats()
      .then(({ channels }) => channels[0].mean);
    const theme = await page
      .frames()
      .find((frame) => frame.url().includes("overlay"))
      .evaluate(() => globalThis.document.querySelector("[data-theme]")?.dataset.theme);
    await page.close();
    if (theme !== "dark") throw new Error(`the system is dark, the search is ${theme}`);
    if (corner > 128) throw new Error(`the page is covered: brightness ${Math.round(corner)}`);
  });

  await check("search: dragging a row above the list makes it an essential", async () => {
    await send({ type: "setDeckTabsPinned", ids: [beta.domId], pinned: false });
    await surface.goto(surfaceUrl, { waitUntil: "domcontentloaded" });
    await surface.bringToFront();
    const list = surface.locator("[data-testid='zen-deck-list']");
    await list.waitFor({ timeout: 10_000 });
    await sleep(500);
    const row = list.locator(`[data-deck-id="${beta.domId}"]`);
    // The list may be scrolled for it: above its edge works from anywhere.
    await row.scrollIntoViewIfNeeded();
    await sleep(300);
    await drag(surface, row, {
      locator: surface.locator("[role='listbox']"),
      y: -0.02,
      held: () => surface.locator("[data-testid='zen-essential-slot']").waitFor({ timeout: 3_000 }),
    });
    await until(async () => (await kindOf(beta.domId)) === "essential", "Beta essential", 5_000);
  });

  await check("search: an essential drags back out, beside a pin", async () => {
    const tile = surface.locator(`[data-essential][data-deck-id="${beta.domId}"]`);
    await tile.waitFor({ timeout: 10_000 });
    const pin = surface.locator(`[data-loose][data-deck-id="${gamma.domId}"]`);
    await drag(surface, tile, { locator: pin, y: 0.2 });
    await until(
      async () => {
        const pins = (await deckState()).tabs.filter(
          (tab) => tab.kind === "pinned" && !tab.folderId,
        );
        // Issue tabs are pins too, but not in this list, so they may sit between.
        const at = (id) => pins.findIndex((tab) => tab.id === id);
        return at(beta.domId) !== -1 && at(beta.domId) < at(gamma.domId);
      },
      "Beta a pin before Gamma",
      5_000,
    );
  });

  await check("side panel: a tab dropped on the space name is the first pin", async () => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await panel.bringToFront();
    const name = panel.locator(".cd-space-name");
    const row = panel.locator(
      `[data-pick-id="${alpha.domId}"], [data-pick-id="deck:${alpha.domId}"]`,
    );
    await row.first().waitFor({ timeout: 10_000 });
    await send({ type: "moveDeckTabsToFolder", ids: [alpha.domId] });
    await send({ type: "setDeckTabsPinned", ids: [alpha.domId], pinned: false });
    await sleep(500);
    await drag(panel, row.first(), { locator: name, y: 0.8 });
    await until(
      async () => {
        const pins = (await deckState()).tabs.filter(
          (tab) => tab.kind === "pinned" && !tab.folderId,
        );
        return pins.find((tab) => tab.spaceId === defaultSpace.id)?.id === alpha.domId;
      },
      "Alpha the first pin",
      5_000,
    );
    await panel.close();
    await send({ type: "setDeckTabsPinned", ids: [alpha.domId], pinned: false });
  });

  for (const how of ["tab menu", "custom quick action"]) {
    await check(`${how}: Duplicate opens the copy`, async () => {
      await surface.evaluate(async () =>
        globalThis.chrome.storage.local.set({
          quickActions: {
            custom: [
              {
                ...{ id: "dup", title: "Copy tab", tooltip: "", iconId: "copy" },
                command: { type: "duplicateTab" },
              },
            ],
          },
        }),
      );
      const before = (await copiesOf("Alpha main")).length;
      await surface.goto(surfaceUrl, { waitUntil: "domcontentloaded" });
      await surface.bringToFront();
      await surface.locator("[data-testid='zen-search-input']").fill("Alpha main");
      const row = surface
        .locator("[data-testid='zen-search-item']")
        .filter({ hasText: "Alpha main" })
        .first();
      if (how === "tab menu") {
        await row.click({ button: "right", timeout: 10_000 });
        await surface.locator("[data-testid='zen-duplicate-menu']").click({ timeout: 10_000 });
      } else {
        await row.hover({ timeout: 10_000 });
        await row.locator("[data-testid='zen-custom-action-dup']").click({ timeout: 10_000 });
      }
      await until(
        async () => (await copiesOf("Alpha main")).length === before + 1,
        "one more Alpha row",
      );
      await until(
        async () => (await activeUrl()) === "https://example.com/",
        "the copy on screen",
        10_000,
      );
    });
  }

  await check("Alt+Shift+D: the copy opens right below the tab on screen", async () => {
    const activeDeckTab = () =>
      surface.evaluate(async () => {
        const [tab] = await globalThis.chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const { deckSession } = await globalThis.chrome.storage.session.get("deckSession");
        const links = Object.entries(deckSession.links);
        return links.find(([, link]) => link.chromeTabId === tab.id)?.[0];
      });
    const original = await until(activeDeckTab, "a Deck tab on screen", 5_000);
    // Playwright's keys go to the page, not to Chrome's shortcuts.
    await worker.evaluate(() => globalThis.chrome.commands.onCommand.dispatch("8-duplicate-tab"));
    const copy = await until(async () => {
      const active = await activeDeckTab();
      return active && active !== original ? active : null;
    }, "the copy on screen");
    const { tabs } = await deckState();
    const at = tabs.findIndex((tab) => tab.id === original);
    if (tabs[at + 1]?.id !== copy) throw new Error("the copy is not right below its original");
    if (tabs[at + 1].url !== tabs[at].url) throw new Error("the copy has another page");
  });
} catch (error) {
  failures.push("setup");
  console.log(`FAIL setup\n     ${error instanceof Error ? error.message : String(error)}`);
} finally {
  if (context) await context.close().catch(() => undefined);
  if (process.env.VERIFY_KEEP_PROFILE) {
    console.log(`Kept profile at ${userDataDir}`);
  } else {
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

console.log(
  `\n${checkCount - failures.length + (failures.includes("setup") ? 0 : 0)}/${checkCount} command checks passed`,
);
if (failures.length > 0) {
  console.log(`Failed: ${failures.join(", ")}`);
  process.exit(1);
}
