import { debugWarn } from "@browser-deck/core/debug";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import type { ExtensionRequest } from "@browser-deck/deck/shared/messaging/protocol";
import {
  isEssentialTab,
  isPinnedTab,
  tabBrowserId,
  type TabInfo,
} from "@browser-deck/deck/shared/types";
import type { WorkspaceAdapter } from "@/features/zen/adapter";

/** What the search's tab list asks for; it names rows by their DOM id. */
export type ListRequest = Extract<
  ExtensionRequest,
  {
    type:
      | "arrangeDeckTabs"
      | "placeDeckItems"
      | "moveDeckTabsToFolder"
      | "moveDeckTabsToSpace"
      | "setDeckTabsPinned"
      | "setDeckTabsEssential"
      | "placeDeckEssential"
      | "createDeckSpace";
  }
>;

export type ListWorkspace = Pick<
  WorkspaceAdapter,
  | "listTabs"
  | "listFolders"
  | "listSpaces"
  | "moveTab"
  | "setPinned"
  | "setEssential"
  | "clearEssential"
  | "moveTabsToFolder"
  | "removeTabsFromFolder"
  | "moveTabsToSpace"
  | "createSpace"
  | "setSpaceIcon"
  | "switchSpace"
>;

type Row = { id: number; domId: string; tab: TabInfo };

/** Carries out one request on Zen's own tabs, touching only those that change. */
export async function runListRequest(
  workspace: ListWorkspace,
  request: ListRequest,
  anchorTabId?: number,
): Promise<void> {
  if (request.type === "createDeckSpace") {
    const spaceId = await workspace.createSpace(request.name, anchorTabId);
    // The space exists either way: neither of these is a reason to report a failure.
    if (request.icon) {
      await workspace.setSpaceIcon(spaceId, request.icon).catch((error: unknown) => {
        debugWarn(`${LOG_PREFIX} Could not set the new space's icon:`, formatError(error));
      });
    }
    await workspace.switchSpace(spaceId, anchorTabId).catch((error: unknown) => {
      debugWarn(`${LOG_PREFIX} Could not open the new space:`, formatError(error));
    });
    return;
  }

  const rows = new Map(
    (await workspace.listTabs(anchorTabId)).flatMap((tab): [string, Row][] => {
      const id = tabBrowserId(tab);
      return id !== undefined && tab.domId ? [[tab.domId, { id, domId: tab.domId, tab }]] : [];
    }),
  );
  const pick = (domIds: readonly string[]) =>
    [...new Set(domIds)].flatMap((domId) => rows.get(domId) ?? []);

  /** Checked first, so an essential is not given up for a folder that is gone. */
  const requireFolder = async (folderId: string) => {
    if (!(await workspace.listFolders(anchorTabId)).some((folder) => folder.id === folderId)) {
      throw new Error("That folder no longer exists.");
    }
  };

  switch (request.type) {
    case "arrangeDeckTabs":
      return arrange(workspace, rows, request);
    case "placeDeckItems": {
      const { item, parentId, beforeId } = request;
      if (!("ids" in item) || parentId === undefined) {
        throw new Error("Zen Deck can only place tabs inside a folder.");
      }
      await requireFolder(parentId);
      return placeInFolder(workspace, [...rows.values()], pick(item.ids), parentId, beforeId);
    }
    case "moveDeckTabsToFolder": {
      const { folderId } = request;
      if (folderId === undefined) {
        const inFolder = pick(request.ids).filter(({ tab }) => tab.folderId !== undefined);
        if (inFolder.length > 0) await workspace.removeTabsFromFolder(idsOf(inFolder));
        return;
      }
      const moving = pick(request.ids).filter(({ tab }) => tab.folderId !== folderId);
      if (moving.length === 0) return;
      await requireFolder(folderId);
      await clearEssentials(workspace, moving);
      await workspace.moveTabsToFolder(idsOf(moving), folderId);
      return;
    }
    case "moveDeckTabsToSpace": {
      const { spaceId } = request;
      const moving = pick(request.ids).filter(
        ({ tab }) => isEssentialTab(tab) || tab.workspaceId !== spaceId,
      );
      if (moving.length === 0) return;
      if (!(await workspace.listSpaces(anchorTabId)).some((space) => space.id === spaceId)) {
        throw new Error("That space no longer exists.");
      }
      await essentialsToPins(workspace, moving);
      const inFolder = moving.filter(({ tab }) => tab.folderId !== undefined);
      if (inFolder.length > 0) await workspace.removeTabsFromFolder(idsOf(inFolder));
      await workspace.moveTabsToSpace(idsOf(moving), spaceId);
      return;
    }
    case "setDeckTabsPinned": {
      const picked = pick(request.ids);
      if (!request.pinned) {
        await clearEssentials(workspace, picked);
      }
      const changing = picked.filter(
        ({ tab }) => !isEssentialTab(tab) && isPinnedTab(tab) !== request.pinned,
      );
      if (changing.length > 0) await workspace.setPinned(idsOf(changing), request.pinned);
      return;
    }
    case "setDeckTabsEssential": {
      const picked = pick(request.ids);
      if (!request.essential) return essentialsToPins(workspace, picked);
      return makeEssential(workspace, picked);
    }
    case "placeDeckEssential":
      // Zen has no call to order essentials, so `beforeId` cannot be honoured.
      if (request.beforeId !== undefined) {
        throw new Error("Zen Deck cannot put essentials in order.");
      }
      return makeEssential(workspace, pick([request.id]));
  }
}

