/**
 * The search as a popup under the toolbar button, for pages where Chrome runs
 * no overlay (`chrome://`, the Web Store). A click on the button opens Settings,
 * as in Zen Deck, and Chrome only reports clicks on a button without a popup. So
 * the button has one just long enough to open it.
 */
export async function openSearchPopup(
  tabId: number | undefined,
  popup = "popup.html",
): Promise<void> {
  const target = tabId === undefined ? {} : { tabId };
  await browser.action.setPopup({ ...target, popup });
  try {
    await browser.action.openPopup();
  } finally {
    await browser.action.setPopup({ ...target, popup: "" });
  }
}
