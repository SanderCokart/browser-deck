import type { TabInfo } from "@browser-deck/deck/shared/messaging/protocol";

/** The page's own title. */
export function pageTitle(tab: TabInfo): string {
  return tab.title || tab.url || "Untitled";
}

/** The title a row shows: the user's own name first. */
export function rowTitle(tab: TabInfo): string {
  return tab.customLabel?.trim() || pageTitle(tab);
}

/**
 * A named pin shows its name while it is at its pinned page (or unloaded).
 * Browsed elsewhere, it shows the live title, and the name on hover (Zen).
 */
export function rowLabels(tab: TabInfo): { main: string; hover?: string } {
  const name = tab.customLabel?.trim();
  if (!name) return { main: pageTitle(tab) };
  const atPin = !tab.pinnedUrl || tab.url === tab.pinnedUrl || tab.loaded === false;
  return atPin ? { main: name } : { main: pageTitle(tab), hover: name };
}
