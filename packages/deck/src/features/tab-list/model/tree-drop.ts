/**
 * Where a tab or a folder lands when it is dragged: Zen's rules, for the side panel and
 * for the search in Chrome Deck.
 */
import type { ExtensionRequest } from "../../../shared/messaging/protocol";
import { dropRequests, essentialPlan } from "./drop";
import {
  itemId,
  MAX_FOLDER_DEPTH,
  type SidebarFolder,
  type SidebarItem,
  type SidebarTree,
} from "./tree";

/** A tab (with the whole pick, when it is dragged by a picked row) or a folder. */
export type Dragged =
  | { kind: "tab"; id: string; ids?: readonly string[] }
  | { kind: "folder"; id: string };

export type DropTarget =
  /** The upper or lower half of a row, or that edge of a folder. */
  | { kind: "before"; id: string }
  | { kind: "after"; id: string }
  /** The middle of a folder's header. */
  | { kind: "into"; id: string }
  /** The space's name: the top of the pins. */
  | { kind: "pinnedStart" }
  | { kind: "pinnedEnd" }
  | { kind: "normalStart" }
  | { kind: "normalEnd" }
  | { kind: "essentials"; beforeId?: string };

/** Where the insertion line shows, or what lights up. The line is as deep as where it lands. */
export type DropMark =
  | { at: "item"; id: string; edge: "before" | "after" }
  | { at: "into"; id: string }
  /** The line under the New Tab row: the top of the normal tabs. */
  | { at: "newTab" }
  /** The space's name lights up: the top of the pins. */
  | { at: "name" };

type Place = { pinned: boolean; spaceId?: string; parentId?: string; beforeId?: string };
type Spot = { list: readonly SidebarItem[]; pinned: boolean; parentId?: string };

/** Part of a folder header's height, at the top and the bottom, that means beside it (Zen). */
const FOLDER_EDGE = 0.2;

/**
 * `at`: 0 at the top of the header, 1 at the bottom. `rowsBelow`: the folder is open
 * and has rows, so right under its header is inside it.
 */
export function folderTarget(id: string, rowsBelow: boolean, at: number): DropTarget {
  if (at < FOLDER_EDGE) return { kind: "before", id };
  if (at > 1 - FOLDER_EDGE && !rowsBelow) return { kind: "after", id };
  return { kind: "into", id };
}

const spaceOf = (item: SidebarItem) =>
  item.kind === "folder" ? item.folder.spaceId : item.tab.workspaceId;

/** The folder it is really in; the list may leave out sub-folders, or all folders. */
const parentOf = (item: SidebarItem) =>
  (item.kind === "folder" ? item.folder.parentId : item.tab.folderId) || undefined;

/** The rows of the space on screen. */
const shown = (tree: SidebarTree, list: readonly SidebarItem[]) =>
  tree.spaceId === undefined ? list : list.filter((item) => spaceOf(item) === tree.spaceId);

function spotOf(tree: SidebarTree, id: string): Spot | undefined {
  const search = (spot: Spot): Spot | undefined => {
    if (spot.list.some((item) => itemId(item) === id)) return spot;
    for (const item of spot.list) {
      if (item.kind !== "folder") continue;
      const found = search({ list: item.items, pinned: spot.pinned, parentId: item.folder.id });
      if (found) return found;
    }
    return undefined;
  };
  return (
    search({ list: tree.pinned, pinned: true }) ?? search({ list: tree.normal, pinned: false })
  );
}

function folderNode(tree: SidebarTree, id: string): SidebarFolder | undefined {
  return spotOf(tree, id)?.list.find(
    (item): item is SidebarFolder => item.kind === "folder" && item.folder.id === id,
  );
}

const holds = (entry: SidebarFolder, id: string): boolean =>
  entry.folder.id === id ||
  entry.items.some((item) => (item.kind === "folder" ? holds(item, id) : false));

const height = (entry: SidebarFolder): number =>
  1 + Math.max(0, ...entry.items.map((item) => (item.kind === "folder" ? height(item) : 0)));

function depthOf(tree: SidebarTree, folderId: string | undefined): number {
  return folderId ? 1 + depthOf(tree, spotOf(tree, folderId)?.parentId) : 0;
}

