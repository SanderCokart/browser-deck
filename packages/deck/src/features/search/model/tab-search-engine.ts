import { searchEngineOf, type SearchEngineId } from "@browser-deck/core/search/web-search";
import type { TabInfo } from "../../../shared/types";

/** Tabs with the engine each was last searched with. */
export function mergeTabSearchEngines(
  tabs: TabInfo[],
  rows: readonly { tabId: number; domId?: string; engineId: SearchEngineId }[],
): TabInfo[] {
  if (rows.length === 0) return tabs;
  // A Deck tab without a live Chrome tab goes by its Deck id.
  const engines = new Map(rows.map((row) => [row.domId ?? row.tabId, row.engineId]));
  return tabs.map((tab) => {
    const searchEngine =
      (tab.id != null ? engines.get(tab.id) : undefined) ??
      (tab.domId ? engines.get(tab.domId) : undefined);
    return searchEngine ? { ...tab, searchEngine } : tab;
  });
}

/** What the search uses over `tab`: its own engine, the one whose page it shows, or the default. */
export function engineFor(tab: TabInfo | undefined, fallback: SearchEngineId): SearchEngineId {
  return tab?.searchEngine ?? (tab && searchEngineOf(tab.url)) ?? fallback;
}
