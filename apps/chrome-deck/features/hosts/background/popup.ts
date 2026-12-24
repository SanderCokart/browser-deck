import { formatError } from "@browser-deck/deck/shared/log";
import { tabRef, type TabKey } from "@browser-deck/deck/shared/types";

/** Asked from Chrome each time: the worker forgets what it opened when it sleeps. */
async function closeOpenEditors(page: string): Promise<void> {
  const open = await browser.tabs.query({ url: `${page}*`, windowType: "popup" });
  await Promise.all(
    open.flatMap((tab) =>
      tab.windowId === undefined
        ? []
        : [browser.windows.remove(tab.windowId).catch(() => undefined)],
    ),
  );
}

/**
 * The host override editor in its own window, replacing one already open. For
 * the toolbar popup and New Tab; the overlay shows the editor in place.
 */
export async function openHostOverridesPopup(tab?: TabKey): Promise<void> {
  const page = browser.runtime.getURL("/host-overrides-popup.html");
  const query =
    tab === undefined
      ? ""
      : `?${new URLSearchParams(Object.entries(tabRef(tab)).map(([name, id]) => [name, String(id)])).toString()}`;
  try {
    await closeOpenEditors(page);
    await browser.windows.create({
      url: `${page}${query}`,
      type: "popup",
      width: 680,
      height: 780,
      focused: true,
    });
  } catch (error) {
    console.error("[chrome-deck] Could not open the host override popup:", formatError(error));
  }
}
