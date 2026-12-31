import { useEffect, useRef, useState } from "preact/hooks";
import type { DropTarget } from "../../../tab-list/model/drop";
import { folderTarget, type DropTarget as TreeDropTarget } from "../../../tab-list/model/tree-drop";

/** Where a dragged tab or folder is held: a place in the list, or another space's icon. */
export type TabDropTarget = DropTarget | TreeDropTarget | { kind: "space"; spaceId: string };

type Point = { clientX: number; clientY: number };

export type DropLimits = {
  dragged: ReadonlySet<string>;
  /** The essentials have room for what is dragged. */
  essentials: boolean;
  /** Essentials have no order to drop into: always last. */
  essentialsLast?: boolean;
  /** The rest of the list takes drops too; not while searching. */
  list: boolean;
  /** Folders have a place among the tabs: drop beside, into and inside them (Chrome Deck). */
  placeFolders?: boolean;
};

/** What comes after the essentials where there is no space name: search results. */
const TABS_SELECTOR = "[data-testid='zen-tab-list'], [data-testid='zen-folder-section']";

/** A gap between two rows is still theirs, not empty space. */
const ROW_REACH_PX = 8;

const contains = (box: DOMRect, { clientX, clientY }: Point) =>
  clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;

const middle = (box: DOMRect) => box.top + box.height / 2;

/** The row or folder heading under the pointer, or the nearest one across a gap. */
function rowTarget(listbox: Element, { clientY: y }: Point): TabDropTarget | undefined {
  const rows = [
    ...listbox.querySelectorAll<HTMLElement>(
      "[data-deck-id]:not([data-essential]), [data-folder-head]",
    ),
    // The rows of a shut folder are still there, behind its heading.
  ].filter((row) => !row.closest("[inert]"));
  let nearest: { row: HTMLElement; box: DOMRect; distance: number } | undefined;
  for (const row of rows) {
    const box = row.getBoundingClientRect();
    const distance = Math.max(box.top - y, y - box.bottom, 0);
    if (distance <= ROW_REACH_PX && (!nearest || distance < nearest.distance)) {
      nearest = { row, box, distance };
    }
  }
  if (!nearest) return undefined;
  const { row, box } = nearest;
  const { folderHead, rowsBelow, deckId } = row.dataset;
  if (folderHead) {
    return folderTarget(folderHead, rowsBelow !== undefined, (y - box.top) / box.height);
  }
  return { kind: y > middle(box) ? "after" : "before", id: deckId! };
}

/** Rows take a tab above or below, in a folder too; the rest of a folder takes it in. */
function flatRowTarget(listbox: Element, point: Point): TabDropTarget | undefined {
  const { clientY: y } = point;
  const folder = [...listbox.querySelectorAll<HTMLElement>("[data-folder-id]")]
    .filter((element) => contains(element.getBoundingClientRect(), point))
    .at(-1);
  // Inside a folder its rows and headings compete; outside, a folder's rows do not reach out.
  const candidates = folder
    ? [...folder.querySelectorAll<HTMLElement>("[data-deck-id], [data-folder-head]")].filter(
        // The rows of a shut folder are still there, behind its heading.
        (row) => !row.closest("[inert]"),
      )
    : listbox.querySelectorAll<HTMLElement>("[data-loose]");

  let nearest: { element: HTMLElement; box: DOMRect; distance: number } | undefined;
  for (const element of candidates) {
    const row = element.getBoundingClientRect();
    const distance = Math.max(row.top - y, y - row.bottom, 0);
    if (distance <= ROW_REACH_PX && (!nearest || distance < nearest.distance)) {
      nearest = { element, box: row, distance };
    }
  }
  const { deckId, folderHead } = nearest?.element.dataset ?? {};
  if (nearest && deckId) return { kind: y > middle(nearest.box) ? "after" : "before", id: deckId };
  const folderId = folderHead ?? folder?.dataset.folderId;
  return folderId ? { kind: "folder", folderId } : undefined;
}

/** The essential the drop goes before, skipping the dragged ones. */
function essentialAfterPoint(listbox: Element, point: Point, dragged: ReadonlySet<string>) {
  const tiles = [...listbox.querySelectorAll<HTMLElement>("[data-essential][data-deck-id]")];
  const at = tiles.findIndex((tile) => contains(tile.getBoundingClientRect(), point));
  if (at === -1) return undefined;
  const box = tiles[at]!.getBoundingClientRect();
  const from = point.clientX < box.left + box.width / 2 ? at : at + 1;
  return tiles.slice(from).find((tile) => !dragged.has(tile.dataset.deckId!))?.dataset.deckId;
}

