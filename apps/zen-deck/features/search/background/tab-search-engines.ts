import * as v from "valibot";
import { SEARCH_ENGINE_IDS, type SearchEngineId } from "@browser-deck/core/search/web-search";
import { createTabSessionValues } from "@/shared/tab-session-values";

/** The search engine a tab was last searched with, when that is not the default one. */
export function createTabSearchEngineService() {
  const values = createTabSessionValues<SearchEngineId>(
    "tabSearchEngine",
    v.picklist(SEARCH_ENGINE_IDS),
  );
  return {
    setEngine: values.set,
    getEngines: async (tabIds: number[]) =>
      (await values.get(tabIds)).map(({ tabId, value }) => ({ tabId, engineId: value })),
    hydrate: values.hydrate,
    forget: values.forget,
  };
}
