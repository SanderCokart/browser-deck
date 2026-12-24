import { formatError } from "@browser-deck/deck/shared/log";

/**
 * Wide enough for the page at its full width, with both module columns: the
 * content caps at 60 × the page's fixed 14px (`max-w` in DisplaySettingsApp),
 * plus its padding, a scrollbar and the window frame.
 */
const SETTINGS_POPUP_WIDTH = 940;
const SETTINGS_POPUP_HEIGHT = 820;

/** Asked from Chrome each time: the worker forgets what it opened when it sleeps. */
async function openWindowId(page: string): Promise<number | undefined> {
  const [tab] = await browser.tabs.query({ url: `${page}*`, windowType: "popup" });
  return tab?.windowId;
}

export async function openSettingsPopup(): Promise<void> {
  // settings.html, not options.html: Chrome's options_ui would otherwise
  // open a tiny embedded dialog instead of this sized popup window.
  const page = browser.runtime.getURL("/settings.html");
  try {
    const open = await openWindowId(page);
    if (open !== undefined) {
      await browser.windows.update(open, {
        focused: true,
        width: SETTINGS_POPUP_WIDTH,
        height: SETTINGS_POPUP_HEIGHT,
      });
      return;
    }
    await browser.windows.create({
      url: page,
      type: "popup",
      focused: true,
      width: SETTINGS_POPUP_WIDTH,
      height: SETTINGS_POPUP_HEIGHT,
    });
  } catch (error) {
    console.error("[chrome-deck] Could not open settings popup:", formatError(error));
  }
}
