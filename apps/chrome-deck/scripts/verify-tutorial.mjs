/**
 * Takes the whole tutorial in a real Chromium with the built extension: first run on the
 * New Tab page, every step of the Dev preset in order, on to the side panel, and again
 * from Settings. `pnpm build` first. VERIFY_SHOTS=<folder> saves a picture of each step.
 */
/* global chrome, document, getComputedStyle, requestAnimationFrame, DataTransfer, DragEvent, setTimeout -- in functions that run in the page */
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const extensionPath = path.resolve(import.meta.dirname, "../.output/chrome-mv3");
const shots = process.env.VERIFY_SHOTS;
const profile = await mkdtemp(path.join(tmpdir(), "deck-tutorial-"));
const server = createServer((request, response) => {
  response.setHeader("content-type", "text/html");
  response.end(`<title>Page ${request.url.slice(1)}</title>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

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
  // The tour's pages, without the internet.
  await context.route(/^https:\/\/(en\.wikipedia\.org|github\.com)\//, (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop());
    const title = `${name.replaceAll("_", " ")} - Wikipedia`;
    return route.fulfill({ contentType: "text/html", body: `<title>${title}</title><h1>${title}` });
  });
  // Where the popup is, frame by frame, for as long as it says the same: it must not move.
  await context.addInitScript(() => {
    const places = new Map();
    globalThis.tourPlaces = places;
    const look = () => {
      const popup = document.querySelector("[data-testid='zen-tutorial']");
      if (popup && getComputedStyle(popup).visibility !== "hidden") {
        const { left, top } = popup.getBoundingClientRect();
        const says = `${popup.dataset.step}: ${popup.querySelector("strong").textContent}`;
        const seen = places.get(says) ?? [];
        const place = `${Math.round(left)},${Math.round(top)}`;
        if (seen.at(-1) !== place) places.set(says, [...seen, place]);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const url = (page) => `chrome-extension://${new URL(worker.url()).hostname}/${page}`;
  for (const name of ["alpha", "beta", "gamma"]) {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}`);
  }
  const open = async (name, size) => {
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    if (size) await page.setViewportSize(size);
    await page.goto(url(name));
    return page;
  };
  const card = (page) => page.getByTestId("zen-tutorial");
  const next = (page) => page.getByTestId("zen-tutorial-next");
  const stored = () =>
    worker.evaluate(async () => (await chrome.storage.local.get("tutorialStep")).tutorialStep);
  const seen = [];
  /** Waits for a step, does its task if there is one, and goes on. */
  const step = async (page, id, task) => {
    await page.locator(`[data-testid='zen-tutorial'][data-step='${id}']`).waitFor();
    await page.locator("[data-testid='zen-tutorial'][data-shown]").waitFor();
    await page.waitForTimeout(300);
    const places = await page.evaluate(
      (of) => [...globalThis.tourPlaces].find(([says]) => says.startsWith(`${of}:`))?.[1],
      id,
    );
    if (places?.length !== 1) throw new Error(`${id}: the popup moved ${places?.join(" to ")}`);
    const box = await card(page).boundingBox();
    const view = page.viewportSize();
    if (
      box.x < 0 ||
      box.y < 0 ||
      box.x + box.width > view.width ||
      box.y + box.height > view.height
    )
      throw new Error(`${id}: the popup is not all on screen ${JSON.stringify(box)}`);
    if (shots) await page.screenshot({ path: path.join(shots, `tutorial-${id}.png`) });
    const rings = await page.getByTestId("zen-tutorial-ring").all();
    if (task && rings.length === 0) throw new Error(`${id}: nothing has a ring`);
    const gaps = [];
    for (const ring of rings) {
      const it = await ring.boundingBox();
      const gap = Math.max(
        it.x - (box.x + box.width),
        box.x - (it.x + it.width),
        it.y - (box.y + box.height),
        box.y - (it.y + it.height),
      );
      if (gap < 0) throw new Error(`${id}: the popup covers what it is about`);
      gaps.push(gap);
    }
    // A button can have the others of its row between it and the popup.
    if (gaps.length > 0 && Math.min(...gaps) > 180) {
      throw new Error(`${id}: the popup is ${Math.min(...gaps)}px away from what it is about`);
    }
    if (task) {
      if ((await next(page).textContent()) !== "Skip") throw new Error(`${id}: done too early`);
      await task();
      await page.locator("[data-testid='zen-tutorial-task'][data-done]").waitFor();
    }
    seen.push(id);
    await next(page).click();
  };

  // Deck drops an empty New Tab page when it hears that another tab came on screen, so it
  // must have heard of these first.
  await worker.evaluate(async () => {
    for (let tries = 0; tries < 50; tries++) {
      const { deckState } = await chrome.storage.local.get("deckState");
      const pages = deckState?.tabs.filter((tab) => tab.url.startsWith("http://127")) ?? [];
      if (pages.length === 3) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("Deck does not have the tabs");
  });
  let tab = await open("newtab.html");
  const row = (name) =>
    tab.getByTestId("zen-search-item").filter({ hasText: `${name} - Wikipedia` });
  /** What the user had must be there, untouched, after any end of the tour. */
  const ownTabs = () =>
    worker.evaluate(async () => {
      const { deckState } = await chrome.storage.local.get("deckState");
      const { spaces, folders, tabs, closedTabs = [] } = deckState;
      const { customTodos = [], forgeLabels = {} } = await chrome.storage.local.get();
      const names = (rows) =>
        rows.filter((tab) => tab.url.startsWith("http")).map((tab) => tab.title);
      return JSON.stringify({
        spaces: spaces.map((space) => space.name),
        folders: folders.length,
        tabs: names(tabs).sort(),
        closed: names(closedTabs),
        todos: customTodos.map((todo) => todo.title),
        labels: Object.keys(forgeLabels),
      });
    });
  const before = await ownTabs();
  let input = tab.getByTestId("zen-search-input");

  const until = async (what, read) => {
    for (let tries = 0; tries < 40; tries++) {
      const value = await read();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`waited for ${what}`);
  };

  await check("the first-run setup goes through its steps, and the tour follows", async () => {
    const atStep = (id) => tab.locator(`[data-testid='zen-setup'][data-step='${id}']`).waitFor();
    const press = (id) => tab.getByTestId(id).click();
    const settings = () =>
      worker.evaluate(
        async () => (await chrome.storage.local.get("displaySettings")).displaySettings,
      );
    const shot = async (id) => {
      if (shots) await tab.screenshot({ path: path.join(shots, `setup-${id}.png`) });
    };
    const fits = async (id) => {
      const cut = await tab.evaluate(() => {
        const deck = document.querySelector("[data-omnibar]").getBoundingClientRect();
        return [...document.querySelectorAll("[data-testid^='zen-setup-']")]
          .filter((key) => key.matches("button"))
          .some((key) => key.getBoundingClientRect().bottom > deck.bottom);
      });
      if (cut) throw new Error(`${id}: the buttons are not all on screen`);
      await shot(id);
    };
    await atStep("complexity");
    await fits("complexity");
    // Dragged slowly to the right it passes every preset once, and never goes back.
    const preset = tab.getByTestId("zen-complexity-preset");
    const rail = await preset.boundingBox();
    const dragged = [];
    await tab.mouse.move(rail.x + 8, rail.y + rail.height / 2);
    await tab.mouse.down();
    for (let x = 8; x < rail.width; x += 6) {
      await tab.mouse.move(rail.x + x, rail.y + rail.height / 2);
      const value = await preset.inputValue();
      if (dragged.at(-1) !== value) dragged.push(value);
    }
    await tab.mouse.up();
    if (dragged.join("") !== "0123") throw new Error(`the slider went ${dragged.join(", ")}`);
    await press("zen-setup-next");

    await atStep("theme");
    const deckIs = (hidden) =>
      tab.waitForFunction(
        (wanted) => {
          const style = getComputedStyle(document.querySelector("[data-omnibar]"));
          return (style.visibility === "hidden") === wanted;
        },
        hidden,
        { polling: "raf", timeout: 3000 },
      );
    const away = deckIs(true);
    await press("zen-open-preview");
    await away;
    await deckIs(false);
    await fits("theme");
    await press("zen-setup-next");

    await atStep("actions");
    await fits("actions");
    await press("zen-setup-skip");

    await atStep("size");
    const rowHeight = async () =>
      (await tab.getByTestId("zen-setup-demo").getByTestId("zen-search-item").first().boundingBox())
        .height;
    const before = await rowHeight();
    await tab.getByTestId("zen-setup-demo").hover();
    await tab.keyboard.down("Control");
    for (let notch = 0; notch < 4; notch++) await tab.mouse.wheel(0, -100);
    await tab.keyboard.up("Control");
    await until("bigger rows in the example", async () => (await rowHeight()) > before);
    if ((await settings()).fontSize !== 18) throw new Error("Ctrl and the wheel: not 18px");
    await fits("size");
    await press("zen-setup-skip");

    await atStep("sound");
    if ((await settings()).fontSize !== 14) throw new Error("a skipped step is not put back");
    await press("zen-sound-test-typing");
    await fits("sound");
    await press("zen-setup-back");
    await atStep("size");
    await press("zen-setup-next");
    await press("zen-setup-next");

    await atStep("gaps");
    const spread = async () =>
      (await tab.getByTestId("zen-setup-demo").getByTestId("zen-tab-list").boundingBox()).height;
    const tight = await spread();
    await tab.getByTestId("zen-tabGap").fill("40");
    await until("wider gaps in the example", async () => (await spread()) > tight + 50);
    await fits("gaps");
    await press("zen-setup-skip");

    await atStep("extras");
    await fits("extras");
    await press("zen-setup-next");
    await atStep("agents");
    await fits("agents");
    await press("zen-setup-next");
    await card(tab).waitFor();
  });

  /** The popup under the toolbar button is no page to Playwright, so by DevTools. */
  const inPopup = async (page, expression) => {
    const cdp = await context.newCDPSession(page);
    try {
      const { targetInfos } = await cdp.send("Target.getTargets");
      const target = targetInfos.find((info) => info.url.includes("popup.html?tutorial"));
      if (!target) return undefined;
      const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: target.targetId });
      const answer = new Promise((resolve) =>
        cdp.on("Target.receivedMessageFromTarget", ({ message }) => resolve(JSON.parse(message))),
      );
      const params = { expression, returnByValue: true };
      await cdp.send("Target.sendMessageToTarget", {
        sessionId,
        message: JSON.stringify({ id: 1, method: "Runtime.evaluate", params }),
      });
      return (await answer).result?.result?.value;
    } finally {
      await cdp.detach();
    }
  };

  const expectRows = (...names) =>
    until(`only ${names} in the list`, async () => {
      const rows = await tab.getByTestId("zen-search-item").allInnerTexts();
      return rows.length === names.length && names.every((name) => rows.join().includes(name));
    });
  const expectOwnTabs = () =>
    until("only the user's own tabs", async () => (await ownTabs()) === before).catch(async () => {
      throw new Error(`had ${before}, now ${await ownTabs()}`);
    });

  await check(
    "opening a tab takes the tour along: a popup, then the search over the tab",
    async () => {
      await step(tab, "welcome");
      await tab.locator("[data-step='find']").waitFor();
      await expectRows("Octopus");
      if ((await input.inputValue()) !== "octo") throw new Error("nothing filled in");
      await until("both rings", async () => {
        return (await tab.getByTestId("zen-tutorial-ring").count()) === 2;
      });
      await step(tab, "find");
      await tab.locator("[data-step='open']").waitFor();
      await expectRows("Rabbit");
      if (shots) await tab.screenshot({ path: path.join(shots, "tutorial-open.png") });
      await input.press("Enter");
      const alpha = await until("the rabbit", () =>
        context.pages().find((page) => page.url().endsWith("/Rabbit")),
      );
      const text = await until("the popup", () => inPopup(alpha, "document.body.innerText"));
      if (!text.includes("There is your rabbit")) throw new Error(`the popup says ${text}`);
      seen.push("open");
      const setSize = (fontSize) =>
        worker.evaluate(async (size) => {
          const { displaySettings } = await chrome.storage.local.get("displaySettings");
          await chrome.storage.local.set({ displaySettings: { ...displaySettings, ...size } });
        }, fontSize);
      const cutKeys = `[...document.querySelectorAll("button")].filter((key) => {
        const box = key.getBoundingClientRect();
        return box.bottom > innerHeight || box.right > innerWidth;
      }).length + " of 2, in " + innerWidth + "x" + innerHeight`;
      // It grows with the user's own sizes.
      for (const size of [
        { fontSize: 13, uiScale: 1 },
        { fontSize: 20, uiScale: 1.4 },
      ]) {
        await setSize(size);
        await until(`all buttons in the popup at ${JSON.stringify(size)}`, async () =>
          (await inPopup(alpha, cutKeys))?.startsWith("0 "),
        );
        console.log(`     popup ${await inPopup(alpha, cutKeys)}`);
      }
      await setSize({ fontSize: 13, uiScale: 1 });
      await inPopup(
        alpha,
        "document.querySelector(\"[data-testid='zen-tutorial-search']\").click()",
      );
      const overlay = await until("the search over the tab", () =>
        alpha.frames().find((frame) => frame.url().includes("popup.html?overlay")),
      );
      await overlay.locator("[data-testid='zen-tutorial'][data-step='web']").waitFor();
      await overlay.getByTestId("zen-tutorial-next").click();
      await overlay.locator("[data-testid='zen-tutorial'][data-step='rows']").waitFor();
      await until("the buttons with the ring", () =>
        overlay
          .getByTestId("zen-search-item")
          .filter({ hasText: "Pizza - Wikipedia" })
          .getByTestId("zen-copy-link-button")
          .isVisible(),
      );
      await until("the popup beside those buttons", async () => {
        const ring = overlay.getByTestId("zen-tutorial-ring");
        if ((await ring.count()) !== 1) return false;
        const [it, popup] = [
          await ring.boundingBox(),
          await overlay.getByTestId("zen-tutorial").boundingBox(),
        ];
        const gap = popup.x - (it.x + it.width);
        return gap > 0 && gap < 60 && Math.abs(popup.y - it.y) < 200;
      });
      if (shots) await alpha.screenshot({ path: path.join(shots, "tutorial-rows-over-tab.png") });
      await overlay.getByTestId("zen-tutorial-back").click();
      await overlay.locator("[data-testid='zen-tutorial'][data-step='web']").waitFor();
      // Open, it would keep the keyboard. (Focus itself says nothing here: Playwright fakes it.)
      const moved = (await overlay.evaluate(() => [...globalThis.tourPlaces])).filter(
        ([, places]) => places.length > 1,
      );
      if (moved.length > 0) throw new Error(`the popup moved: ${JSON.stringify(moved)}`);
      const popups = await worker.evaluate(() =>
        chrome.runtime.getContexts({ contextTypes: ["POPUP"] }),
      );
      if (popups.length > 0) throw new Error("the popup is still open");
      if (shots) {
        await alpha.waitForTimeout(500);
        await alpha.screenshot({ path: path.join(shots, "tutorial-over-tab.png") });
        const setStep = (value) =>
          worker.evaluate((tutorialStep) => chrome.storage.local.set({ tutorialStep }), value);
        await setStep("open/opened");
        const popup = await open("popup.html?tutorial", { width: 420, height: 220 });
        await popup.waitForTimeout(300);
        await popup.screenshot({ path: path.join(shots, "tutorial-popup.png") });
        await setStep("web");
        await popup.close();
        // Deck must hear that alpha is on screen again, or it drops the next New Tab page.
        await alpha.waitForTimeout(500);
      }
    },
  );

  await check("the search: every step in order, with what the user does", async () => {
    tab = await open("newtab.html");
    input = tab.getByTestId("zen-search-input");
    await step(tab, "web");
    await step(tab, "rows");
    await step(tab, "menu", () => row("Internal combustion engine").click({ button: "right" }));
    await step(tab, "pick", async () => {
      await row("Pizza").click({ modifiers: ["Control"] });
      await row("Volcano").click({ modifiers: ["Control"] });
    });
    await tab.bringToFront();
    await step(tab, "folders");
    // Chrome says which keys are set; without one, the text has the key Deck suggests.
    await tab.locator("[data-step='spaces'][data-shown]").waitFor();
    const commands = await worker.evaluate(() => chrome.commands.getAll());
    const arrows = { Right: "→", Left: "←" };
    for (const [name, suggested] of [
      ["4-next-space", "Alt+Shift+→"],
      ["5-previous-space", "Alt+Shift+←"],
    ]) {
      const { shortcut } = commands.find((command) => command.name === name);
      const key =
        shortcut.replace(/(Right|Left)( Arrow)?/, (_, arrow) => arrows[arrow]) || suggested;
      const says = await card(tab).textContent();
      if (!says.includes(key)) throw new Error(`no ${key} in: ${says}`);
    }
    await step(tab, "spaces");
    // The button with the ring stays there, also with the pointer on another row.
    await step(tab, "timers", async () => {
      await row("Mars").hover();
      await row("Pizza").getByTestId("zen-timer-button").click();
      const field = tab.getByTestId("zen-timer-when");
      // The form can scroll the clock away: the ring goes on to what is next.
      await until("the ring around the field", async () => {
        const [ring, it] = [
          await tab.getByTestId("zen-tutorial-ring").boundingBox(),
          await field.boundingBox(),
        ];
        return ring && it && ring.y < it.y && ring.y + ring.height > it.y + it.height;
      });
      if (shots) await tab.screenshot({ path: path.join(shots, "tutorial-timer-form.png") });
      await field.fill("20m");
      await field.press("Enter");
    });
    await step(tab, "colours", async () => {
      await row("Volcano").getByTestId("zen-status-button").click();
      await tab.getByRole("menuitemradio").or(tab.getByRole("menuitem")).first().click();
    });
    await step(tab, "todos", () =>
      row("Internal combustion engine").getByTestId("zen-todo-button").click(),
    );
    await step(tab, "typed-todos", async () => {
      if ((await input.inputValue()) !== "@call Sam in 20m") throw new Error("no todo filled in");
      await input.press("Shift+Enter");
      await tab.getByTestId("zen-custom-todo-row").filter({ hasText: "call Sam" }).waitFor();
    });
  });

  await check("it goes on where it was when the search opens again", async () => {
    await tab.reload();
    await tab.locator("[data-step='filters']").waitFor();
    await expectRows("Capybara", "Octopus", "Mars", "Saturn", "Cheese");
    await tab.locator("[data-step='filters'][data-shown]").waitFor();
    const help = tab.getByRole("tooltip").filter({ hasText: "Folder" });
    const [list, popup] = [await help.boundingBox(), await card(tab).boundingBox()];
    if (popup.x + popup.width > list.x && popup.y + popup.height > list.y) {
      throw new Error("the popup is over the list of the ?");
    }
    const mark = await tab.getByTestId("zen-search-help").boundingBox();
    if (list.y < mark.y + mark.height) throw new Error("the list is over the ? itself");
    await step(tab, "filters");
    await help.waitFor({ state: "detached" });
    await tab.locator("[data-step='commands']").waitFor();
    await expectRows("Mars", "Saturn");
    await tab.locator("[data-step='commands'][data-shown]").waitFor();
    const [saturn, above] = [await row("Saturn").boundingBox(), await card(tab).boundingBox()];
    if (Math.abs(above.x - saturn.x) > 20 || above.y - saturn.y - saturn.height > 30) {
      throw new Error("the popup is not under the tabs to close");
    }
    await step(tab, "commands");
  });

  await check("a link to a page that is open goes to that tab, and the tour goes on", async () => {
    await tab.locator("[data-step='reuse'][data-shown]").waitFor();
    if (shots) await tab.screenshot({ path: path.join(shots, "tutorial-reuse.png") });
    await tab.getByTestId("zen-tutorial-link").click();
    const pizza = await until("Pizza on screen", () =>
      context.pages().find((page) => page.url().endsWith("/Pizza")),
    );
    const text = await until("the popup", () => inPopup(pizza, "document.body.innerText"));
    if (!text.includes("Still one Pizza")) throw new Error(`the popup says ${text}`);
    const count = await worker.evaluate(async () => {
      const { deckState } = await chrome.storage.local.get("deckState");
      const isPizza = (tab) => tab.url.endsWith("/Pizza");
      const open = await chrome.tabs.query({});
      return [deckState.tabs.filter(isPizza).length, open.filter(isPizza).length].join();
    });
    if (count !== "1,1") throw new Error(`Deck has, and Chrome shows: ${count} pizzas`);
    seen.push("reuse");
    tab = await open("newtab.html");
    input = tab.getByTestId("zen-search-input");
  });

  await check("the last steps of the search", async () => {
    for (const id of ["names", "issues"]) await step(tab, id);
    await tab.locator("[data-step='labels'][data-shown]").waitFor();
    const labels = await tab.getByTestId("zen-forge-label").allInnerTexts();
    for (const name of ["bug", "tailwind", "documentation"]) {
      if (!labels.includes(name)) throw new Error(`no label ${name}, only ${labels}`);
    }
    await step(tab, "labels");
    // What the text says, to the letter: the button with the ring, a name, Enter.
    await tab.locator("[data-step='tags'][data-shown]").waitFor();
    const issue = tab.getByTestId("zen-issue-entry").first();
    const [ring, button] = [
      await tab.getByTestId("zen-tutorial-ring").boundingBox(),
      await issue.getByTestId("zen-tag-button").boundingBox(),
    ];
    if (Math.abs(ring.x + ring.width / 2 - button.x - button.width / 2) > 2) {
      throw new Error("the ring is not on the tag button");
    }
    if (shots) await tab.screenshot({ path: path.join(shots, "tutorial-tags.png") });
    await issue.getByTestId("zen-tag-button").click();
    await tab.keyboard.type("Bug");
    await tab.keyboard.press("Enter");
    await issue.getByTestId("zen-tag-chip").filter({ hasText: "Bug" }).waitFor();
    seen.push("tags");
    await next(tab).click();
    await step(tab, "hosts", () =>
      tab.getByRole("button", { name: "Host overrides for this tab" }).click(),
    );
    await tab.locator("[data-step='hosts-file'][data-shown]").waitFor();
    if ((await tab.getByTestId("zen-tutorial-ring").count()) !== 1) {
      throw new Error("no ring on Paste hosts file");
    }
    await step(tab, "hosts-file");
    await step(tab, "agents");
  });

  const panel = await open("sidepanel.html", { width: 320, height: 600 });
  await check("the search points at the side panel, which has the rest", async () => {
    // As Zen does, Deck drops an empty New Tab page once another tab is on screen.
    tab = await open("newtab.html");
    await tab.getByText("On to the side panel").waitFor();
    if (shots) await tab.screenshot({ path: path.join(shots, "tutorial-elsewhere.png") });
    await panel.bringToFront();
    await step(panel, "panel");
    const drag = (from, onto, part) =>
      panel.evaluate(
        async ([fromText, target, y]) => {
          const source = [...document.querySelectorAll("li.cd-row")].find((el) =>
            el.textContent.includes(fromText),
          );
          const goal =
            document.querySelector(target) ??
            [...document.querySelectorAll("li.cd-row")].find((el) =>
              el.textContent.includes(target),
            );
          const dataTransfer = new DataTransfer();
          const fire = (type, el, at) => {
            const box = el.getBoundingClientRect();
            el.dispatchEvent(
              new DragEvent(type, {
                ...{ bubbles: true, cancelable: true, dataTransfer },
                clientX: box.x + box.width * 0.7,
                clientY: box.y + box.height * at,
              }),
            );
          };
          const pause = () => new Promise((resolve) => setTimeout(resolve, 80));
          fire("dragstart", source, 0.5);
          await pause();
          fire("dragover", goal, y);
          await pause();
          fire("drop", goal, y);
          source.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer }));
        },
        [from, onto, part],
      );
    await step(panel, "panel-pins", () => drag("Pizza", ".cd-divider-strip", 0.1));
    await step(panel, "panel-split", () => drag("Volcano", "Rabbit", 0.5));
    await panel.bringToFront();
    await step(panel, "panel-folders");
    await step(panel, "panel-spaces");
    await panel.getByText("Changed your mind?").waitFor();
    await panel.waitForTimeout(400);
    if (shots) await panel.screenshot({ path: path.join(shots, "tutorial-to-settings.png") });
    if (await next(panel).count()) throw new Error("the tour can be finished outside Settings");
    const opened = context.waitForEvent("page");
    await panel.getByTestId("zen-tutorial-settings").click();
    const settings = await opened;
    settings.setDefaultTimeout(5_000);
    await step(settings, "finish");
    await card(settings).waitFor({ state: "detached" });
    await card(panel).waitFor({ state: "detached" });
    if (settings.isClosed()) throw new Error("Settings closed");
    await settings.getByText("A tour of what you have turned on").waitFor();
    await settings.close();
    if ((await stored()) != null) throw new Error("it is still running");
  });

  await check("its space goes at the end, and nothing of the user's", async () => {
    await expectOwnTabs();
  });

  await check("Settings starts it again, and it follows the switches", async () => {
    const settings = await open("settings.html", { width: 940, height: 900 });
    const start = settings.getByTestId("zen-tutorial-start");
    await start.waitFor();
    if (shots) await settings.screenshot({ path: path.join(shots, "tutorial-settings.png") });
    const count = async () =>
      Number(/of (\d+)/.exec(await start.locator("../..").textContent())?.[1]);
    await start.click();
    await settings.getByText("Ready at step 1").waitFor();
    if ((await count()) !== seen.length)
      throw new Error(`${await count()} steps, took ${seen.length}`);
    await settings.getByTestId("zen-complexity-timers").click({ force: true });
    await settings.getByText(`of ${seen.length - 1}`).waitFor();
    // By itself, on a New Tab page in the user's window.
    tab = await until("the tour's New Tab page", async () => {
      for (const page of context.pages()) {
        if (await page.locator("[data-step='welcome']").count()) return page;
      }
      return undefined;
    });
    await tab.getByTestId("zen-tutorial-stop").click();
    await card(tab).waitFor({ state: "detached" });
    await settings.getByText("A tour of what you have turned on").waitFor();
    await expectOwnTabs();
  });
} finally {
  await context?.close();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(
    () => {},
  );
}
console.log(failed ? "\nThe tutorial has failures." : "\nAll tutorial checks passed.");
process.exit(failed ? 1 : 0);
