/**
 * Which new tabs are a link's, for "Reuse tab". Chrome has no such flag on a
 * tab, and gives one opened by another app an opener too, but it does say why
 * a page loaded (`webNavigation`):
 *
 * - `start_page`: another app handed over the link (Slack, mail, a terminal).
 * - `link`, in a tab `onCreatedNavigationTarget` named: a page opened it.
 *
 * A second copy the user asks for (Ctrl, Shift or middle click, the page menu)
 * starts in the background or with its address already set. A page's own link
 * opens in front and gets its address after that, so the two can be told apart.
 */
export interface OpenedLink {
  /** The tab with the page that opened it; none for another app. */
  sourceChromeTabId?: number;
}

interface NewTab {
  /** Opened in front, without an address yet. */
  plain: boolean;
  source?: number;
}

export function createOpenedTabs() {
  const tabs = new Map<number, NewTab>();
  return {
    created(tab: { id?: number; active: boolean; url?: string; pendingUrl?: string }): void {
      if (tab.id != null) {
        tabs.set(tab.id, { plain: tab.active && !tab.url && !tab.pendingUrl });
      }
    },
    navigationTarget({ tabId, sourceTabId }: { tabId: number; sourceTabId: number }): void {
      const tab = tabs.get(tabId);
      if (tab) tab.source = sourceTabId;
    },
    /** The tab's first page. Undefined when it is not a link to reuse a tab for. */
    committed(details: { tabId: number; transitionType: string }): OpenedLink | undefined {
      const tab = tabs.get(details.tabId);
      tabs.delete(details.tabId);
      if (!tab) return undefined;
      if (details.transitionType === "start_page") return {};
      // Not `form_submit`: closing the tab would lose what the form sent.
      return details.transitionType === "link" && tab.plain && tab.source !== undefined
        ? { sourceChromeTabId: tab.source }
        : undefined;
    },
    removed(tabId: number): void {
      tabs.delete(tabId);
    },
  };
}
