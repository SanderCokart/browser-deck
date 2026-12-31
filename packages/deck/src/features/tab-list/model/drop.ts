/**
 * Where a tab lands when it is dragged in the search's tab list. The side panel,
 * where folders are dragged too, has its own rules (`tree-drop.ts` in Chrome Deck)
 * and shares those of the essentials.
 */
import type { ExtensionRequest } from "../../../shared/messaging/protocol";
import { MAX_DECK_ESSENTIALS } from "../../../shared/types";

type DeckRow = { domId?: string; folderId?: string | undefined };
type DeckFolder = { folder: { id: string }; tabs: readonly DeckRow[] };

/** A list's parts, top to bottom. */
export type DropSections = {
  essentials: readonly DeckRow[];
  /** Pins outside any folder. */
  pinned: readonly DeckRow[];
  pinnedFolders: readonly DeckFolder[];
  /** Folders below the divider; their tabs are normal tabs. */
  normalFolders: readonly DeckFolder[];
  /** Normal tabs outside any folder. */
  normal: readonly DeckRow[];
};

const allFolders = (sections: DropSections) => [
  ...sections.pinnedFolders,
  ...sections.normalFolders,
];

/** Zen's essentials grid holds at most 4 columns by 3 rows. */
export const MAX_ESSENTIALS = MAX_DECK_ESSENTIALS;

/** Columns for the essentials grid: one per tile, up to 4 (Zen). */
export function essentialColumns(tiles: number): number {
  return Math.min(Math.max(tiles, 1), 4);
}

/** Where a dragged row is let go. */
export type DropTarget =
  /** On a row: the dragged tab goes just above it, in that row's section. */
  | { kind: "before"; id: string }
  /** On a row's lower half: just below it, in that row's section. */
  | { kind: "after"; id: string }
  /** On a folder's header: into the folder. */
  | { kind: "folder"; folderId: string }
  /** On the space's name: first pin (Zen). */
  | { kind: "pinnedStart" }
  /** Empty space in the pinned section: last loose pin. */
  | { kind: "pinnedEnd" }
  /** On the divider: first normal tab. */
  | { kind: "normalStart" }
  /** Below the normal tabs: last normal tab. */
  | { kind: "normalEnd" }
  /** The essentials row: before that essential, or last (Zen's essentials). */
  | { kind: "essentials"; beforeId?: string };

export type DropPlan =
  | { kind: "folder"; folderId: string; ids: string[] }
  /** `placeDeckItems`: at a place among a folder's tabs, before `beforeId` or last. */
  | { kind: "inFolder"; folderId: string; ids: string[]; pinned: boolean; beforeId?: string }
  /** `arrangeDeckTabs`: loose pins above the divider, normal tabs below. */
  | { kind: "arrange"; pinned: string[]; normal: string[] }
  | EssentialPlan;

/** `placeDeckEssential` (one tab) or `setDeckTabsEssential` (a picked block). */
export type EssentialPlan = { kind: "essential"; ids: string[]; beforeId?: string };

/**
 * The dragged tab, by Deck id. A picked block dragged by one of its rows carries
 * `ids`: every picked tab, in list order.
 */
export type Dragged = { kind: "tab"; id: string; ids?: readonly string[] };

const ids = (tabs: readonly DeckRow[]) => tabs.flatMap((tab) => (tab.domId ? [tab.domId] : []));

/** The tabs as essentials, while there is room for them. */
export function essentialPlan(
  essentials: readonly DeckRow[],
  dragged: readonly string[],
  beforeId?: string,
): EssentialPlan | null {
  if (beforeId && dragged.includes(beforeId)) return null;
  const present = ids(essentials);
  const fresh = dragged.filter((id) => !present.includes(id)).length;
  if (present.length + fresh > MAX_ESSENTIALS) return null;
  return { kind: "essential", ids: [...dragged], ...(beforeId ? { beforeId } : {}) };
}

