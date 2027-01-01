// Records short GIFs of the mocked UI harness for release notes.
//
//   node scripts/record-gif.mjs                 # every flow
//   node scripts/record-gif.mjs organize-tabs   # one flow
//   node scripts/record-gif.mjs --mp4-only      # leave the GIFs alone
//
// Each flow drives the harness with Playwright, the video is converted with
// ffmpeg into docs/gifs/<name>.gif (palettegen, for the README and release
// notes) and docs/recordings/<name>.mp4 (for the docs site). Add a flow to
// FLOWS below.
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
const outDir = path.join(root, "docs", "gifs");
const videoDir = path.join(root, "docs", "recordings");
/** Another port lets two halves of the flows record side by side: `PORT=4182 node …`. */
const PORT = Number(process.env.PORT ?? 4179);
const base = `http://127.0.0.1:${PORT}/screenshots/index.html`;
const SIZE = { width: 1500, height: 900 };

const pause = (page, ms) => page.waitForTimeout(ms);

async function openScene(page, scene, extra = "") {
  await page.goto(`${base}?scene=${scene}&busy=1${extra}`);
  await page.locator("[data-testid='zen-search-input']").waitFor();
  await page.locator("[data-omnibar-stage='open']").waitFor();
  await page.locator("[data-testid='zen-search-item']").first().waitFor();
  // The video starts blank; toGif trims everything before this moment.
  page.readyAt = Date.now();
}

/** Longer than the 150 ms default so a 15 fps GIF can show the motion. */
const DEMO_TRANSITION_MS = 500;

async function playOpenClose(page, kind) {
  await openScene(page, "concept-enhanced", `&transition=${kind}&ms=${DEMO_TRANSITION_MS}`);
  await pause(page, DEMO_TRANSITION_MS + 400);
  await page.keyboard.press("Escape");
  await pause(page, DEMO_TRANSITION_MS + 200);
  await page.locator("[data-testid='zen-search-item']").first().waitFor();
  await pause(page, DEMO_TRANSITION_MS + 400);
}

/** Types over what is in the search field, letter by letter. */
async function search(page, query) {
  await page.locator("[data-testid='zen-search-input']").fill("");
  await page.keyboard.type(query, { delay: 170 });
}

/** Picks a colour in the settings beside the search: a hue, then its shade. */
async function pickColor(page, label, { hue, shade }) {
  // Pickr replaces the button's own label, so it is found by the printed one.
  const field = page.getByTestId("zen-theme-colors").locator("> div", { hasText: label });
  await pointAndClick(page, field.locator("button").first());
  const picker = page.locator(".pcr-app.visible");
  await pause(page, 400);
  for (const [part, at] of [
    [picker.locator(".pcr-color-chooser"), { x: hue }],
    [picker.locator(".pcr-color-palette"), shade],
  ]) {
    await glide(page, part, at);
    await page.mouse.down();
    await page.mouse.up();
    await pause(page, 700);
  }
  await page.keyboard.press("Escape");
  await pause(page, 500);
}

