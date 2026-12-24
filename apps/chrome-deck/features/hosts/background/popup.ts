import { formatError } from "@browser-deck/deck/shared/log";
import { isUsableTabId, tabRef, type TabKey } from "@browser-deck/deck/shared/types";

let hostsPopupWindowId: number | undefined;

export function forgetHostOverridesPopupWindow(windowId: number): void {
  if (windowId === hostsPopupWindowId) {
    hostsPopupWindowId = undefined;
  }
}

/**
 * The host override editor in its own window, replacing one already open. For
 * the toolbar popup and New Tab; the overlay shows the editor in place.
 */
export async function openHostOverridesPopup(tab?: TabKey): Promise<void> {
  if (isUsableTabId(hostsPopupWindowId)) {
    await browser.windows.remove(hostsPopupWindowId).catch(() => undefined);
    hostsPopupWindowId = undefined;
  }
  const query =
    tab === undefined
      ? ""
      : `?${new URLSearchParams(Object.entries(tabRef(tab)).map(([name, id]) => [name, String(id)])).toString()}`;
  try {
    const popupWindow = await browser.windows.create({
      url: `${browser.runtime.getURL("/host-overrides-popup.html")}${query}`,
      type: "popup",
      width: 680,
      height: 780,
      focused: true,
    });
    if (isUsableTabId(popupWindow?.id)) {
      hostsPopupWindowId = popupWindow.id;
    }
  } catch (error) {
    console.error("[chrome-deck] Could not open the host override popup:", formatError(error));
  }
}
