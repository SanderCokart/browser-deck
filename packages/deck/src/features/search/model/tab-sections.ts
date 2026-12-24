import { groupSearchItems, type SearchItemGroup } from "./ranking";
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
 * The same order for the flat list, which the arrow keys walk. It is read off
 * the drawn sections, so a folder's own tabs come before its sub-folders'.
 */
export function inSectionOrder(
  items: readonly SearchItem[],
  groupFolders: boolean,
  groupSubfolders = true,
): SearchItem[] {
  const sections = tabSections(groupSearchItems([...items], { groupFolders, groupSubfolders }));
  const itemOf = new Map<unknown, SearchItem>(items.map((item) => [item.data, item]));
  return [
    ...sections.essentials,
    ...sections.pinned,
    ...sections.pinnedFolders.flatMap((folder) => folder.tabs),
    ...sections.normalFolders.flatMap((folder) => folder.tabs),
    ...sections.normal,
    ...sections.spaces,
  ].map((data) => itemOf.get(data)!);
}