/** What dropping `dragged` on `target` asks of Deck, or null for nothing. */
export function dropPlan(
  sections: DropSections,
  dragged: Dragged,
  target: DropTarget,
): DropPlan | null {
  const draggedIds = dragged.ids?.length ? [...dragged.ids] : [dragged.id];
  const isDragged = (id: string) => draggedIds.includes(id);
  if (target.kind === "essentials") {
    return essentialPlan(sections.essentials, draggedIds, target.beforeId);
  }
  if (target.kind === "folder")
    return { kind: "folder", folderId: target.folderId, ids: draggedIds };
  if ((target.kind === "before" || target.kind === "after") && isDragged(target.id)) return null;

  const pinned = ids(sections.pinned).filter((id) => !isDragged(id));
  const normal = ids(sections.normal).filter((id) => !isDragged(id));
  switch (target.kind) {
    case "pinnedStart":
      pinned.unshift(...draggedIds);
      break;
    case "pinnedEnd":
      pinned.push(...draggedIds);
      break;
    case "normalStart":
      normal.unshift(...draggedIds);
      break;
    case "normalEnd":
      normal.push(...draggedIds);
      break;
    case "before":
    case "after": {
      const folder = allFolders(sections).find((entry) => ids(entry.tabs).includes(target.id));
      if (folder) {
        // A folder can show its sub-folders' tabs: the row's own folder takes the drop.
        const folderOf = (row: DeckRow) => row.folderId ?? folder.folder.id;
        const row = folder.tabs.find((tab) => tab.domId === target.id)!;
        const siblings = ids(folder.tabs.filter((tab) => folderOf(tab) === folderOf(row)));
        const from = siblings.indexOf(target.id) + (target.kind === "after" ? 1 : 0);
        const beforeId = siblings.slice(from).find((id) => !isDragged(id));
        return {
          kind: "inFolder",
          folderId: folderOf(row),
          ids: draggedIds,
          pinned: sections.pinnedFolders.includes(folder),
          ...(beforeId ? { beforeId } : {}),
        };
      }
      const list = pinned.includes(target.id) ? pinned : normal.includes(target.id) ? normal : null;
      if (!list) return null;
      list.splice(list.indexOf(target.id) + (target.kind === "after" ? 1 : 0), 0, ...draggedIds);
      break;
    }
  }
  return { kind: "arrange", pinned, normal };
}

/** Where the insertion line shows, or what lights up, for a drop. */
export type DropMark =
  /** The line at an edge of a tab row. */
  | { at: "row"; id: string; edge: "before" | "after" }
  /** The line at an edge of a whole folder. */
  | { at: "folder"; id: string; edge: "before" | "after" }
  /** The line under the New Tab row: the top of the normal section. */
  | { at: "newTab" }
  /** The space's name lights up: the top of the pinned section. */
  | { at: "name" }
  /** The folder's header lights up: into the folder. */
  | { at: "into"; id: string };

/**
 * As in Zen, the line is always between two rows, where the dragged thing will
 * land; the divider itself is never the target. Undefined for a drop that does
 * nothing, and for essentials, which have their own slot.
 */
export function dropMark(
  sections: DropSections,
  dragged: Dragged,
  target: DropTarget,
): DropMark | undefined {
  const plan = dropPlan(sections, dragged, target);
  if (!plan || target.kind === "essentials") return undefined;
  const under = (rows: string[], folders: readonly DeckFolder[], fallback: DropMark): DropMark => {
    const folder = folders.at(-1);
    if (folder) return { at: "folder", id: folder.folder.id, edge: "after" };
    const row = rows.at(-1);
    return row ? { at: "row", id: row, edge: "after" } : fallback;
  };
  switch (target.kind) {
    case "before":
    case "after":
      return { at: "row", id: target.id, edge: target.kind };
    case "folder":
      return { at: "into", id: target.folderId };
    case "pinnedStart":
      return { at: "name" };
    case "pinnedEnd":
      return under(ids(sections.pinned), [], { at: "name" });
    case "normalStart": {
      const first = ids(sections.normal)[0];
      return first
        ? { at: "row", id: first, edge: "before" }
        : under([], sections.normalFolders, { at: "newTab" });
    }
    case "normalEnd": {
      const last = ids(sections.normal).at(-1);
      return last
        ? { at: "row", id: last, edge: "after" }
        : under([], sections.normalFolders, { at: "newTab" });
    }
  }
}

/**
 * The requests that carry out a plan. `moved` names the dragged tabs, for a
 * browser whose own strip has to be told tab by tab (Zen).
 */
export function dropRequests(plan: DropPlan, moved?: readonly string[]): ExtensionRequest[] {
  switch (plan.kind) {
    case "folder":
      return [{ type: "moveDeckTabsToFolder", ids: plan.ids, folderId: plan.folderId }];
    case "inFolder":
      return [
        {
          type: "placeDeckItems",
          item: { ids: plan.ids },
          pinned: plan.pinned,
          parentId: plan.folderId,
          ...(plan.beforeId ? { beforeId: plan.beforeId } : {}),
        },
      ];
    case "arrange":
      return [
        {
          type: "arrangeDeckTabs",
          pinned: plan.pinned,
          normal: plan.normal,
          ...(moved ? { moved: [...moved] } : {}),
        },
      ];
    case "essential": {
      const { ids: tabs, beforeId } = plan;
      if (tabs.length > 1 && !beforeId) {
        return [{ type: "setDeckTabsEssential", ids: tabs, essential: true }];
      }
      // Each goes just before the anchor, in pick order.
      return tabs.map((id) => ({
        type: "placeDeckEssential",
        id,
        ...(beforeId ? { beforeId } : {}),
      }));
    }
  }
}

export function sameDropTarget(a: DropTarget | null | undefined, b: DropTarget): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
