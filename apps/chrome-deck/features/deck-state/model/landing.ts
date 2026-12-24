/**
 * Where Ctrl+W lands, adapted from Zen (plan story 4). "Most recent" is the
 * highest `lastUsed` within the space; ties keep list order.
 *
 * Only tabs open in Chrome are landing spots. Zen also lands on unloaded
 * tabs, but in Chrome an unloaded normal tab is usually one the browser
 * closed (a restart keeps the rows): landing there reopened them one by one,
 * so Ctrl+W seemed to walk back through closed tabs.
 *
 * 1. Closing a normal tab: the most recent other loaded normal tab. Pins are
 *    never the landing spot, even loaded ones.
 * 2. Unloading a pin or essential: the most recent loaded tab, normal tab,
 *    pin or essential.
 *
 * `undefined` means Deck's New Tab page.
 */
import type { DeckTab } from "./schema";

export type LandingInput = {
  /** The tab Ctrl+W is acting on. */
  leaving: DeckTab;
  /** Every tab the window's space shows: its pins, folders, normal tabs, and the essentials. */
  spaceTabs: readonly DeckTab[];
  isLoaded: (deckTabId: string) => boolean;
  /** Tabs that may not be landed on (the rest of a batch unload). */
  excludeIds?: ReadonlySet<string>;
};

export function ctrlWLanding({
  leaving,
  spaceTabs,
  isLoaded,
  excludeIds,
}: LandingInput): DeckTab | undefined {
  const candidates = spaceTabs.filter((tab) => {
    if (tab.id === leaving.id || excludeIds?.has(tab.id) || !isLoaded(tab.id)) return false;
    return tab.kind === "normal" || leaving.kind !== "normal";
  });
  let best: DeckTab | undefined;
  for (const tab of candidates) {
    if (!best || tab.lastUsed > best.lastUsed) best = tab;
  }
  return best;
}