/**
 * The target under the pointer, by the side panel's rules: rows take precise
 * drops, folders take tabs in, the space's name is the first pin, and anywhere
 * else the side of the divider decides. Above the name are the essentials;
 * while there are none, the name's upper half counts as theirs.
 */
export function tabDropTargetAt(
  listbox: Element,
  point: Point,
  { dragged, essentials, essentialsLast, list, placeFolders }: DropLimits,
): TabDropTarget | undefined {
  const box = (selector: string) => listbox.querySelector(selector)?.getBoundingClientRect();
  const bounds = listbox.getBoundingClientRect();
  const { clientX: x, clientY: y } = point;
  if (x < bounds.left || x > bounds.right || y > bounds.bottom) return undefined;

  const spaceBar = box("[data-space-bar]");
  if (spaceBar && contains(spaceBar, point)) {
    const space = [...listbox.querySelectorAll<HTMLElement>("[data-space-id]")].find((icon) =>
      contains(icon.getBoundingClientRect(), point),
    );
    return list && space && !space.dataset.activeSpace
      ? { kind: "space", spaceId: space.dataset.spaceId! }
      : undefined;
  }

  const name = box("[data-space-name]");
  const hasEssentials =
    listbox.querySelector("[data-essential], [data-testid='zen-essential-slot']") !== null;
  const essentialsEnd = name
    ? hasEssentials
      ? name.top
      : middle(name)
    : (box(TABS_SELECTOR)?.top ?? bounds.top);
  if (y < Math.max(bounds.top, essentialsEnd)) {
    if (!essentials) return undefined;
    if (essentialsLast) return { kind: "essentials" };
    // The open slot moves the tiles aside: over it, nothing changes.
    const slot = listbox.querySelector<HTMLElement>("[data-testid='zen-essential-slot']");
    const beforeId =
      slot && contains(slot.getBoundingClientRect(), point)
        ? slot.dataset.before
        : essentialAfterPoint(listbox, point, dragged);
    return { kind: "essentials", ...(beforeId ? { beforeId } : {}) };
  }
  if (!list) return undefined;
  if (name && y <= name.bottom) return { kind: "pinnedStart" };

  const row = placeFolders ? rowTarget(listbox, point) : flatRowTarget(listbox, point);
  if (row) return row;

  // The divider, or the slot that stands in for the normal tabs while there are none.
  const boundary = box("[data-normal-start]");
  if (!boundary || y < middle(boundary)) return { kind: "pinnedEnd" };
  const lastRow = [
    ...listbox.querySelectorAll(placeFolders ? "[data-loose], [data-folder-id]" : "[data-loose]"),
  ]
    .at(-1)
    ?.getBoundingClientRect();
  return {
    kind: lastRow && lastRow.top > boundary.top && y > lastRow.bottom ? "normalEnd" : "normalStart",
  };
}

type Drag = DropLimits & { listbox: Element; id: string; kind: "tab" | "folder" };

/** The browser's own drag of result rows, as the side panel has it. */
export function useTabDrag({
  accepts,
  onDrop,
}: {
  /** Whether a drop there does anything. */
  accepts: (drag: Drag, target: TabDropTarget) => boolean;
  onDrop: (drag: Drag, target: TabDropTarget) => void;
}) {
  const [drag, setDrag] = useState<Drag>();
  const [target, setTarget] = useState<TabDropTarget>();
  const handlers = useRef({ accepts, onDrop });
  handlers.current = { accepts, onDrop };

  useEffect(() => {
    if (!drag) return;
    const targetOf = (event: DragEvent) => {
      const next = tabDropTargetAt(drag.listbox, event, drag);
      return next && handlers.current.accepts(drag, next) ? next : undefined;
    };
    const over = (event: DragEvent) => {
      const next = targetOf(event);
      setTarget((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
      if (!next) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    };
    const stop = () => {
      setTarget(undefined);
      setDrag(undefined);
    };
    const drop = (event: DragEvent) => {
      const next = targetOf(event);
      stop();
      if (!next) return;
      event.preventDefault();
      handlers.current.onDrop(drag, next);
    };
    document.addEventListener("dragover", over);
    document.addEventListener("drop", drop);
    document.addEventListener("dragend", stop);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", drop);
      document.removeEventListener("dragend", stop);
    };
  }, [drag]);

  return { drag, target, start: setDrag };
}