/** Flows about settings and controls, where the pointer is part of the story. */
/** @type {Record<string, (page: import("@playwright/test").Page) => Promise<void>>} */
const POINTER_FLOWS = {
  "display-colors": async (page) => {
    await openScene(page, "search-beside-settings");
    await pause(page, 700);
    await pickColor(page, "Accent", { hue: 0.5, shade: { x: 0.75, y: 0.2 } });
    await pickColor(page, "Frame", { hue: 0.6, shade: { x: 0.45, y: 0.8 } });
    await pickColor(page, "Panels", { hue: 0.6, shade: { x: 0.4, y: 0.68 } });
    await pause(page, 1400);
  },
  "folder-groups": async (page) => {
    await openScene(page, "search-beside-settings");
    const folders = page.getByTestId("zen-groupFolders");
    await folders.scrollIntoViewIfNeeded();
    page.readyAt = Date.now();
    await pause(page, 1200);
    for (const toggle of [folders, folders, page.getByTestId("zen-groupSubfolders")]) {
      await pointAndClick(page, toggle);
      await pause(page, 1500);
    }
    await pause(page, 600);
  },
  "space-theme": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const space = page.getByTestId("zen-space-bar").locator("[data-space-id='space-work']");
    await pointAndClick(page, space, { button: "right" });
    await pause(page, 700);
    await pointAndClick(page, page.getByRole("menuitem", { name: "Change theme…" }));
    await pause(page, 700);
    await designTheme(page);
    await pause(page, 1800);
  },
  "space-icon": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const space = page.getByTestId("zen-space-bar").locator("[data-space-id='space-work']");
    await pointAndClick(page, space, { button: "right" });
    await pause(page, 700);
    await pointAndClick(page, page.getByRole("menuitem", { name: "Change icon…" }));
    await pause(page, 1300);
    await page.getByTestId("zen-icon-picker-search").pressSequentially("rock", { delay: 140 });
    await pause(page, 700);
    await pointAndClick(page, page.getByTestId("zen-icon-zen:rocket"));
    await pause(page, 1600);
  },
  setup: async (page) => {
    await page.goto(`${base}?scene=setup-complexity&transition=fade&ms=400`);
    await takeSetup(page);
  },
  tutorial: async (page) => {
    await openScene(page, "tutorial");
    await takeTour(page);
  },
  "tab-drag": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    const row = (name) => page.getByTestId("zen-deck-list").getByRole("option", { name });
    const folder = page
      .getByTestId("zen-folder-section")
      .filter({ hasText: "Docs" })
      .getByTestId("zen-folder-group");
    await dragTo(page, row(/Product roadmap/), row(/Design system/), { x: 0.4, y: 0.25 });
    await dragTo(page, row(/Product roadmap/), folder.first(), { x: 0.2 });
    await pause(page, 900);
  },
  "timers-from-search": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    await pointAndClick(page, page.getByTestId("zen-current-tab").getByTestId("zen-timer-button"));
    await page.getByPlaceholder("tomorrow at 9am, 1d 30m, or every 25 minutes").waitFor();
    await pause(page, 500);
    await page.keyboard.type("friday at 5pm", { delay: 120 });
    await pause(page, 700);
    await page.keyboard.press("Enter");
    await pause(page, 1000);
    await pointAndClick(page, page.locator("button[aria-label='Show active timers']"));
    await page.getByText("Active timers").waitFor();
    await pause(page, 2000);
  },
};