const idsOf = (rows: readonly Row[]) => rows.map((row) => row.id);

const isLoose = ({ tab }: Row) => !isEssentialTab(tab) && tab.folderId === undefined;

async function makeEssential(workspace: ListWorkspace, rows: readonly Row[]): Promise<void> {
  const fresh = rows.filter(({ tab }) => !isEssentialTab(tab));
  if (fresh.length > 0) await workspace.setEssential(idsOf(fresh));
}

/** Zen puts a former essential among the normal tabs of the active space. */
async function clearEssentials(workspace: ListWorkspace, rows: readonly Row[]): Promise<Row[]> {
  const essentials = rows.filter(({ tab }) => isEssentialTab(tab));
  if (essentials.length > 0) await workspace.clearEssential(idsOf(essentials));
  return essentials;
}

async function essentialsToPins(workspace: ListWorkspace, rows: readonly Row[]): Promise<void> {
  const former = await clearEssentials(workspace, rows);
  if (former.length > 0) await workspace.setPinned(idsOf(former), true);
}

/**
 * Puts the dragged tabs where the lists have them. The lists are the rows on
 * screen, so they can miss tabs (issues live in their own pane) and, with
 * folder groups off, show tabs that are in a folder: those are never moved
 * unless dragged, and never used to place a tab beside, as it would join them.
 */
async function arrange(
  workspace: ListWorkspace,
  rows: ReadonlyMap<string, Row>,
  request: Extract<ListRequest, { type: "arrangeDeckTabs" }>,
): Promise<void> {
  const moved = new Set(request.moved);
  for (const pinned of [true, false]) {
    const wanted = (pinned ? request.pinned : request.normal).flatMap(
      (domId) => rows.get(domId) ?? [],
    );
    const inSection = (row: Row) => isLoose(row) && isPinnedTab(row.tab) === pinned;
    const listed = new Set(wanted.map((row) => row.domId));
    /** The section's listed rows in strip order, kept up to date with each move. */
    const order = [...rows.values()]
      .filter((row) => inSection(row) && listed.has(row.domId))
      .map((row) => row.domId);

    for (const [index, row] of wanted.entries()) {
      if (!moved.has(row.domId)) continue;
      const canAnchor = (other: Row) =>
        order.includes(other.domId) &&
        (isEssentialTab(row.tab) || other.tab.workspaceId === row.tab.workspaceId);
      const before = wanted.slice(0, index).filter(canAnchor).at(-1);
      const at = order.indexOf(row.domId);
      if (at !== -1 && order[at - 1] === before?.domId) continue;

      await enterSection(workspace, row, pinned);
      // A dragged row further down has not been placed yet: not a fixed point.
      const after = wanted
        .slice(index + 1)
        .find((other) => !moved.has(other.domId) && canAnchor(other));
      if (before) await workspace.moveTab(row.id, { afterTabId: before.id });
      else if (after) await workspace.moveTab(row.id, { beforeTabId: after.id });

      if (at !== -1) order.splice(at, 1);
      order.splice(before ? order.indexOf(before.domId) + 1 : 0, 0, row.domId);
    }
  }
}

/** Puts tabs, in the order given, before a tab of the folder, else after its last one. */
async function placeInFolder(
  workspace: ListWorkspace,
  rows: readonly Row[],
  moving: readonly Row[],
  folderId: string,
  beforeId: string | undefined,
): Promise<void> {
  const current = rows.filter(({ tab }) => tab.folderId === folderId);
  const staying = current.filter((row) => !moving.includes(row));
  const at = staying.findIndex((row) => row.domId === beforeId);
  const place = at === -1 ? staying.length : at;
  const wanted = [...staying.slice(0, place), ...moving, ...staying.slice(place)];
  if (wanted.every((row, index) => row === current[index])) return;

  // Joining first also pins the tab and brings it to the folder's space.
  const joining = moving.filter((row) => !current.includes(row));
  await clearEssentials(workspace, joining);
  if (joining.length > 0) await workspace.moveTabsToFolder(idsOf(joining), folderId);

  const next = staying[place];
  let previous = staying[place - 1];
  for (const row of moving) {
    if (previous) await workspace.moveTab(row.id, { afterTabId: previous.id });
    else if (next) await workspace.moveTab(row.id, { beforeTabId: next.id });
    previous = row;
  }
}

/** Makes a tab a loose one above or below Zen's divider; unpinning also leaves the folder. */
async function enterSection(
  workspace: ListWorkspace,
  { id, tab }: Row,
  pinned: boolean,
): Promise<void> {
  if (isEssentialTab(tab)) {
    await workspace.clearEssential([id]);
    if (pinned) await workspace.setPinned([id], true);
    return;
  }
  if (pinned && tab.folderId !== undefined) await workspace.removeTabsFromFolder([id]);
  if (isPinnedTab(tab) !== pinned) await workspace.setPinned([id], pinned);
}
