import type { SearchItemGroup } from "./ranking";
import {
  isEssentialTab,
  type SearchItem,
  type SpaceInfo,
  type TabInfo,
} from "../../../shared/types";

type TabItem = Extract<SearchItem, { kind: "tab" }>;
export type TabFolder = { folder: { id: string }; tabs: TabInfo[]; group: SearchItemGroup };

/** The tab list in the side panel's order. */
export type TabSections = {
  essentials: TabInfo[];
  pinned: TabInfo[];
  pinnedFolders: TabFolder[];
  normalFolders: TabFolder[];
  normal: TabInfo[];
  spaces: SpaceInfo[];
};

const isTabItem = (item: SearchItem): item is TabItem => item.kind === "tab";

function tabsIn(group: SearchItemGroup): TabInfo[] {
  return [
    ...group.items.filter(isTabItem).map((item) => item.data),
    ...group.children.flatMap(tabsIn),
  ];
}

export function tabSections(groups: readonly SearchItemGroup[]): TabSections {
  const loose = groups.filter((group) => group.folderId === undefined);
  const items = loose.flatMap((group) => group.items);
  const tabs = items.filter(isTabItem).map((item) => item.data);
  const rest = tabs.filter((tab) => !isEssentialTab(tab));
  const folders = groups.flatMap((group) =>
    group.folderId === undefined
      ? []
      : [{ folder: { id: group.folderId }, tabs: tabsIn(group), group }],
  );
  // A folder's tabs take its section, so any of them tells which one it is in.
  const isPinnedFolder = (entry: TabFolder) => entry.tabs.some((tab) => tab.pinned === true);
  return {
    essentials: tabs.filter(isEssentialTab),
    pinned: rest.filter((tab) => tab.pinned === true),
    pinnedFolders: folders.filter(isPinnedFolder),
    normalFolders: folders.filter((entry) => !isPinnedFolder(entry)),
    normal: rest.filter((tab) => tab.pinned !== true),
    spaces: items.flatMap((item) => (item.kind === "space" ? [item.data] : [])),
  };
}

/**
 * The same order for the flat list, which the arrow keys walk: essentials,
 * loose pins, pinned folders, normal folders, loose tabs, spaces.
 */
export function inSectionOrder(items: readonly SearchItem[], groupFolders: boolean): SearchItem[] {
  const folderOrder = new Map<string, number>();
  const rank = (item: SearchItem): number => {
    if (item.kind === "space") return 5;
    const { folderId, pinned } = item.data;
    if (isEssentialTab(item.data)) return 0;
    const inFolder = groupFolders && folderId !== undefined;
    if (inFolder && !folderOrder.has(folderId)) folderOrder.set(folderId, folderOrder.size + 1);
    if (pinned === true) return inFolder ? 2 : 1;
    return inFolder ? 3 : 4;
  };
  return items
    .map((item, index) => {
      const section = rank(item);
      const folder =
        (section === 2 || section === 3) && item.kind === "tab"
          ? folderOrder.get(item.data.folderId!)!
          : 0;
      return { item, index, section, folder };
    })
    .sort((a, b) => a.section - b.section || a.folder - b.folder || a.index - b.index)
    .map(({ item }) => item);
}
