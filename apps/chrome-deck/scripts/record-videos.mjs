// Records short MP4s of the mocked UI harness for the README.
//
//   node scripts/record-videos.mjs                 # every flow
//   node scripts/record-videos.mjs search-typing   # one flow
//
// Each flow drives the harness with Playwright, the video is converted with
// ffmpeg into docs/recordings/<name>.mp4 and docs/gifs/<name>.gif. Add a flow
// to FLOWS below. GitHub strips <video> tags pointing at repository files, so
// the README embeds the GIFs and links the MP4s for full quality.
// (Zen's record-gif.mjs is the GIF-only sibling of this script.)
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
  designTheme,
  dragTo,
  glide,
  pointAndClick,
  showPointer,
  takeSetup,
  takeTour,
} from "@browser-deck/screenshot-harness/pointer";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = path.join(root, "docs", "recordings");
const gifDir = path.join(root, "docs", "gifs");
/** Another port lets two halves of the flows record side by side: `PORT=4181 node …`. */
const PORT = Number(process.env.PORT ?? 4180);
const base = `http://127.0.0.1:${PORT}/screenshots/index.html`;
const SIZE = { width: 1600, height: 1150 };
/** Side panel flows: small enough that the panel's text stays sharp in a 960px GIF. */
const PANEL_SIZE = { width: 1000, height: 880 };
const TOUR_SIZE = { width: 1400, height: 860 };
/** With a pointer, as someone goes through them by hand. */
const TOUR_FLOWS = ["setup", "tutorial"];

const pause = (page, ms) => page.waitForTimeout(ms);

async function openScene(page, scene, extra = "") {
  await page.goto(`${base}?scene=${scene}${extra}`);
  await page.locator("[data-testid='zen-search-input']").waitFor();
  await page.locator("[data-omnibar-stage='open']").waitFor();
  await page.locator("[data-testid='zen-search-item']").first().waitFor();
  // The video starts blank; toMp4 trims everything before this moment.
  page.readyAt = Date.now();
}

async function openSidebar(page, scene = "sidebar") {
  await page.goto(`${base}?scene=${scene}`);
  await page.locator(".cd-sidebar").waitFor();
  await page.locator(".cd-row").first().waitFor();
  page.readyAt = Date.now();
}

const panelRow = (page, name) => page.locator(".cd-row", { hasText: name });
const spaceIcon = (page, name) => page.getByTestId("cd-space").and(page.getByLabel(name));

async function openSpaceDialog(page, space, item) {
  await pointAndClick(page, spaceIcon(page, space), { button: "right" });
  await pause(page, 700);
  await pointAndClick(page, page.getByRole("menuitem", { name: item }));
}

/** Longer than the 150 ms default so the open motion reads on video. */
const DEMO_TRANSITION_MS = 500;

/** @type {Record<string, (page: import("@playwright/test").Page) => Promise<void>>} */
const PANEL_FLOWS = {
  "sidebar-pick": async (page) => {
    await openSidebar(page);
    await pause(page, 800);
    await pointAndClick(page, panelRow(page, "Staging dashboard"), { modifiers: ["Control"] });
    await pause(page, 600);
    await pointAndClick(page, panelRow(page, "Release checklist"), { modifiers: ["Control"] });
    await pause(page, 1800);
  },
  "tab-menu": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    await pointAndClick(page, panelRow(page, "Staging dashboard"), { button: "right" });
    await page.locator("[data-testid='zen-tab-context-menu']").waitFor();
    await pause(page, 600);
    await glide(page, page.locator("[data-testid='zen-reload-menu']"));
    await pause(page, 1600);
  },
  "sidebar-drag": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    const tab = panelRow(page, "Product roadmap");
    await dragTo(page, tab, panelRow(page, "Release checklist"), { x: 0.4, y: 0.25 });
    await dragTo(page, tab, page.locator(".cd-folder-head", { hasText: "Infra" }), { x: 0.4 });
    await pause(page, 900);
  },
  "folder-nest": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    const folder = (name) => page.locator(".cd-folder-head", { hasText: name });
    await dragTo(page, folder("Infra"), folder("Product"), { x: 0.4 });
    await dragTo(page, panelRow(page, "Product roadmap"), folder("Monitoring"), { x: 0.4 });
    await pointAndClick(page, folder("Product"));
    await pause(page, 1200);
    await pointAndClick(page, folder("Product"));
    await pause(page, 1200);
  },
  "split-view": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    const other = panelRow(page, "Weekly sync notes");
    await dragTo(page, panelRow(page, "Product roadmap"), other, { x: 0.75 });
    await page.getByTestId("cd-split").waitFor();
    await pause(page, 1600);
    // The button to separate them shows with the pointer on the pair.
    await glide(page, page.getByTestId("cd-split"), { x: 0.6 });
    await pause(page, 500);
    await pointAndClick(page, page.getByTestId("cd-unsplit"));
    await pause(page, 1600);
  },
  "space-switch": async (page) => {
    await openSidebar(page);
    await pause(page, 900);
    for (const space of ["Personal", "Research", "Work"]) {
      await pointAndClick(page, spaceIcon(page, space));
      await pause(page, 1500);
    }
  },
  "space-theme": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    await openSpaceDialog(page, "Work", "Change theme…");
    await pause(page, 700);
    await designTheme(page);
    await pause(page, 1800);
  },
  "icon-picker": async (page) => {
    await openSidebar(page);
    await pause(page, 700);
    await openSpaceDialog(page, "Work", "Change icon…");
    await page.locator("[data-testid^='zen-icon-lucide:']").first().waitFor();
    await pause(page, 900);
    await page.keyboard.type("rocket", { delay: 150 });
    await pause(page, 900);
    await pointAndClick(page, page.getByTestId("zen-icon-lucide:rocket"));
    await pause(page, 1800);
  },
  "copy-links": async (page) => {
    await openSidebar(page, "sidebar-notes");
    await pause(page, 700);
    for (const name of ["Release checklist", "Staging dashboard"]) {
      await pointAndClick(page, panelRow(page, name), { modifiers: ["Control"] });
      await pause(page, 400);
    }
    await panelRow(page, "Staging dashboard").click({ button: "right" });
    await pause(page, 500);
    await pointAndClick(page, page.getByTestId("zen-copy-links-menu"));
    await pause(page, 500);
    await pointAndClick(page, page.getByRole("textbox", { name: "Notes" }));
    await page.keyboard.press("ControlOrMeta+v");
    await pause(page, 2200);
  },
};

