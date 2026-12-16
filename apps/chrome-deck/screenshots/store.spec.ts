import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import { captureScenes, type Capture } from "@browser-deck/screenshot-harness/capture";

// Chrome Web Store listing screenshots (store/listing.md), 1280×800, full
// viewport. The store shows them in file-name order.
const storeDir = path.join(fileURLToPath(new URL("..", import.meta.url)), "store", "screenshots");

async function waitForSearch(page: Page, overlay: boolean) {
  await page.locator("[data-testid='zen-search-input']").waitFor();
  if (overlay) await page.locator("[data-omnibar-stage='open']").waitFor();
  await expect(page.locator("[data-testid='zen-search-item']").first()).toBeAttached();
}

const captures: Capture[] = [
  { scene: "search-omnibar", file: "1-search.png", ready: (page) => waitForSearch(page, true) },
  {
    scene: "sidebar",
    file: "2-side-panel.png",
    ready: async (page) => {
      await page.locator(".cd-sidebar").waitFor();
      await expect(page.locator(".cd-row").first()).toBeAttached();
    },
  },
  {
    scene: "search-omnibar",
    file: "3-commands.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill(">");
      await expect(page.getByTestId("zen-tag-suggestions")).toBeVisible();
    },
  },
  {
    scene: "timers-from-search",
    file: "4-timers.png",
    ready: async (page) => {
      await page.locator("[data-omnibar-stage='open']").waitFor();
      await expect(page.getByText("Active timers")).toBeVisible();
    },
  },
  { scene: "newtab", file: "5-new-tab.png", ready: (page) => waitForSearch(page, false) },
];

captureScenes({
  captures,
  outputDir: storeDir,
  themes: [{ name: "dark", colorScheme: "dark", outputDir: storeDir }],
  describe: "Chrome Web Store screenshots",
});
