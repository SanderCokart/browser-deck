import type { OverlayFolderInfo, TabInfo } from "@browser-deck/deck/shared/messaging/protocol";

/** A row of the sidebar. Tabs and folders share one order, at every level (Zen). */
export type SidebarItem = { kind: "tab"; tab: TabInfo } | SidebarFolder;
export type SidebarFolder = { kind: "folder"; folder: OverlayFolderInfo; items: SidebarItem[] };

export type SidebarTree = {
  essentials: TabInfo[];
  /** Above the divider. */
  pinned: SidebarItem[];
  /** Below it. */
  normal: SidebarItem[];
};

/** The id a drop names: a tab's Deck id, or a folder's. */
export const itemId = (item: SidebarItem): string =>
  item.kind === "folder" ? item.folder.id : (item.tab.domId ?? `chrome:${item.tab.id}`);

/** Every tab in the list, folders included, top to bottom. */
export const tabsIn = (items: readonly SidebarItem[]): TabInfo[] =>
  items.flatMap((item) => (item.kind === "tab" ? [item.tab] : tabsIn(item.items)));

export const foldersIn = (items: readonly SidebarItem[]): SidebarFolder[] =>
  items.flatMap((item) => (item.kind === "folder" ? [item, ...foldersIn(item.items)] : []));

/**
 * Builds the tree from the window's tabs and folders, both in the order Deck
 * shows them. Every folder is there, an empty one too.
 */
export function sidebarTree(tabs: TabInfo[], folders: OverlayFolderInfo[]): SidebarTree {
  const nodes = new Map<string, SidebarFolder>(
    folders.map((folder) => [folder.id, { kind: "folder", folder, items: [] }]),
  );
  const tree: SidebarTree = { essentials: [], pinned: [], normal: [] };
  for (const tab of tabs) {
    if (tab.essential) {
      tree.essentials.push(tab);
      continue;
    }
    const folder = tab.folderId ? nodes.get(tab.folderId) : undefined;
    (folder?.items ?? (tab.pinned ? tree.pinned : tree.normal)).push({ kind: "tab", tab });
  }
  // From the last: the folder a folder goes before is in place by then.
  for (const folder of [...folders].reverse()) {
    const parent = folder.parentId ? nodes.get(folder.parentId) : undefined;
    const list = parent?.items ?? (folder.pinned === false ? tree.normal : tree.pinned);
    const at = folder.beforeId
      ? list.findIndex((item) => itemId(item) === folder.beforeId)
      : list.length;
    list.splice(at === -1 ? list.length : at, 0, nodes.get(folder.id)!);
  }
  return tree;
}