/** @type {Record<string, (page: import("@playwright/test").Page) => Promise<void>>} */
const FLOWS = {
  ...PANEL_FLOWS,
  setup: async (page) => {
    await page.goto(`${base}?scene=setup-complexity&transition=fade&ms=400`);
    await takeSetup(page);
  },
  tutorial: async (page) => {
    await page.goto(`${base}?scene=tutorial`);
    await takeTour(page);
  },
  "overlay-open": async (page) => {
    // Keep the load: the entrance motion is the subject.
    page.readyAt = Date.now();
    await page.goto(`${base}?scene=search-omnibar&transition=zoom&ms=${DEMO_TRANSITION_MS}`);
    await page.locator("[data-testid='zen-search-input']").waitFor();
    await pause(page, DEMO_TRANSITION_MS + 1100);
    await page.keyboard.press("Escape");
    await pause(page, DEMO_TRANSITION_MS + 900);
    await page.locator("[data-testid='zen-search-item']").first().waitFor();
    await pause(page, DEMO_TRANSITION_MS + 900);
  },
  "search-typing": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 800);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "gitlab") {
      await page.keyboard.type(ch);
      await pause(page, 170);
    }
    await pause(page, 1800);
  },
  "command-close": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of ">close") {
      await page.keyboard.type(ch);
      await pause(page, 150);
    }
    await page.locator("[data-testid='zen-command-summary']").waitFor();
    await pause(page, 900);
    await page.keyboard.type(" *", { delay: 180 });
    await pause(page, 800);
    await page.keyboard.type(" search", { delay: 160 });
    await page.locator("[data-testid='zen-command-summary']").waitFor();
    await pause(page, 1800);
  },
  "custom-todo": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "@call Sam in 20m") {
      await page.keyboard.type(ch);
      await pause(page, 120);
    }
    await page.locator("[data-testid='zen-search-todo-timer']").waitFor();
    await pause(page, 1800);
  },
  "open-all-issues": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 800);
    await page.locator("[data-testid='zen-open-all-forge']").hover();
    await pause(page, 1400);
    await page.locator("[data-testid='zen-open-all-forge']").click();
    await pause(page, 1800);
  },
  "timers-list": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    await page.locator("button[aria-label='Show active timers']").click();
    await page.getByText("Active timers").waitFor();
    await pause(page, 1800);
    await page.locator("button[aria-label='Close active timers']").click();
    await pause(page, 1200);
  },
  "settings-scroll": async (page) => {
    await page.goto(`${base}?scene=display-settings`);
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
    page.readyAt = Date.now();
    await pause(page, 900);
    for (let step = 0; step < 3; step += 1) {
      await page.mouse.wheel(0, 650);
      await pause(page, 1100);
    }
    await pause(page, 600);
  },
  "command-menu": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    await page.keyboard.type(">");
    await page.locator("[data-testid='zen-tag-suggestions']").waitFor();
    await pause(page, 900);
    await page.keyboard.press("ArrowDown");
    await pause(page, 500);
    await page.keyboard.press("ArrowDown");
    await pause(page, 1600);
  },
  "query-operator": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "status:g") {
      await page.keyboard.type(ch);
      await pause(page, 140);
    }
    await pause(page, 400);
    await page.keyboard.press("Tab");
    await pause(page, 1800);
  },
  "tag-query": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "tag:") {
      await page.keyboard.type(ch);
      await pause(page, 140);
    }
    await page.locator("[data-testid='zen-tag-suggestions']").waitFor();
    await pause(page, 700);
    await page.keyboard.press("ArrowDown");
    await pause(page, 400);
    await page.keyboard.press("Enter");
    await pause(page, 1600);
  },
  "query-exclude": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 900);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "-gitlab") {
      await page.keyboard.type(ch);
      await pause(page, 180);
    }
    await pause(page, 1800);
  },
  "issue-sort": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 900);
    const select = page.locator("[data-testid='zen-forge-sort']");
    for (const value of ["desc", "asc", "old", "recent"]) {
      await select.selectOption(value);
      await pause(page, 1100);
    }
  },
  "todo-reorder": async (page) => {
    await openScene(page, "search-omnibar");
    const rows = page.locator("[data-testid='zen-todo-row']");
    await rows.first().waitFor();
    await pause(page, 900);
    const from = await rows.nth((await rows.count()) - 1).boundingBox();
    const to = await rows.first().boundingBox();
    if (!from || !to) throw new Error("todo rows not laid out");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const steps = 40;
    for (let i = 1; i <= steps; i += 1) {
      await page.mouse.move(
        from.x + from.width / 2,
        from.y + from.height / 2 + ((to.y - from.y - 4) * i) / steps,
      );
      await pause(page, 40);
    }
    await pause(page, 300);
    await page.mouse.up();
    await pause(page, 1600);
  },
  "timer-form": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 700);
    await page.getByTestId("zen-current-tab").getByTestId("zen-timer-button").click();
    const when = page.getByPlaceholder("tomorrow at 9am, 1d 30m, or every 25 minutes");
    await when.waitFor();
    await pause(page, 500);
    for (const ch of "friday at 5pm") {
      await page.keyboard.type(ch);
      await pause(page, 130);
    }
    await pause(page, 1800);
  },
  "folder-collapse": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 900);
    await page.locator("[data-testid='zen-collapse-tabs']").click();
    await pause(page, 1600);
    await page.locator("[data-testid='zen-collapse-tabs']").click();
    await pause(page, 1600);
  },
  "grouping-toggle": async (page) => {
    await openScene(page, "search-omnibar");
    await pause(page, 900);
    await page.locator("[data-testid='zen-forge-grouping-toggle']").click();
    await pause(page, 2200);
  },
};

