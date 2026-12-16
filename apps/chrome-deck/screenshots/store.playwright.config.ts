import { harnessPlaywrightConfig } from "@browser-deck/screenshot-harness";

// Chrome Web Store screenshots: exactly 1280×800 at 1×, the size the store
// asks for. README shots use playwright.config.ts instead.
export default harnessPlaywrightConfig(new URL("..", import.meta.url), {
  port: 4179,
  testMatch: "store.spec.ts",
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
