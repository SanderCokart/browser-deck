import { isDeckNewTabTab } from "@/features/search/deck-new-tab";

/**
 * A Chrome tab that nothing in Chrome opened: no opener, not a New Tab page,
 * and a web address or still blank (plan story 6). That is a tab the user
 * reopened with Ctrl+Shift+T, or one from another extension. Links from other
 * apps do get an opener: see `opened-tabs.ts`.
 */
export function isExternalOpen(tab: {
  openerTabId?: number;
  url?: string;
  pendingUrl?: string;
  incognito?: boolean;
}): boolean {
  if (tab.openerTabId != null || tab.incognito) return false;
  if (isDeckNewTabTab(tab)) return false;
  const url = tab.pendingUrl || tab.url || "";
  return url === "" || url === "about:blank" || /^https?:/i.test(url);
}

/** Reopened by Chrome (Ctrl+Shift+T): it has its address and title from the start. */
export function isRestored(tab: { url?: string; title?: string }): boolean {
  return Boolean(tab.url && tab.title);
}