function toMp4(video, mp4, trimSeconds) {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      trimSeconds.toFixed(2),
      "-i",
      video,
      "-vf",
      "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "24",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      mp4,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0) throw new Error("ffmpeg failed");
}

// Same palette recipe as Zen Deck's record-gif.mjs, so both READMEs match.
export function toGif(mp4, gif) {
  const filter =
    "fps=15,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4";
  const result = spawnSync("ffmpeg", ["-y", "-i", mp4, "-vf", filter, "-loop", "0", gif], {
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error("ffmpeg (gif) failed");
}

const wanted = process.argv.slice(2);
const names = wanted.length > 0 ? wanted : Object.keys(FLOWS);
for (const name of names) {
  if (!FLOWS[name])
    throw new Error(`Unknown flow "${name}". Known: ${Object.keys(FLOWS).join(", ")}`);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(gifDir, { recursive: true });
const server = spawn(
  "pnpm",
  [
    "exec",
    "vite",
    "--config",
    "screenshots/vite.config.ts",
    "--host",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--strictPort",
  ],
  { cwd: root, shell: true, stdio: "ignore" },
);
try {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* server not up yet */
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 500));
  }
  const browser = await chromium.launch();
  for (const name of names) {
    const dir = mkdtempSync(path.join(tmpdir(), "chrome-deck-record-"));
    const inPanel = name in PANEL_FLOWS;
    const size = inPanel ? PANEL_SIZE : TOUR_FLOWS.includes(name) ? TOUR_SIZE : SIZE;
    const context = await browser.newContext({
      colorScheme: "dark",
      locale: "en-US",
      viewport: size,
      recordVideo: { dir, size },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    if (inPanel || TOUR_FLOWS.includes(name)) await context.addInitScript(showPointer);
    const startedAt = Date.now();
    const page = await context.newPage();
    await FLOWS[name](page);
    await context.close(); // flushes the video
    const video = readdirSync(dir).find((file) => file.endsWith(".webm"));
    const mp4 = path.join(outDir, `${name}.mp4`);
    toMp4(path.join(dir, video), mp4, Math.max(0, (page.readyAt - startedAt) / 1000));
    rmSync(dir, { recursive: true, force: true });
    const gif = path.join(gifDir, `${name}.gif`);
    toGif(mp4, gif);
    console.log(
      `${name}.mp4 ${(statSync(mp4).size / 1024 / 1024).toFixed(2)} MB, .gif ${(statSync(gif).size / 1024 / 1024).toFixed(2)} MB`,
    );
  }
  await browser.close();
} finally {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    server.kill();
  }
}
