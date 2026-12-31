import type { OverlayFolderInfo } from "../../../shared/messaging/protocol";
import {
  spacesTree,
  tabsIn,
  type SidebarFolder,
  type SidebarTree,
} from "../../tab-list/model/tree";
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

function tabsInGroup(group: SearchItemGroup): TabInfo[] {
  return [
    ...group.items.filter(isTabItem).map((item) => item.data),
    ...group.children.flatMap(tabsInGroup),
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
      : [{ folder: { id: group.folderId }, tabs: tabsInGroup(group), group }],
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

/** Folders as the settings show them: all, only the outer ones, or none. */
export type FolderGrouping = { groupFolders: boolean; groupSubfolders: boolean };

/**
 * The list as a tree, tabs and folders in one order. `folders` is every folder with
 * its place (Chrome Deck). Without it (Zen) folders come below the loose pins and
 * above the loose tabs, and a folder's own tabs before its sub-folders.
 */
export function searchTree(
  items: readonly SearchItem[],
  { groupFolders, groupSubfolders }: FolderGrouping,
  folders?: readonly OverlayFolderInfo[],
  spaces: readonly SpaceInfo[] = [],
): SidebarTree {
  if (folders) {
    return spacesTree(
      items.filter(isTabItem).map((item) => item.data),
      groupFolders ? folders.filter((folder) => groupSubfolders || !folder.parentId) : [],
      spaces.map((space) => space.id),
      spaces.find((space) => space.isActive)?.id,
    );
  }
  const sections = tabSections(groupSearchItems([...items], { groupFolders, groupSubfolders }));
  const rows = (tabs: readonly TabInfo[]) => tabs.map((tab) => ({ kind: "tab", tab }) as const);
  const node = (group: SearchItemGroup, pinned: boolean): SidebarFolder => ({
    kind: "folder",
    folder: {
      id: group.folderId!,
      name: group.folderName ?? "",
      spaceId: "",
      spaceName: "",
      collapsed: false,
      pinned,
    },
    items: [
      ...rows(group.items.filter(isTabItem).map((item) => item.data)),
      ...group.children.map((child) => node(child, pinned)),
    ],
  });
  return {
    essentials: sections.essentials,
    pinned: [
      ...rows(sections.pinned),
      ...sections.pinnedFolders.map(({ group }) => node(group, true)),
    ],
    normal: [
      ...sections.normalFolders.map(({ group }) => node(group, false)),
      ...rows(sections.normal),
    ],
  };
}

/** The items in the order the tree is drawn, which the arrow keys walk; then the spaces. */
export function inTreeOrder(items: readonly SearchItem[], tree: SidebarTree): SearchItem[] {
  const itemOf = new Map<unknown, SearchItem>(items.map((item) => [item.data, item]));
  return [
    ...[...tree.essentials, ...tabsIn(tree.pinned), ...tabsIn(tree.normal)].map(
      (tab) => itemOf.get(tab)!,
    ),
    ...items.filter((item) => item.kind === "space"),
  ];
}
