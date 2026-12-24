import { harnessPlaywrightConfig } from "@browser-deck/screenshot-harness";

// Chrome Web Store screenshots: exactly 1280×800 at 1×, the size the store
// asks for. README shots use playwright.config.ts instead.
export default harnessPlaywrightConfig(new URL("..", import.meta.url), {
  // Its own port, so it can run beside the other captures and both recorders.
  port: 4181,
  testMatch: "store.spec.ts",
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
