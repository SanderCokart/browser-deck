import { debugError } from "@browser-deck/core/debug";
import { searchEngineOf, type SearchEngineId } from "@browser-deck/core/search/web-search";
import { readDisplaySettings } from "../../settings/model/display-settings";

/**
 * A tab that shows an engine's results was searched with it, so it keeps that engine after
 * the user goes on to a result. The default one is not kept: it may change.
 */
export function registerTabSearchEngines(
  remember: (tabId: number, engineId: SearchEngineId | undefined) => Promise<void>,
): void {
  browser.tabs.onUpdated.addListener((tabId, { url }) => {
    const engine = url ? searchEngineOf(url) : undefined;
    if (!engine) return;
    void readDisplaySettings()
      .then(({ searchEngine }) => remember(tabId, engine === searchEngine ? undefined : engine))
      .catch((error) => debugError("Could not remember the search engine of a tab:", error));
  });
}
