/**
 * The search engine a tab was last searched with, when that is not the default one. Kept
 * with the Deck tab, so it is back whenever the user is on that tab again.
 */
import * as v from "valibot";
import { SEARCH_ENGINE_IDS } from "@browser-deck/core/search/web-search";
import { registerTabSearchEngines } from "@browser-deck/deck/features/search/background/tab-search-engine";
import { deckRead } from "@/features/deck-state/background/register";
import { findTabByChromeId } from "@/features/deck-state/model/reducer";
import { searchSnapshot } from "./snapshot";
import { keyedRow, tabValueHub } from "./tab-values";

export const tabSearchEngines = tabValueHub.of("searchEngines", v.picklist(SEARCH_ENGINE_IDS));

searchSnapshot.provide({
  getSearchEngines: async (tabIds, deckTabIds) =>
    (await tabSearchEngines.get(tabIds, deckTabIds)).map((row) =>
      keyedRow(row, (engineId) => ({ engineId })),
    ),
});

export function registerDeckTabSearchEngines(onChange: () => void): void {
  registerTabSearchEngines(async (tabId, engineId) => {
    // After Deck made the page a tab of its own. Popups and incognito never are.
    const tab = findTabByChromeId(await deckRead(), tabId);
    if (!tab || (await tabSearchEngines.find(tab.id)) === engineId) return;
    await tabSearchEngines.set(tab.id, engineId);
    onChange();
  });
}