/** @type {Record<string, (page: import("@playwright/test").Page) => Promise<void>>} */
const FLOWS = {
  ...POINTER_FLOWS,
  "search-omnibar": async (page) => {
    await page.goto(`${base}?scene=concept-dev&transition=zoom&ms=${DEMO_TRANSITION_MS}`);
    await page.locator("[data-omnibar-stage='open']").waitFor();
    page.readyAt = Date.now();
    await pause(page, 900);
    for (const query of ["roadmap", "docs.example.com", "@call"]) {
      await search(page, query);
      await pause(page, 1300);
    }
    await page.locator("[data-testid='zen-search-input']").fill("");
    await pause(page, 1300);
  },
  "organize-tabs": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 900);
    await page.locator("[data-testid='zen-organize-forge']").click();
    await pause(page, 500);
    await page.locator("[data-testid='zen-organize-forge-tree']").hover();
    await pause(page, 1600);
    await page.locator("[data-testid='zen-organize-forge-by-issue']").hover();
    await pause(page, 1800);
    await page.locator("[data-testid='zen-organize-forge-by-issue']").click();
    await pause(page, 1600);
  },
  "todo-reorder": async (page) => {
    await openScene(page, "concept-dev");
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
  "issue-sort": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 900);
    const select = page.locator("[data-testid='zen-forge-sort']");
    for (const value of ["desc", "asc", "old", "recent"]) {
      await select.selectOption(value);
      await pause(page, 1100);
    }
  },
  "query-exclude": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 900);
    const input = page.locator("[data-testid='zen-search-input']");
    await input.click();
    for (const ch of "-gitlab") {
      await page.keyboard.type(ch);
      await pause(page, 180);
    }
    await pause(page, 1800);
  },
  "query-help": async (page) => {
    await openScene(page, "concept-dev");
    await pause(page, 700);
    await page.getByTestId("zen-search-help").hover();
    await page.locator("[role='tooltip']").waitFor();
    await pause(page, 2200);
  },
  "command-close": async (page) => {
    await openScene(page, "concept-dev");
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
  "command-menu": async (page) => {
    await openScene(page, "concept-dev");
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
    await openScene(page, "concept-dev");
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
    await openScene(page, "concept-dev");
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
  "custom-todo": async (page) => {
    await openScene(page, "concept-dev");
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
  "transition-fade": (page) => playOpenClose(page, "fade"),
  "transition-zoom": (page) => playOpenClose(page, "zoom"),
  "transition-bottom": (page) => playOpenClose(page, "slide-up"),
  "transition-top": (page) => playOpenClose(page, "slide-down"),
  "transition-left": (page) => playOpenClose(page, "slide-right"),
  "transition-right": (page) => playOpenClose(page, "slide-left"),
};

function toGif(video, gif, trimSeconds) {
  const filter =
    "fps=15,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4";
  const result = spawnSync(
    "ffmpeg",
    ["-y", "-ss", trimSeconds.toFixed(2), "-i", video, "-vf", filter, "-loop", "0", gif],
    {
      stdio: "inherit",
    },
  );
  if (result.status !== 0) throw new Error("ffmpeg failed");
}

// The same settings as Chrome Deck's record-videos.mjs.
function toMp4(video, mp4, trimSeconds) {
  const result = spawnSync(
    "ffmpeg",
    [
      ...["-y", "-ss", trimSeconds.toFixed(2), "-i", video],
      ...["-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2"],
      ...["-c:v", "libx264", "-preset", "medium", "-crf", "24", "-pix_fmt", "yuv420p"],
      ...["-movflags", "+faststart", mp4],
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0) throw new Error("ffmpeg (mp4) failed");
}

const mp4Only = process.argv.includes("--mp4-only");
const wanted = process.argv.slice(2).filter((arg) => arg !== "--mp4-only");
const names = wanted.length > 0 ? wanted : Object.keys(FLOWS);
for (const name of names) {
  if (!FLOWS[name])
    throw new Error(`Unknown flow "${name}". Known: ${Object.keys(FLOWS).join(", ")}`);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(videoDir, { recursive: true });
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
    const dir = mkdtempSync(path.join(tmpdir(), "zen-gif-"));
    const context = await browser.newContext({
      colorScheme: "dark",
      locale: "en-US",
      viewport: SIZE,
      recordVideo: { dir, size: SIZE },
    });
    if (name in POINTER_FLOWS) await context.addInitScript(showPointer);
    const startedAt = Date.now();
    const page = await context.newPage();
    await FLOWS[name](page);
    await context.close(); // flushes the video
    const video = readdirSync(dir).find((file) => file.endsWith(".webm"));
    const source = path.join(dir, video);
    const trim = Math.max(0, (page.readyAt - startedAt) / 1000);
    const made = [path.join(videoDir, `${name}.mp4`)];
    toMp4(source, made[0], trim);
    if (!mp4Only) {
      made.push(path.join(outDir, `${name}.gif`));
      toGif(source, made[1], trim);
    }
    rmSync(dir, { recursive: true, force: true });
    for (const file of made) {
      console.log(`${path.basename(file)} ${(statSync(file).size / 1024 / 1024).toFixed(2)} MB`);
    }
  }
  await browser.close();
} finally {
  spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
}
