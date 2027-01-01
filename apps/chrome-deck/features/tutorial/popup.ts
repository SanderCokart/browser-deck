import { HIDE_OMNIBAR_MESSAGE } from "@/features/search/overlay-hide";
import { openSearchPopup } from "@/features/search/toolbar-popup";

const PAGE = "popup.html?tutorial";
const OPEN_SEARCH = "chrome-deck:tutorial-open-search";
const CLOSE_WAIT_MS = 500;

/** From the popup: the search has to come from outside it, as the popup goes first. */
export const askForSearch = () => browser.runtime.sendMessage({ type: OPEN_SEARCH });

export function onAskForSearch(open: () => Promise<void>): void {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if ((raw as { type?: string } | null)?.type === OPEN_SEARCH) void open();
  });
}

export const openTutorialPopup = (tabId: number | undefined) => openSearchPopup(tabId, PAGE);

const isOpen = async () =>
  (await browser.runtime.getContexts({ contextTypes: ["POPUP"] })).some((context) =>
    context.documentUrl?.endsWith(PAGE),
  );

/**
 * Closes the tour's popup and waits until it is gone. It keeps the keyboard while it is
 * open, so a search opened over the page could not be typed in.
 */
export async function closeTutorialPopup(): Promise<void> {
  if (!(await isOpen())) return;
  await browser.runtime.sendMessage({ type: HIDE_OMNIBAR_MESSAGE }).catch(() => undefined);
  const until = Date.now() + CLOSE_WAIT_MS;
  while (Date.now() < until && (await isOpen())) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
