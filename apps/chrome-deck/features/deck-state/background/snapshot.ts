/**
 * Deck state as the rows the shared search UI draws (plan phase 3).
 *
 * The side panel lists the window's space (essentials + that space). Alt+F's
 * snapshot lists every space, the same as Zen: typing searches across spaces,
 * and with nothing typed `browseActiveSpace` keeps the empty overlay on the
 * current space. Every window sees the same Deck rows; only the Chrome id
 * (`id`) and `active` are per window.
 *
 * `domId` is the Deck tab id, as Zen's unloaded tabs carry their DOM id, so
 * the UI's open, reorder, pin and folder actions send Deck ids. `id` is the
 * Chrome tab id only when the tab is live in this window; a tab that is
 * unloaded or live elsewhere has `id: null`, and opening it goes by Deck id.
 */
import type {
  OverlayFolderInfo,
  SpaceInfo,
  TabInfo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { windowSpaceId } from "../model/reducer";
import type { DeckModel, DeckTab } from "../model/schema";

const SECTION_ORDER: Record<DeckTab["kind"], number> = { essential: 0, pinned: 1, normal: 2 };

function tabsInSectionOrder(tabs: readonly DeckTab[]): DeckTab[] {
  return tabs
    .map((tab, index) => ({ tab, index }))
    .sort((a, b) => SECTION_ORDER[a.tab.kind] - SECTION_ORDER[b.tab.kind] || a.index - b.index)
    .map(({ tab }) => tab);
}

/** The Deck tabs a window lists: essentials, then its space's pins and normal tabs. */
export function deckTabsForWindow(model: DeckModel, windowId: number): DeckTab[] {
  const spaceId = windowSpaceId(model.session, windowId) ?? model.state.lastSpaceId;
  return tabsInSectionOrder(
    model.state.tabs.filter((tab) => tab.kind === "essential" || tab.spaceId === spaceId),
  );
}

/** Every Deck tab, for Alt+F: search ranks across spaces; the empty list filters. */
export function deckTabsForSearch(model: DeckModel): DeckTab[] {
  return tabsInSectionOrder(model.state.tabs);
}

/** The Deck spaces as the search's Spaces grid wants them. */
export function deckSpaceInfos(model: DeckModel, windowId: number): SpaceInfo[] {
  const shown = model.session.windows[String(windowId)]?.spaceId ?? model.state.lastSpaceId;
  return model.state.spaces.map((space) => ({
    id: space.id,
    name: space.name,
    ...(space.icon ? { icon: space.icon } : {}),
    ...(space.look ? { look: space.look } : {}),
    isActive: space.id === shown,
  }));
}

/**
 * Chrome's own icon cache for a page (the `favicon` permission), so a tab
 * with no live tab still shows its site's icon. Empty outside an extension.
 */
export function chromeFaviconUrl(pageUrl: string, size = 32): string {
  if (!/^https?:/i.test(pageUrl)) return "";
  try {
    // WXT types only list its own pages; `_favicon` is Chrome's.
    const url = new URL(`chrome-extension://${browser.runtime.id}/_favicon/`);
    url.searchParams.set("pageUrl", pageUrl);
    url.searchParams.set("size", String(size));
    return url.toString();
  } catch {
    return "";
  }
}

function toTabInfo(
  model: DeckModel,
  windowId: number,
  tab: DeckTab,
  folders: ReadonlyMap<string, DeckModel["state"]["folders"][number]>,
  spaces: ReadonlyMap<string, DeckModel["state"]["spaces"][number]>,
): TabInfo {
  const view = model.session.windows[String(windowId)];
  const onScreen = view?.activeChromeTabId;
  const placeholderOnScreen =
    onScreen != null ? model.session.placeholders[String(onScreen)]?.deckTabId : undefined;
  const link = model.session.links[tab.id];
  const here = link != null && link.windowId === windowId ? link.chromeTabId : null;
  const folder = tab.folderId ? folders.get(tab.folderId) : undefined;
  const space = tab.spaceId ? spaces.get(tab.spaceId) : undefined;
  return {
    id: here,
    domId: tab.id,
    title: tab.title || tab.url || "Untitled",
    url: tab.url,
    favIconUrl: tab.favicon || chromeFaviconUrl(tab.url),
    windowId,
    ...(space ? { workspaceId: space.id, workspaceName: space.name } : {}),
    ...(folder ? { folderId: folder.id, folderName: folder.name } : {}),
    ...(tab.name ? { customLabel: tab.name } : {}),
    ...(tab.pinnedUrl ? { pinnedUrl: tab.pinnedUrl } : {}),
    deckOwned: true,
    ...(tab.kind === "essential" ? { essential: true } : {}),
    ...(tab.kind === "pinned" ? { pinned: true } : {}),
    ...(tab.lastUsed > 0 ? { lastOpenedAt: tab.lastUsed } : {}),
    active: (here != null && here === onScreen) || placeholderOnScreen === tab.id,
    // Live in another window still counts: the tab is loaded, just not here.
    loaded: link != null,
  };
}

function tabInfosFor(model: DeckModel, windowId: number, tabs: readonly DeckTab[]): TabInfo[] {
  const folders = new Map(model.state.folders.map((folder) => [folder.id, folder]));
  const spaces = new Map(model.state.spaces.map((space) => [space.id, space]));
  return tabs.map((tab) => toTabInfo(model, windowId, tab, folders, spaces));
}

/** Side panel: this window's space only. */
export function deckTabInfos(model: DeckModel, windowId: number): TabInfo[] {
  return tabInfosFor(model, windowId, deckTabsForWindow(model, windowId));
}

/** Alt+F: every space's tabs, with `workspaceId` so the empty list can match Zen. */
export function deckSearchTabInfos(model: DeckModel, windowId: number): TabInfo[] {
  return tabInfosFor(model, windowId, deckTabsForSearch(model));
}

/** Folders of the window's space, for the "Move to folder" menu. */
export function deckFolderInfos(model: DeckModel, windowId: number): OverlayFolderInfo[] {
  const spaceId = windowSpaceId(model.session, windowId) ?? model.state.lastSpaceId;
  const space = model.state.spaces.find((candidate) => candidate.id === spaceId);
  if (!space) return [];
  return model.state.folders
    .filter((folder) => folder.spaceId === space.id)
    .map((folder) => ({
      id: folder.id,
      name: folder.name,
      spaceId: space.id,
      spaceName: space.name,
      collapsed: folder.collapsed,
      pinned: folder.pinned !== false,
    }));
}
