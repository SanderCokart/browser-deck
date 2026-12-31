/**
 * The order of tabs and folders among each other, as Zen has it: a folder can
 * sit between two tabs, at the top of a space and inside another folder.
 *
 * `state.tabs` stays the order of the tabs. `state.order` adds where the folders
 * go between them, for each list that has folders. It follows the tabs: after
 * every change `settleOrder` drops what left, adds what came, and keeps each
 * folder behind the tab it was behind.
 */
import type { DeckFolder, DeckState, DeckTab } from "./schema";

/** Zen's limit (`zen.folders.max-subfolders`): folders inside folders, five deep. */
export const MAX_FOLDER_DEPTH = 5;

export type Section = "pinned" | "normal";

export const sectionOf = (folder: DeckFolder): Section =>
  folder.pinned === false ? "normal" : "pinned";

/** The list an item is in: a folder, or one side of a space's divider. */
export const listKey = (spaceId: string, section: Section, folderId?: string): string =>
  folderId ?? `${spaceId}:${section}`;

const listOfFolder = (folder: DeckFolder) =>
  listKey(folder.spaceId, sectionOf(folder), folder.parentId);

const listOfTab = (tab: DeckTab): string | undefined =>
  tab.kind === "essential" || !tab.spaceId
    ? undefined
    : listKey(tab.spaceId, tab.kind, tab.folderId);

function groupIds<T extends { id: string }>(
  items: readonly T[],
  keyOf: (item: T) => string | undefined,
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(item.id);
    else groups.set(key, [item.id]);
  }
  return groups;
}

/** Folders not placed yet go below the loose pins and above the loose normal tabs. */
function settleList(
  key: string,
  tabs: readonly string[],
  folders: readonly string[],
  before: readonly string[] | undefined,
): string[] {
  const isTab = new Set(tabs);
  const isFolder = new Set(folders);
  const kept = (before ?? []).filter((id) => isTab.has(id) || isFolder.has(id));
  const placed = new Set(kept);
  const behind = new Map<string | undefined, string[]>();
  let last: string | undefined;
  for (const id of kept) {
    if (isTab.has(id)) last = id;
    else behind.set(last, [...(behind.get(last) ?? []), id]);
  }
  const list = [
    ...(behind.get(undefined) ?? []),
    ...tabs.flatMap((id) => [id, ...(behind.get(id) ?? [])]),
  ];
  const fresh = folders.filter((id) => !placed.has(id));
  return key.endsWith(":normal") ? [...fresh, ...list] : [...list, ...fresh];
}

export function settleOrder(state: DeckState): void {
  const folders = groupIds(state.folders, listOfFolder);
  if (folders.size === 0) {
    delete state.order;
    return;
  }
  const tabs = groupIds(state.tabs, listOfTab);
  state.order = Object.fromEntries(
    [...folders].map(([key, ids]) => [
      key,
      settleList(key, tabs.get(key) ?? [], ids, state.order?.[key]),
    ]),
  );
}

export type DeckItem =
  | { kind: "tab"; tab: DeckTab }
  | { kind: "folder"; folder: DeckFolder; items: DeckItem[] };

/** One side of a space's divider, as it is shown. */
export function sectionItems(state: DeckState, spaceId: string, section: Section): DeckItem[] {
  const tabs = new Map(state.tabs.map((tab) => [tab.id, tab]));
  const folders = new Map(state.folders.map((folder) => [folder.id, folder]));
  const tabLists = groupIds(state.tabs, listOfTab);
  const folderLists = groupIds(state.folders, listOfFolder);
  const itemsIn = (key: string): DeckItem[] =>
    settleList(
      key,
      tabLists.get(key) ?? [],
      folderLists.get(key) ?? [],
      state.order?.[key],
    ).flatMap((id): DeckItem[] => {
      const tab = tabs.get(id);
      if (tab) return [{ kind: "tab", tab }];
      const folder = folders.get(id);
      return folder ? [{ kind: "folder", folder, items: itemsIn(id) }] : [];
    });
  return itemsIn(listKey(spaceId, section));
}

export const deckItemId = (item: DeckItem): string =>
  item.kind === "tab" ? item.tab.id : item.folder.id;

/** What is right in one list: a side of a space's divider, or a folder. */
export function listItems(
  state: DeckState,
  spaceId: string,
  section: Section,
  folderId?: string,
): DeckItem[] {
  const inFolder = (items: readonly DeckItem[]): DeckItem[] | undefined => {
    for (const item of items) {
      if (item.kind !== "folder") continue;
      const found = item.folder.id === folderId ? item.items : inFolder(item.items);
      if (found) return found;
    }
    return undefined;
  };
  const items = sectionItems(state, spaceId, section);
  return folderId ? (inFolder(items) ?? []) : items;
}

export const tabsOf = (items: readonly DeckItem[]): DeckTab[] =>
  items.flatMap((item) => (item.kind === "tab" ? [item.tab] : tabsOf(item.items)));

/** The folder and every folder inside it, at any depth. */
export function folderBranch(folders: readonly DeckFolder[], id: string): DeckFolder[] {
  const own = folders.filter((folder) => folder.id === id);
  const inside = folders.filter((folder) => folder.parentId === id);
  return [...own, ...inside.flatMap((folder) => folderBranch(folders, folder.id))];
}

/** From the outermost folder down to this one. */
export function folderPath(folders: readonly DeckFolder[], id: string | undefined): DeckFolder[] {
  const path: DeckFolder[] = [];
  for (let next = id; next && path.length <= folders.length; ) {
    const folder = folders.find((row) => row.id === next);
    if (!folder) break;
    path.unshift(folder);
    next = folder.parentId;
  }
  return path;
}

/** Whether the folder may go into `parentId`: not into itself, and not too deep. */
export function fitsInFolder(
  folders: readonly DeckFolder[],
  id: string,
  parentId: string | undefined,
): boolean {
  if (!parentId) return true;
  const path = folderPath(folders, parentId);
  if (path.length === 0 || path.some((folder) => folder.id === id)) return false;
  const depthBelow = (folderId: string): number =>
    1 +
    Math.max(
      0,
      ...folders
        .filter((folder) => folder.parentId === folderId)
        .map((folder) => depthBelow(folder.id)),
    );
  return path.length + depthBelow(id) <= MAX_FOLDER_DEPTH;
}

/**
 * Stored folders made consistent: a parent that is gone, in another place, or that
 * leads back to the folder is let go.
 */
export function repairParents(folders: DeckFolder[]): DeckFolder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const leadsBack = (folder: DeckFolder): boolean => {
    const seen = new Set([folder.id]);
    for (let parent = folder.parentId; parent; parent = byId.get(parent)?.parentId) {
      if (seen.has(parent)) return true;
      seen.add(parent);
    }
    return false;
  };
  return folders.map((folder) => {
    if (!folder.parentId) return folder;
    const parent = byId.get(folder.parentId);
    if (
      parent &&
      parent.spaceId === folder.spaceId &&
      sectionOf(parent) === sectionOf(folder) &&
      !leadsBack(folder)
    )
      return folder;
    const { parentId: _gone, ...loose } = folder;
    return loose;
  });
}
