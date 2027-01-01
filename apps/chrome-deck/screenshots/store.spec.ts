import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import { captureScenes, type Capture } from "@browser-deck/screenshot-harness/capture";

// Chrome Web Store listing screenshots (store/listing.md), 1280×800, full
// viewport. The store shows them in file-name order. Those
// submitted with 1.0.1 are at its tag.
const storeDir = path.join(fileURLToPath(new URL("..", import.meta.url)), "store", "screenshots");

async function waitForSearch(page: Page, overlay: boolean) {
  await page.locator("[data-testid='zen-search-input']").waitFor();
  if (overlay) await page.locator("[data-omnibar-stage='open']").waitFor();
  await expect(page.locator("[data-testid='zen-search-item']").first()).toBeAttached();
}

async function waitForSidebar(page: Page) {
  await page.locator(".cd-sidebar").waitFor();
  await expect(page.locator(".cd-row").first()).toBeAttached();
}

const captures: Capture[] = [
  { scene: "search-omnibar", file: "1-search.png", ready: (page) => waitForSearch(page, true) },
  {
    scene: "sidebar-split",
    file: "2-side-panel.png",
    ready: async (page) => {
      await waitForSidebar(page);
      await expect(page.locator("[data-harness-pages][data-split]")).toBeVisible();
    },
  },
  {
    scene: "sidebar-personal",
    file: "3-space-theme.png",
    ready: waitForSidebar,
    after: async (page) => {
      await page.getByTestId("cd-space").nth(1).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Change theme…" }).click();
      await expect(page.getByTestId("zen-color-wheel")).toBeVisible();
    },
  },
  {
    scene: "search-omnibar",
    file: "4-commands.png",
    ready: (page) => waitForSearch(page, true),
    after: async (page) => {
      await page.locator("[data-testid='zen-search-input']").fill(">");
      await expect(page.getByTestId("zen-tag-suggestions")).toBeVisible();
    },
  },
  {
    scene: "tutorial",
    file: "5-tutorial.png",
    ready: async (page) => {
      await waitForSearch(page, false);
      await expect(page.locator("[data-testid='zen-tutorial'][data-shown]")).toBeVisible();
    },
  },
];

captureScenes({
  captures,
  outputDir: storeDir,
  themes: [{ name: "dark", colorScheme: "dark", outputDir: storeDir }],
  describe: "Chrome Web Store screenshots",
});