function placeFor(
  tree: SidebarTree,
  target: Exclude<DropTarget, { kind: "essentials" }>,
  isDragged: (item: SidebarItem) => boolean,
): Place | undefined {
  const at = (
    pinned: boolean,
    next: SidebarItem | undefined,
    parentId?: string,
    spaceId = tree.spaceId,
  ): Place => ({
    pinned,
    ...(tree.spaceId !== undefined && spaceId ? { spaceId } : {}),
    ...(parentId ? { parentId } : {}),
    ...(next ? { beforeId: itemId(next) } : {}),
  });
  const first = (list: readonly SidebarItem[]) => list.find((item) => !isDragged(item));
  switch (target.kind) {
    case "pinnedStart":
      return at(true, first(shown(tree, tree.pinned)));
    case "pinnedEnd":
      return at(true, undefined);
    case "normalStart":
      return at(false, first(shown(tree, tree.normal)));
    case "normalEnd":
      return at(false, undefined);
    case "into": {
      const folder = folderNode(tree, target.id);
      const spot = spotOf(tree, target.id);
      if (!folder || !spot) return undefined;
      const own = folder.items.filter((item) => parentOf(item) === target.id);
      return at(spot.pinned, first(own), target.id, folder.folder.spaceId);
    }
    case "before":
    case "after": {
      const spot = spotOf(tree, target.id);
      const row = spot?.list.find((item) => itemId(item) === target.id);
      if (!spot || !row) return undefined;
      const siblings = spot.list.filter(
        (item) =>
          parentOf(item) === parentOf(row) &&
          (tree.spaceId === undefined || spaceOf(item) === spaceOf(row)),
      );
      const from = siblings.indexOf(row) + (target.kind === "after" ? 1 : 0);
      return at(spot.pinned, first(siblings.slice(from)), parentOf(row), spaceOf(row));
    }
  }
}

/** What the drop asks of Deck; nothing for one that is not allowed or changes nothing. */
export function treeDropRequests(
  tree: SidebarTree,
  dragged: Dragged,
  target: DropTarget,
): ExtensionRequest[] {
  if (target.kind === "essentials") {
    if (dragged.kind === "folder") return [];
    const ids = dragged.ids?.length ? dragged.ids : [dragged.id];
    const plan = essentialPlan(tree.essentials, ids, target.beforeId);
    return plan ? dropRequests(plan) : [];
  }
  if (dragged.kind === "folder") {
    const place = placeFor(tree, target, (item) => itemId(item) === dragged.id);
    // From another space the folder is not in this tree: Deck checks the rest.
    const folder = folderNode(tree, dragged.id);
    if (!place || ("id" in target && target.id === dragged.id)) return [];
    if (folder && place.parentId) {
      if (holds(folder, place.parentId)) return [];
      if (depthOf(tree, place.parentId) + height(folder) > MAX_FOLDER_DEPTH) return [];
    }
    return [{ type: "placeDeckItems", item: { folderId: dragged.id }, ...place }];
  }
  const ids = dragged.ids?.length ? [...dragged.ids] : [dragged.id];
  if ("id" in target && ids.includes(target.id)) return [];
  const place = placeFor(tree, target, (item) => ids.includes(itemId(item)));
  return place ? [{ type: "placeDeckItems", item: { ids }, ...place }] : [];
}

export function treeDropMark(
  tree: SidebarTree,
  dragged: Dragged,
  target: DropTarget,
): DropMark | undefined {
  if (target.kind === "essentials" || treeDropRequests(tree, dragged, target).length === 0) {
    return undefined;
  }
  const edge = (item: SidebarItem | undefined, side: "before" | "after", none: DropMark) =>
    item ? ({ at: "item", id: itemId(item), edge: side } as const) : none;
  switch (target.kind) {
    case "before":
    case "after":
      return { at: "item", id: target.id, edge: target.kind };
    case "into":
      return { at: "into", id: target.id };
    case "pinnedStart":
      return { at: "name" };
    case "pinnedEnd":
      return edge(shown(tree, tree.pinned).at(-1), "after", { at: "name" });
    case "normalStart":
      return edge(shown(tree, tree.normal)[0], "before", { at: "newTab" });
    case "normalEnd":
      return edge(shown(tree, tree.normal).at(-1), "after", { at: "newTab" });
  }
}
