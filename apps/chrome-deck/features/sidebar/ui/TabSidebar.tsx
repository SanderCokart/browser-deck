import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import {
  sendExtensionMessage,
  subscribeToSnapshotChanged,
} from "@browser-deck/deck/shared/messaging/client";
import type {
  OverlayFolderInfo,
  SpaceInfo,
  TabInfo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { EditPinnedUrlDialog } from "@browser-deck/deck/features/search/ui/components/EditPinnedUrlDialog";
import { TabContextMenu } from "@browser-deck/deck/features/search/ui/components/TabContextMenu";
import { TextPromptDialog } from "@browser-deck/deck/features/search/ui/components/TextPromptDialog";
import { useClampedPosition } from "@browser-deck/deck/features/search/ui/hooks/useClampedPosition";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { canSplitTabs } from "@/features/deck-state/split-view";
import { rowLabels, rowTitle } from "../model/labels";
import {
  foldersIn,
  MAX_FOLDER_DEPTH,
  itemId,
  sidebarTree,
  tabsIn,
  type SidebarFolder,
  type SidebarItem,
} from "@browser-deck/deck/features/tab-list/model/tree";
import {
  folderTarget,
  treeDropMark,
  treeDropRequests,
  type Dragged,
  type DropTarget,
} from "@browser-deck/deck/features/tab-list/model/tree-drop";
import {
  clickListItem,
  emptyListSelection,
  listClickModifiers,
  tabListId,
  targetListContextMenu,
  type ListSelection,
} from "@browser-deck/deck/features/search/model/list-multi-select";
import { useDisplaySettings } from "@browser-deck/deck/features/search/ui/hooks/useDisplaySettings";
import { bookmarkTabs } from "@browser-deck/deck/features/search/model/bookmark-tabs";
import { essentialColumns, MAX_ESSENTIALS } from "@browser-deck/deck/features/tab-list/model/drop";
import { useRowGlide } from "@browser-deck/deck/features/tab-list/ui/useRowGlide";
import { DeckIcon } from "@browser-deck/deck/features/icons/ui/DeckIcon";
import { frameStyle } from "@browser-deck/deck/features/spaces/model/frame-style";
import { EMPTY_VIEW } from "@browser-deck/deck/features/tutorial/model/steps";
import { TutorialGuide } from "@browser-deck/deck/features/tutorial/ui/TutorialGuide";
import { useTutorial } from "@browser-deck/deck/features/tutorial/ui/useTutorial";
import { chromeTutorial } from "@/features/tutorial/app";
import { useSpaceLook } from "@browser-deck/deck/features/spaces/ui/useSpaceLook";
import { IconPicker } from "@browser-deck/deck/features/icons/ui/IconPicker";
import { NewSpaceDialog } from "@browser-deck/deck/features/spaces/ui/NewSpaceDialog";
import { SpaceMenu } from "@browser-deck/deck/features/spaces/ui/SpaceMenu";
import { chromeFaviconUrl } from "@/features/deck-state/background/snapshot";
import { TimerCountdown } from "@browser-deck/deck/features/timers/ui/TimerCountdown";
import {
  isLoadedTab,
  isPinnedTab,
  itemKey,
  splitTabKeys,
  tabKey,
  tabKeys,
  tabLinks,
  tabRef,
  type TabKey,
  type TabTimer,
  type TrafficLight,
} from "@browser-deck/deck/shared/types";

/** How long a dragged tab rests on a space icon before the sidebar goes there. */
export const SPACE_HOVER_MS = 500;

/** How long a folder's rows take to slide shut (`sidebar.css`). */
const FOLDER_SLIDE_MS = 200;

const sameDropTarget = (a: DropTarget | null, b: DropTarget) =>
  JSON.stringify(a) === JSON.stringify(b);

const warn = (what: string) => (error: unknown) => console.warn(`[chrome-deck] ${what}`, error);

/** A reloadTabs request: Chrome ids for tabs live here, Deck ids for tabs live elsewhere or unloaded. */
function reloadRequest(picked: readonly TabInfo[]) {
  const deckTabIds = picked.flatMap((tab) => (tab.id == null && tab.domId ? [tab.domId] : []));
  return {
    type: "reloadTabs" as const,
    tabIds: picked.flatMap((tab) => (tab.id != null ? [tab.id] : [])),
    ...(deckTabIds.length > 0 ? { deckTabIds } : {}),
  };
}

/** One tab opens its copy; several copy in the background. */
function duplicateTabs(picked: readonly TabInfo[]) {
  const keys = tabKeys(picked);
  if (keys.length === 0) return;
  void sendExtensionMessage({ type: "duplicateTabs", ...splitTabKeys(keys) }).catch(
    warn("could not duplicate"),
  );
}

type SplitPlace = { id: string; side: "left" | "right" };
/**
 * The part of a row's height, above and below, that still means a place in the list.
 * Zen has 40% and a wait of half a second, which the user found hard to hit.
 */
const SPLIT_EDGE = 0.25;
/** The same once the place beside the tab is open: it takes more to leave it. */
const SPLIT_EDGE_OPEN = 0.12;

type Menu =
  | { kind: "tab"; tab: TabInfo; x: number; y: number; pickedTabs: readonly TabInfo[] }
  | { kind: "folder"; folder: OverlayFolderInfo; x: number; y: number }
  /** `pinned`: the click landed above the divider, so a new folder is a pinned one. */
  | { kind: "sidebar"; x: number; y: number; pinned: boolean };

type Prompt =
  | { kind: "pinnedUrl"; tab: TabInfo; value: string }
  | { kind: "renameTab"; tab: TabInfo; value: string }
  | {
      kind: "newFolder";
      tab?: TabInfo;
      tabs?: readonly TabInfo[];
      pinned?: boolean;
      parentId?: string;
      value: string;
    }
  | { kind: "bookmarkFolder"; tabs: readonly TabInfo[]; value: string }
  | { kind: "renameFolder"; folder: OverlayFolderInfo; value: string }
  | { kind: "newSpace" };

/**
 * The side panel: Deck's tab list for this window, as Zen's sidebar shows it.
 * Essentials, then the space's pins and pinned folders, a divider, New Tab,
 * normal folders and normal tabs. Unloaded tabs stay listed, dimmed.
 * Nothing else: search, issues and timers are Alt+F's.
 */
/** Every sidebar row is a Deck tab: with no live tab here, its Deck id is the key. */
function rowKey(tab: TabInfo): TabKey | undefined {
  return tabKey({ ...tab, deckOwned: true });
}

/** The side panel follows the system, not the search's own palette. */
const SYSTEM_COLORS = {
  accentColor: "auto",
  chassisColor: "auto",
  panelColor: "auto",
  textColor: "auto",
};

export function TabSidebar() {
  const systemTheme = useResolvedTheme("system");
  const { displaySettings } = useDisplaySettings();
  const tutorial = useTutorial(chromeTutorial(), displaySettings);
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  /** Live countdowns on the rows, as Zen shows them in its tab labels. */
  const [timers, setTimers] = useState<Map<TabKey, TabTimer>>(new Map());
  const [statuses, setStatuses] = useState<Map<TabKey, TrafficLight>>(new Map());
  const [todos, setTodos] = useState<Set<TabKey>>(new Set());
  const [folders, setFolders] = useState<OverlayFolderInfo[]>([]);
  const [spaces, setSpaces] = useState<SpaceInfo[]>([]);
  const { look, setPreview: setLookPreview } = useSpaceLook(spaces);
  const { theme, style: frame } = frameStyle(systemTheme, SYSTEM_COLORS, look);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [spaceMenu, setSpaceMenu] = useState<{ space: SpaceInfo; x: number; y: number } | null>(
    null,
  );
  const [dragging, setDragging] = useState<Dragged | null>(null);
  /**
   * The pick, Zen-style (the shared model's rules): the tab on screen is
   * always picked, Ctrl-click toggles around it, Shift-click ranges from
   * the anchor. Essentials pick like any other row; they sit first in
   * display order, so a range anchored below them never sweeps them up.
   */
  /**
   * Picks are kept per space: switching space shows that space's own pick
   * (essentials included) and keeps the other space's pick unseen, ready
   * when the window comes back. The live pick for the shown space is
   * derived below, once the active space is known.
   */
  const [picksBySpace, setPicksBySpace] = useState<Record<string, ListSelection<string>>>({});
  /** The row the arrow keys sit on (Enter opens it plainly). */
  const [cursorId, setCursorId] = useState<string | null>(null);
  /** The ring around that row only shows while the keys are used; Zen has none. */
  const [cursorShown, setCursorShown] = useState(false);
  const [over, setOver] = useState<DropTarget | null>(null);
  /** The space icon a tab is dragged over; held there, the sidebar switches to it. */
  const [overSpace, setOverSpace] = useState<string | null>(null);
  const spaceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const menuKey = menu?.kind === "tab" ? rowKey(menu.tab) : undefined;

  const timerOf = (tab: TabInfo): TabTimer | undefined => {
    const key = rowKey(tab);
    return key === undefined ? undefined : timers.get(key);
  };

  const refresh = useCallback(async () => {
    const [nextTabs, nextFolders, nextSpaces, nextTimers] = await Promise.all([
      sendExtensionMessage({ type: "getTabs" }),
      sendExtensionMessage({ type: "getFolders" }),
      sendExtensionMessage({ type: "getSpaces" }).catch(() => [] as SpaceInfo[]),
      sendExtensionMessage({ type: "getSnapshot" }).catch(() => undefined),
    ]);
    setTabs(nextTabs);
    setTimers(new Map((nextTimers?.timers ?? []).map((timer) => [itemKey(timer), timer])));
    setStatuses(new Map((nextTimers?.statuses ?? []).map((row) => [itemKey(row), row.light])));
    const keys = nextTabs.flatMap((tab) => {
      const key = rowKey(tab);
      return key === undefined ? [] : [key];
    });
    const nextTodos = await sendExtensionMessage({ type: "getTodos", ...splitTabKeys(keys) }).catch(
      () => [],
    );
    setTodos(new Set((nextTodos ?? []).map((todo) => itemKey(todo))));
    setFolders(nextFolders);
    setSpaces(nextSpaces);
  }, []);

  useEffect(() => {
    void refresh().catch(warn("could not read the tab list"));
    return subscribeToSnapshotChanged(
      () => void refresh().catch(warn("could not read the tab list")),
    );
  }, [refresh]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const sections = sidebarTree(tabs, folders);
  /**
   * What stays in view under a shut folder, as in Zen: the tab on screen, and the
   * ones that were since it was shut, until they are unloaded or it is opened.
   */
  const keptInView = useRef<ReadonlySet<string>>(new Set());
  const shownWhenShut = (entry: SidebarFolder): TabInfo[] =>
    tabsIn(entry.items).filter(
      (tab) => tab.active || (tab.loaded !== false && keptInView.current.has(tabListId(tab))),
    );
  const allFolders = [...foldersIn(sections.pinned), ...foldersIn(sections.normal)];
  useEffect(() => {
    keptInView.current = new Set(
      allFolders
        .filter((entry) => entry.folder.collapsed)
        .flatMap((entry) => shownWhenShut(entry).map(tabListId)),
    );
  });
  const activeSpace = spaces.find((space) => space.isActive);

  /** The shown space's pick (ids pruned to tabs that still exist; a shut folder's picks stay). */
  const activeSpaceId = activeSpace?.id ?? "__starting";
  const storedPick = picksBySpace[activeSpaceId];
  const selection: ListSelection<string> = useMemo(() => {
    const ids = new Set<string>();
    if (storedPick) {
      const existing = new Set(tabs.map(tabListId));
      for (const id of storedPick.ids) if (existing.has(id)) ids.add(id);
    }
    return { ids, anchor: storedPick?.anchor ?? null };
  }, [storedPick, tabs]);
  const setSelection = useCallback(
    (next: ListSelection<string>) => {
      setPicksBySpace((current) => ({ ...current, [activeSpaceId]: next }));
    },
    [activeSpaceId],
  );
  const clearPick = useCallback(() => setSelection(emptyListSelection<string>()), [setSelection]);

  /** Visible rows in display order, for Shift-click ranges (a shut folder shows its active tab). */
  const visibleTabs = (items: readonly SidebarItem[]): TabInfo[] =>
    items.flatMap((item) => {
      if (item.kind === "tab") return [item.tab];
      return item.folder.collapsed ? shownWhenShut(item) : visibleTabs(item.items);
    });
  const orderedPickIds = [
    ...sections.essentials,
    ...visibleTabs(sections.pinned),
    ...visibleTabs(sections.normal),
  ].map(tabListId);
  const tabsInFolder = (folderId: string): TabInfo[] =>
    tabsIn(allFolders.find((entry) => entry.folder.id === folderId)?.items ?? []);
  /**
   * Picked tabs in list order, including picks inside a shut folder: they
   * stay picked (unseen) and still count for bulk actions and drags.
   */
  const tabsForIds = (picked: ReadonlySet<string>): TabInfo[] =>
    [...sections.essentials, ...tabsIn(sections.pinned), ...tabsIn(sections.normal)].filter((tab) =>
      picked.has(tabListId(tab)),
    );
  /** The tab on screen: always picked, and where an unanchored Shift-click ranges from. */
  const activeTab = tabs.find((tab) => tab.active);
  const activePickId = activeTab ? tabListId(activeTab) : undefined;

  useEffect(() => {
    if (!activePickId) return;
    setCursorId(activePickId);
  }, [activePickId]);

  /** The current pick, in display order: what the sidebar menu acts on. */
  const selectedTabs = tabsForIds(selection.ids);
  const pickSize = selection.ids.size;

  /**
   * Sidebar keys: Escape clears the pick (or closes the menu), Ctrl+A picks
   * every visible row, Delete/Backspace closes the pick (normal tabs close,
   * picked pins/essentials are removed — the bulk Close split), Arrow keys
   * move the cursor row and Enter opens it plainly. Dialogs and text fields
   * keep their own keys.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (prompt || spaceMenu) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "Escape") {
        if (menu) setMenu(null);
        else {
          clearPick();
          setCursorId(null);
        }
        return;
      }
      if (menu) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setSelection({ ids: new Set(orderedPickIds), anchor: orderedPickIds[0] ?? null });
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (pickSize === 0) return;
        event.preventDefault();
        const picked = selectedTabs;
        clearPick();
        setCursorId(null);
        const normals = picked
          .filter((tab) => !isPinnedTab(tab))
          .flatMap((tab) => (tab.domId ? [tab.domId] : []));
        const pins = picked
          .filter((tab) => isPinnedTab(tab))
          .flatMap((tab) => (tab.domId ? [tab.domId] : []));
        if (normals.length > 0) {
          void sendExtensionMessage({ type: "closeDeckTabs", ids: normals }).catch(
            warn("could not close the picked tabs"),
          );
        }
        if (pins.length > 0) {
          void sendExtensionMessage({ type: "removeDeckTabs", ids: pins }).catch(
            warn("could not remove the picked tabs"),
          );
        }
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (orderedPickIds.length === 0) return;
        event.preventDefault();
        const dir = event.key === "ArrowDown" ? 1 : -1;
        const at = cursorId ? orderedPickIds.indexOf(cursorId) : -1;
        const start =
          at >= 0
            ? at
            : activePickId && orderedPickIds.includes(activePickId)
              ? orderedPickIds.indexOf(activePickId)
              : dir > 0
                ? -1
                : 0;
        const next = Math.min(Math.max(start + dir, 0), orderedPickIds.length - 1);
        const id = orderedPickIds[next]!;
        setCursorId(id);
        setCursorShown(true);
        const el = document.querySelector(`[data-pick-id="${CSS.escape(id)}"]`);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "nearest" });
        }
        return;
      }
      if (event.key === "Enter" && cursorId) {
        const tab = tabs.find((item) => tabListId(item) === cursorId);
        if (!tab) return;
        event.preventDefault();
        setSelection({ ids: new Set([cursorId]), anchor: cursorId });
        open(tab);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    prompt,
    spaceMenu,
    menu,
    pickSize,
    selectedTabs,
    clearPick,
    orderedPickIds,
    cursorId,
    activePickId,
    tabs,
  ]);

  /**
   * The shared pick model decides the new pick; `activateId` is the tab the
   * click opens without clearing the pick (the clicked tab on a plain or
   * Shift-click, the topmost remaining pick when the active tab is
   * ctrl-clicked away).
   */
  const rowClick = (tab: TabInfo) => (event: MouseEvent) => {
    const id = tabListId(tab);
    setCursorShown(false);
    const result = clickListItem(
      orderedPickIds,
      id,
      listClickModifiers(event),
      selection,
      activePickId,
    );
    setSelection(result.selection);
    setCursorId(id);
    if (result.activateId) {
      const target = tabs.find((item) => tabListId(item) === result.activateId);
      if (target) open(target);
      else if (result.activateId === id) open(tab);
    }
  };

  /** Right-click keeps a pick the row belongs to, otherwise picks only that row. */
  const tabMenu = (tab: TabInfo) => (event: MouseEvent) => {
    event.preventDefault();
    const next = targetListContextMenu(tabListId(tab), selection);
    setSelection(next);
    const pickedTabs = tabsForIds(next.ids);
    setMenu({
      kind: "tab",
      tab,
      x: event.clientX,
      y: event.clientY,
      pickedTabs: pickedTabs.length > 0 ? pickedTabs : [tab],
    });
  };

  const open = (tab: TabInfo) => {
    void sendExtensionMessage({
      type: "switchTab",
      ...(tab.domId ? { domId: tab.domId } : {}),
      ...(tab.id != null ? { tabId: tab.id } : {}),
    }).catch(warn("could not open the tab"));
  };
  const close = (tab: TabInfo) => {
    if (tab.domId) {
      void sendExtensionMessage({ type: "closeDeckTabs", ids: [tab.domId] }).catch(
        warn("could not close"),
      );
    } else if (tab.id != null) {
      void sendExtensionMessage({ type: "closeTab", tabId: tab.id }).catch(warn("could not close"));
    }
  };
  const newTab = () => {
    void browser.windows
      .getCurrent()
      .then((window) => browser.tabs.create({ windowId: window.id, active: true }))
      .catch(warn("could not open a New Tab"));
  };

  const copyLinks = (picked: readonly TabInfo[]) => {
    void navigator.clipboard.writeText(tabLinks(picked)).catch(warn("could not copy the links"));
  };

  /** Bookmark asks for a folder name first, like New folder does. */
  const openBookmarkPrompt = (picked: readonly TabInfo[]) => {
    setMenu(null);
    setPrompt({ kind: "bookmarkFolder", tabs: picked, value: "" });
  };

  /** Deck's own stack: the last tab closed for good, unloaded ones included (Chrome sessions never knew those). */
  const reopenClosedTab = async () => {
    await sendExtensionMessage({ type: "reopenClosedDeckTab" });
  };

  const selectAllTabs = () =>
    setSelection({ ids: new Set(orderedPickIds), anchor: orderedPickIds[0] ?? null });

  const place = (what: Dragged, target: DropTarget) => {
    for (const request of treeDropRequests(sections, what, target)) {
      void sendExtensionMessage(request).catch(warn("could not move it"));
    }
  };

  /**
   * One tab over the middle of another opens a place beside it at once, as the
   * essentials do, on the side the pointer is.
   */
  const [splitAt, setSplitAt] = useState<SplitPlace | null>(null);
  /** The place the pointer is over, if the dragged tab can be split with that row. */
  const splitPlaceAt = (tab: TabInfo, event: DragEvent): SplitPlace | undefined => {
    if (dragging?.kind !== "tab" || (dragging.ids?.length ?? 1) > 1 || !canSplitTabs()) return;
    if (!tab.domId || tab.domId === dragging.id || tab.split) return;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const part = (event.clientY - box.top) / box.height;
    const edge = splitAt?.id === tab.domId ? SPLIT_EDGE_OPEN : SPLIT_EDGE;
    if (!(part >= edge && part <= 1 - edge)) return;
    return { id: tab.domId, side: event.clientX < box.left + box.width / 2 ? "left" : "right" };
  };
  const splitTabs = (id: string, place: SplitPlace) =>
    void sendExtensionMessage({
      type: "splitDeckTabs",
      id,
      withId: place.id,
      side: place.side,
    }).catch(warn("could not split the tabs"));

  /** A picked block takes both halves of a split along; one half by itself comes out of it. */
  const withPartners = (ids: readonly string[]): string[] => [
    ...new Set(ids.flatMap((id) => tabs.find((tab) => tab.domId === id)?.split ?? [id])),
  ];

  const endDrag = () => {
    setSplitAt(null);
    setDragging(null);
    setOver(null);
    setOverSpace(null);
    if (spaceTimer.current) clearTimeout(spaceTimer.current);
    spaceTimer.current = undefined;
  };

  // Switching space mid-drag removes the dragged row, and with it the
  // element Chrome sends `dragend` to. The pointer moving again (it does not
  // while dragging) means the drag is over.
  useEffect(() => {
    if (!dragging) return;
    const over = () => endDrag();
    window.addEventListener("pointermove", over);
    document.addEventListener("dragend", over, true);
    return () => {
      window.removeEventListener("pointermove", over);
      document.removeEventListener("dragend", over, true);
    };
  }, [dragging]);

  /**
   * Zen: drag a tab onto another space's icon and hold it there to go to
   * that space and drop it among its tabs; let go on the icon to move it to
   * that space as it is.
   */
  const spaceDropProps = (space: SpaceInfo) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (overSpace === space.id) return;
      setOverSpace(space.id);
      setOver(null);
      if (spaceTimer.current) clearTimeout(spaceTimer.current);
      spaceTimer.current = undefined;
      if (space.isActive) return;
      spaceTimer.current = setTimeout(() => {
        spaceTimer.current = undefined;
        void sendExtensionMessage({ type: "switchSpace", spaceId: space.id }).catch(
          warn("could not switch space"),
        );
      }, SPACE_HOVER_MS);
    },
    onDragLeave: () => {
      if (overSpace !== space.id) return;
      setOverSpace(null);
      if (spaceTimer.current) clearTimeout(spaceTimer.current);
      spaceTimer.current = undefined;
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const what = dragging;
      endDrag();
      if (!what || space.isActive) return;
      void sendExtensionMessage(
        what.kind === "folder"
          ? { type: "moveDeckFolderToSpace", id: what.id, spaceId: space.id }
          : {
              type: "moveDeckTabsToSpace",
              ids: what.ids?.length ? [...what.ids] : [what.id],
              spaceId: space.id,
            },
      ).catch(warn("could not move to the space"));
    },
  });

  const draggingTab = dragging?.kind === "tab";
  const draggingEssential =
    dragging?.kind === "tab" &&
    tabs.some((tab) => tab.domId === dragging.id && tab.essential === true);
  /** A dragged tab that could become an essential (room in the grid). */
  const essentialCandidate =
    draggingTab && !draggingEssential && sections.essentials.length < MAX_ESSENTIALS;
  /** Zen makes the pseudo-space only while the dragged tab hovers the essentials area. */
  const essentialHot = over?.kind === "essentials";
  const showEssentialSlot = essentialCandidate && essentialHot;
  const essentialTiles = sections.essentials.length + (showEssentialSlot ? 1 : 0);

  /**
   * Zen's rule: no drop areas take up layout while dragging (they shoved the
   * list around). Rows take precise insertions; everywhere else the side of
   * the boundary decides: above it the end of the pins, below it the start of
   * the normal tabs. The boundary is the divider, or New Tab while there is no
   * divider. What lights up is always the place the tab lands (`dropMark`),
   * never the divider.
   */
  const listRef = useRef<HTMLDivElement>(null);
  useRowGlide(listRef, "li.cd-row, .cd-folder-head", (row) => row.dataset.glideId);
  const dividerRef = useRef<HTMLDivElement>(null);
  const newTabRef = useRef<HTMLButtonElement>(null);
  const spaceNameRef = useRef<HTMLDivElement>(null);
  const isAboveBoundary = (clientY: number): boolean => {
    const box = (dividerRef.current ?? newTabRef.current)?.getBoundingClientRect();
    return box !== undefined && clientY < box.top + box.height / 2;
  };
  const sideOfDivider = (event: DragEvent): DropTarget =>
    isAboveBoundary(event.clientY) ? { kind: "pinnedEnd" } : { kind: "normalStart" };
  const mark = dragging && over ? treeDropMark(sections, dragging, over) : undefined;

  /** Zen's Clear at the divider: every normal tab below the line, folders included. */
  const clearIds = tabsIn(sections.normal).flatMap((tab) => (tab.domId ? [tab.domId] : []));
  const clearNormals = () => {
    if (clearIds.length === 0) return;
    const noun = clearIds.length === 1 ? "tab" : "tabs";
    if (
      !window.confirm(`Clear ${clearIds.length} unpinned ${noun}? Pinned and essential tabs stay.`)
    )
      return;
    clearPick();
    void sendExtensionMessage({ type: "removeDeckTabs", ids: clearIds }).catch(
      warn("could not clear the tabs"),
    );
  };

  /**
   * Dead space in the scroll area. The space's name puts a tab first among the
   * pins (Zen); above it are the essentials. While there are none yet, the
   * name's upper half counts as that area too, and hovering it opens the slot.
   */
  const gapTarget = (event: DragEvent): DropTarget => {
    const name = spaceNameRef.current?.getBoundingClientRect();
    if (!name || event.clientY > name.bottom) return sideOfDivider(event);
    const essentialsEnd = sections.essentials.length > 0 ? name.top : name.top + name.height / 2;
    return essentialCandidate && event.clientY < essentialsEnd
      ? { kind: "essentials" }
      : { kind: "pinnedStart" };
  };
  const scrollDragOver = (event: DragEvent) => {
    if (!dragging) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const target = gapTarget(event);
    if (!sameDropTarget(over, target)) setOver(target);
  };
  const scrollDrop = (event: DragEvent) => {
    if (!dragging) return;
    event.preventDefault();
    const target = gapTarget(event);
    const what = dragging;
    endDrag();
    place(what, target);
  };

  const dropProps = (target: DropTarget) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      // The innermost target wins; lists behind a row must not take it too.
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (!sameDropTarget(over, target)) setOver(target);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const what = dragging;
      endDrag();
      if (what) place(what, target);
    },
  });

  /** Is this Deck tab part of the drag in flight (single tab or a picked block)? */
  const isDraggingTab = (domId: string | undefined) =>
    dragging?.kind === "tab" &&
    domId != null &&
    (dragging.ids ? dragging.ids.includes(domId) : dragging.id === domId);

  const dragProps = (what: Dragged | undefined, label: string) => ({
    draggable: what != null,
    onDragStart: (event: DragEvent) => {
      if (!what) return;
      event.stopPropagation();
      event.dataTransfer?.setData("text/plain", label);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
      // The browser takes its picture of the row right after this: lit, as in Zen.
      const source = event.currentTarget;
      if (source instanceof HTMLElement) {
        source.dataset.lifted = "";
        setTimeout(() => delete source.dataset.lifted, 0);
      }
      // Dragging a picked row carries the whole pick, in list order (dormant picks included).
      if (what.kind === "tab" && selection.ids.has(what.id) && selection.ids.size > 1) {
        const block = tabs.flatMap((tab) => {
          const id = tabListId(tab);
          return selection.ids.has(id) ? [id] : [];
        });
        setDragging({ kind: "tab", id: what.id, ids: withPartners(block) });
        return;
      }
      setDragging(what);
    },
    onDragEnd: endDrag,
  });

  /** Asks for the target again at every step: it depends on where in the row the pointer is. */
  const dropPropsAt = (targetAt: (part: number) => DropTarget) => {
    const target = (event: DragEvent) => {
      const box = (event.currentTarget as Element).getBoundingClientRect();
      return targetAt((event.clientY - box.top) / box.height);
    };
    return {
      onDragOver: (event: DragEvent) => dropProps(target(event)).onDragOver(event),
      onDrop: (event: DragEvent) => dropProps(target(event)).onDrop(event),
    };
  };
  const itemDropMark = (id: string) =>
    mark?.at === "item" && mark.id === id ? mark.edge : undefined;

  /** Where a drop beside this row goes: a split pair is one row, with nothing in between. */
  const rowTarget = (tab: TabInfo, id: string) => {
    const [first, last] = tab.split ?? [id, id];
    const drop = dropPropsAt((part) =>
      part > 0.5 ? { kind: "after", id: last } : { kind: "before", id: first },
    );
    /** One half over its own pair: it is not out yet, so there is no place for it here. */
    const isOwnPair =
      dragging?.kind === "tab" &&
      tab.split?.includes(dragging.id) === true &&
      !withPartners([dragging.id]).every((half) => dragging.ids?.includes(half));
    if (isOwnPair) {
      return {
        onDragOver: (event: DragEvent) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(null);
        },
        onDrop: (event: DragEvent) => {
          event.preventDefault();
          event.stopPropagation();
          endDrag();
        },
      };
    }
    return {
      onDragOver: (event: DragEvent) => {
        const place = splitPlaceAt(tab, event);
        if (!place) {
          setSplitAt(null);
          drop.onDragOver(event);
          return;
        }
        if (splitAt?.id !== place.id || splitAt.side !== place.side) setSplitAt(place);
        setOver(null);
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      },
      onDragLeave: (event: DragEvent) => {
        const to = event.relatedTarget;
        if (to instanceof Node && (event.currentTarget as Element).contains(to)) return;
        setSplitAt(null);
      },
      onDrop: (event: DragEvent) => {
        const place = splitPlaceAt(tab, event);
        if (!place || dragging?.kind !== "tab") {
          drop.onDrop(event);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const dragged = dragging.id;
        endDrag();
        splitTabs(dragged, place);
      },
    };
  };

  const row = (tab: TabInfo) => {
    const id = tab.domId ?? `chrome:${tab.id}`;
    const splitSide = splitAt?.id === id ? splitAt.side : undefined;
    const loaded = tab.loaded !== false;
    // A pin's × unloads it (or goes back to its pinned URL); only loaded pins have one.
    const canClose = !tab.pinned || loaded;
    const labels = rowLabels(tab);
    return (
      <li
        key={id}
        class="cd-row"
        data-pick-id={tabListId(tab)}
        data-glide-id={tabListId(tab)}
        data-cursor={(cursorShown && cursorId === tabListId(tab)) || undefined}
        data-active={tab.active || undefined}
        data-picked={selection.ids.has(tabListId(tab)) || undefined}
        data-unloaded={!loaded || undefined}
        data-named={labels.hover ? "" : undefined}
        data-drop={tab.split ? undefined : itemDropMark(id)}
        data-dragging={isDraggingTab(tab.domId) || undefined}
        title={tab.url}
        onClick={rowClick(tab)}
        onAuxClick={(event) => {
          if (event.button === 1) close(tab);
        }}
        onContextMenu={tabMenu(tab)}
        {...dragProps(tab.domId ? { kind: "tab", id: tab.domId } : undefined, tab.url)}
        {...rowTarget(tab, id)}
      >
        {splitSide === "left" && <span class="cd-split-slot" data-testid="cd-split-slot" />}
        <Favicon tab={tab} />
        <span class="cd-title">
          <span class="cd-title-main">{labels.main}</span>
          {labels.hover && <span class="cd-title-hover">{labels.hover}</span>}
        </span>
        {timerOf(tab) && (
          <span class="cd-timer" data-testid="cd-timer">
            <TimerCountdown
              endAt={timerOf(tab)!.endAt}
              repeat={timerOf(tab)!.repeat}
              format="short"
            />
          </span>
        )}
        {canClose && (
          <button
            type="button"
            class="cd-close"
            aria-label={tab.pinned ? "Unload tab" : "Close tab"}
            onClick={(event) => {
              event.stopPropagation();
              close(tab);
            }}
          >
            {tab.pinned ? <UnloadIcon /> : <CloseIcon />}
          </button>
        )}
        {splitSide === "right" && <span class="cd-split-slot" data-testid="cd-split-slot" />}
      </li>
    );
  };

  const unload = (picked: readonly TabInfo[]) => {
    const keys = tabKeys(picked.filter(isLoadedTab));
    if (keys.length === 0) return;
    void sendExtensionMessage({ type: "sleepTabs", ...splitTabKeys(keys) }).catch(
      warn("could not unload the folder's tabs"),
    );
  };

  /** A split pair is one row with both tabs in it (Zen). */
  const pairRow = (left: TabInfo, right: TabInfo) => (
    <li
      key={`split:${left.domId}`}
      class="cd-split"
      data-testid="cd-split"
      data-active={left.active || right.active || undefined}
      data-drop={
        itemDropMark(left.domId!) === "before"
          ? "before"
          : itemDropMark(right.domId!) === "after"
            ? "after"
            : undefined
      }
      // By its edge or its button the pair moves as one; a half has its own drag.
      {...dragProps({ kind: "tab", id: left.domId!, ids: [left.domId!, right.domId!] }, left.url)}
    >
      <ul class="cd-split-tabs">
        {row(left)}
        {row(right)}
      </ul>
      <button
        type="button"
        class="cd-close cd-unsplit"
        aria-label="Separate split view"
        title="Separate split view"
        data-testid="cd-unsplit"
        onClick={(event) => {
          event.stopPropagation();
          void sendExtensionMessage({ type: "unsplitDeckTab", id: left.domId! }).catch(
            warn("could not undo the split"),
          );
        }}
      >
        <UnsplitIcon />
      </button>
    </li>
  );

  const items = (list: readonly SidebarItem[]) => {
    const tabById = new Map(
      list.flatMap((item) => (item.kind === "tab" ? [[item.tab.domId, item.tab] as const] : [])),
    );
    return list.map((item) => {
      if (item.kind === "folder") return folderBlock(item);
      const { tab } = item;
      const [left, right] = (tab.split ?? []).map((id) => tabById.get(id));
      if (!left || !right) return row(tab);
      return tab === left ? pairRow(left, right) : null;
    });
  };

  const folderBlock = (entry: SidebarFolder): ComponentChildren => {
    const { folder } = entry;
    const kept = folder.collapsed ? shownWhenShut(entry) : [];
    return (
      <li
        key={folder.id}
        class="cd-folder"
        data-open={!folder.collapsed || undefined}
        data-dragging={(dragging?.kind === "folder" && dragging.id === folder.id) || undefined}
        data-drop={itemDropMark(itemId(entry))}
      >
        <div
          class="cd-folder-head"
          data-glide-id={folder.id}
          data-drop-into={(mark?.at === "into" && mark.id === folder.id) || undefined}
          onClick={() =>
            void sendExtensionMessage({ type: "toggleDeckFolder", folderId: folder.id }).catch(
              warn("could not toggle the folder"),
            )
          }
          onContextMenu={(event) => {
            event.preventDefault();
            setMenu({ kind: "folder", folder, x: event.clientX, y: event.clientY });
          }}
          {...dragProps({ kind: "folder", id: folder.id }, folder.name)}
          {...dropPropsAt((part) =>
            folderTarget(folder.id, !folder.collapsed && entry.items.length > 0, part),
          )}
        >
          <FolderIcon open={!folder.collapsed} active={kept.length > 0} />
          <span class="cd-title">{folder.name}</span>
          {kept.length > 0 && (
            <button
              type="button"
              class="cd-close"
              aria-label="Unload the folder's tabs"
              title="Unload the folder's tabs"
              onClick={(event) => {
                event.stopPropagation();
                unload(tabsIn(entry.items));
              }}
            >
              <UnloadIcon />
            </button>
          )}
        </div>
        {kept.length > 0 && (
          <ul class="cd-list cd-folder-kids">{items(kept.map((tab) => ({ kind: "tab", tab })))}</ul>
        )}
        <FolderPanel open={!folder.collapsed}>{() => items(entry.items)}</FolderPanel>
      </li>
    );
  };

  return (
    <div
      class="cd-sidebar"
      data-zen-ui=""
      data-theme={theme}
      style={frame}
      onContextMenu={(event: MouseEvent) => {
        // Rows, tiles, folder heads, buttons and open menus keep their own
        // right-click behaviour; only the background gets the sidebar menu.
        const target = event.target as Element | null;
        if (
          target?.closest(
            ".cd-row, .cd-split, .cd-essential, .cd-folder-head, .cd-space, .cd-clear, button, input, [role='menu'], .zs-dialog",
          )
        )
          return;
        event.preventDefault();
        // Above the divider a new folder belongs to the pins, below it to the tabs.
        const pinned = isAboveBoundary(event.clientY);
        setMenu({ kind: "sidebar", x: event.clientX, y: event.clientY, pinned });
      }}
    >
      <div
        ref={listRef}
        class="cd-scroll"
        onDragOver={scrollDragOver}
        onDrop={scrollDrop}
        onClick={(event: MouseEvent) => {
          // Clicking empty space lets go of the pick (rows and controls keep
          // their own clicks; their handlers run first and are excluded here).
          const target = event.target as Element | null;
          if (
            target?.closest(
              ".cd-row, .cd-essential, .cd-folder-head, .cd-space, .cd-clear, button, input, [role='menu'], .zs-dialog",
            )
          )
            return;
          clearPick();
        }}
      >
        {/* The grid itself is only there with essentials, or while a candidate
            drag hovers it (Zen's pseudo-space); starting a drag shifts nothing. */}
        {(sections.essentials.length > 0 || (draggingTab && essentialHot)) && (
          <ul
            class="cd-essentials"
            data-testid="cd-essentials"
            style={{
              gridTemplateColumns: `repeat(${essentialColumns(essentialTiles)}, minmax(0, 1fr))`,
            }}
            {...dropProps({ kind: "essentials" })}
          >
            {sections.essentials.map((tab) => {
              const target: DropTarget | undefined = tab.domId
                ? { kind: "essentials", beforeId: tab.domId }
                : undefined;
              return (
                <li
                  key={tab.domId ?? tab.id}
                  class="cd-essential"
                  data-pick-id={tabListId(tab)}
                  data-cursor={(cursorShown && cursorId === tabListId(tab)) || undefined}
                  data-active={tab.active || undefined}
                  data-picked={selection.ids.has(tabListId(tab)) || undefined}
                  data-unloaded={tab.loaded === false || undefined}
                  data-drop={(target && sameDropTarget(over, target)) || undefined}
                  data-dragging={isDraggingTab(tab.domId) || undefined}
                  title={rowTitle(tab)}
                  onClick={rowClick(tab)}
                  onContextMenu={tabMenu(tab)}
                  {...dragProps(tab.domId ? { kind: "tab", id: tab.domId } : undefined, tab.url)}
                  {...(target ? dropProps(target) : {})}
                >
                  <Favicon tab={tab} />
                </li>
              );
            })}
            {/* Zen's outline of where the new essential goes. */}
            {showEssentialSlot && (
              <li
                class="cd-essential cd-essential-slot"
                data-hot={sameDropTarget(over, { kind: "essentials" }) || undefined}
                data-testid="cd-essential-slot"
                title="Drop to add to essentials"
              >
                {/* Alone it spans the row, with room to say what it is. */}
                {sections.essentials.length === 0 ? (
                  <>
                    <StarIcon />
                    <span>Drop to add to essentials</span>
                  </>
                ) : (
                  <PlusIcon />
                )}
              </li>
            )}
          </ul>
        )}

        {activeSpace && (
          <div
            ref={spaceNameRef}
            class="cd-space-name"
            data-drop={mark?.at === "name" || undefined}
          >
            {activeSpace.icon && (
              <DeckIcon icon={activeSpace.icon} class="block size-[16px]" emojiAsDrawing />
            )}
            <span class="cd-title">{activeSpace.name || "Space"}</span>
          </div>
        )}

        <ul class="cd-list cd-pinned" {...dropProps({ kind: "pinnedEnd" })}>
          {items(sections.pinned)}
        </ul>

        {/* Zen's divider with Clear on it: everything below the line goes, pins and
            essentials stay. With no normal tab there is nothing to divide. */}
        {clearIds.length > 0 && (
          <div
            ref={dividerRef}
            class="cd-divider-strip"
            role="separator"
            data-testid="cd-divider"
            onDragOver={(event: DragEvent) => dropProps(sideOfDivider(event)).onDragOver(event)}
            onDrop={(event: DragEvent) => dropProps(sideOfDivider(event)).onDrop(event)}
          >
            <div class="cd-divider" />
            <button
              type="button"
              class="cd-clear"
              data-testid="cd-clear-tabs"
              title="Clear all unpinned tabs"
              aria-label="Clear all unpinned tabs"
              onClick={clearNormals}
            >
              <ClearIcon />
              <span>Clear</span>
            </button>
          </div>
        )}

        <button
          ref={newTabRef}
          type="button"
          class="cd-row cd-new-tab"
          data-drop={mark?.at === "newTab" ? "after" : undefined}
          onClick={newTab}
        >
          <PlusIcon />
          <span class="cd-title">New Tab</span>
        </button>

        <ul class="cd-list cd-normal" {...dropProps({ kind: "normalEnd" })}>
          {items(sections.normal)}
        </ul>
        {/* The empty space below the list takes drops too. */}
        <div class="cd-tail" {...dropProps({ kind: "normalEnd" })} />
      </div>

      {/* Zen's space bar: one small icon per space, a dot until one is chosen. */}
      <nav class="cd-spaces" aria-label="Spaces">
        {spaces.map((space) => (
          <button
            key={space.id}
            type="button"
            class="cd-space"
            data-active={space.isActive || undefined}
            data-hot={overSpace === space.id || undefined}
            data-testid="cd-space"
            title={space.name}
            aria-label={space.name}
            onClick={() => {
              if (space.isActive) return;
              void sendExtensionMessage({ type: "switchSpace", spaceId: space.id }).catch(
                warn("could not switch space"),
              );
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu(null);
              setSpaceMenu({ space, x: event.clientX, y: event.clientY });
            }}
            {...spaceDropProps(space)}
          >
            {space.icon ? (
              <span class="cd-space-icon">
                <DeckIcon
                  icon={space.icon}
                  class="block size-[16px]"
                  fallback={<span class="cd-space-dot block" />}
                />
              </span>
            ) : (
              <span class="cd-space-dot" />
            )}
          </button>
        ))}
        <button
          type="button"
          class="cd-space-add"
          title="New space"
          aria-label="New space"
          data-testid="cd-space-add"
          onClick={() => setPrompt({ kind: "newSpace" })}
        >
          <PlusIcon />
        </button>
      </nav>

      {menu?.kind === "tab" && (
        <TabContextMenu
          tab={menu.tab}
          x={menu.x}
          y={menu.y}
          isTodo={menuKey !== undefined && todos.has(menuKey)}
          light={menuKey === undefined ? undefined : statuses.get(menuKey)}
          actions={{
            todos: true,
            timers: true,
            statusColors: true,
            hosts: displaySettings.hosts,
            rename: true,
            reload: true,
            deckFolders: true,
          }}
          onRename={() => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({ kind: "renameTab", tab, value: tab.customLabel ?? "" });
          }}
          onOpenTimer={(key) => {
            setMenu(null);
            void sendExtensionMessage({ type: "openTimerPopup", ...tabRef(key) }).catch(
              warn("could not open the timer"),
            );
          }}
          {...(menuKey !== undefined && timers.has(menuKey)
            ? {
                onClearTimer: (key: TabKey) => {
                  setMenu(null);
                  setTimers((current) => {
                    const next = new Map(current);
                    next.delete(key);
                    return next;
                  });
                  void sendExtensionMessage({ type: "clearTimer", ...tabRef(key) }).catch(
                    warn("could not remove the timer"),
                  );
                },
              }
            : {})}
          onOpenHostOverrides={(key) => {
            setMenu(null);
            void sendExtensionMessage({ type: "openHostOverridesPopup", ...tabRef(key) }).catch(
              warn("could not open the host overrides"),
            );
          }}
          // Todo and status leave the menu open, so both can be set at once.
          onSetTodo={(status) => {
            if (menuKey === undefined) return;
            setTodos((current) => {
              const next = new Set(current);
              if (status === "todo") next.add(menuKey);
              else next.delete(menuKey);
              return next;
            });
            void sendExtensionMessage({ type: "setTodo", ...tabRef(menuKey), status }).catch(
              warn("could not change the todo"),
            );
          }}
          onSetLight={(light) => {
            if (menuKey === undefined) return;
            setStatuses((current) => {
              const next = new Map(current);
              if (light === "none") next.delete(menuKey);
              else next.set(menuKey, light);
              return next;
            });
            void sendExtensionMessage({ type: "setTabStatus", ...tabRef(menuKey), light }).catch(
              warn("could not change the status"),
            );
          }}
          onCopyLink={() => {
            const url = menu.tab.url;
            setMenu(null);
            void navigator.clipboard.writeText(url).catch(warn("could not copy the link"));
          }}
          onCopyLinks={(picked) => {
            setMenu(null);
            copyLinks(picked);
          }}
          pickedTabs={menu.pickedTabs}
          onCloseTab={() => {
            const tab = menu.tab;
            setMenu(null);
            clearPick();
            close(tab);
          }}
          onCloseTabs={(picked) => {
            setMenu(null);
            clearPick();
            picked.forEach(close);
          }}
          canAddEssential={sections.essentials.length < MAX_ESSENTIALS}
          onSetEssential={(picked, essential) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "setDeckTabsEssential", ids, essential }).catch(
              warn("could not change essentials"),
            );
          }}
          onRemoveTabs={(picked) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
              warn("could not remove"),
            );
          }}
          onPinTabs={(picked, pinned) => {
            setMenu(null);
            clearPick();
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "setDeckTabsPinned", ids, pinned }).catch(
              warn("could not pin"),
            );
          }}
          onReloadTab={(_tabId, tab) => {
            setMenu(null);
            void sendExtensionMessage(reloadRequest([tab])).catch(warn("could not reload"));
          }}
          onReloadTabs={(picked) => {
            setMenu(null);
            void sendExtensionMessage(reloadRequest(picked)).catch(warn("could not reload"));
          }}
          {...(canSplitTabs()
            ? {
                onSplitTabs: ([left, right]: readonly TabInfo[]) => {
                  setMenu(null);
                  if (left?.domId && right?.domId) {
                    clearPick();
                    splitTabs(right.domId, { id: left.domId, side: "right" });
                  }
                },
              }
            : {})}
          onDuplicateTabs={(picked) => {
            setMenu(null);
            duplicateTabs(picked);
          }}
          onBookmarkTabs={(picked) => openBookmarkPrompt(picked)}
          onMoveTabsToFolder={(picked, folderId) => {
            setMenu(null);
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            void sendExtensionMessage({ type: "moveDeckTabsToFolder", ids, folderId }).catch(
              warn("could not move to the folder"),
            );
          }}
          onCreateFolderForTabs={(picked) => {
            setMenu(null);
            setPrompt({
              kind: "newFolder",
              tabs: picked,
              pinned: Boolean(menu.tab.pinned || menu.tab.essential),
              value: "",
            });
          }}
          onUnloadTab={(tabId, tab) => {
            setMenu(null);
            void sendExtensionMessage(
              tabId != null
                ? { type: "sleepTabs", tabIds: [tabId] }
                : { type: "sleepTabs", tabIds: [], deckTabIds: [tab.domId!] },
            ).catch(warn("could not unload"));
          }}
          onEditPinnedUrl={(tabId) => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({ kind: "pinnedUrl", tab, value: tab.url });
            void sendExtensionMessage({
              type: "getPinnedUrl",
              ...(tabId != null ? { tabId } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            })
              .then((url) =>
                setPrompt((current) =>
                  current?.kind === "pinnedUrl" && current.tab === tab && url
                    ? { ...current, value: url }
                    : current,
                ),
              )
              .catch(warn("could not read the pinned URL"));
          }}
          onReplacePinnedUrl={(tabId) => {
            const tab = menu.tab;
            setMenu(null);
            void sendExtensionMessage({
              type: "replacePinnedUrlWithCurrent",
              ...(tabId != null ? { tabId } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            }).catch(warn("could not replace the pinned URL"));
          }}
          onMoveToFolder={(_tabId, folderId) => {
            const tab = menu.tab;
            setMenu(null);
            if (!tab.domId) return;
            void sendExtensionMessage({
              type: "moveDeckTabsToFolder",
              ids: [tab.domId],
              folderId,
            }).catch(warn("could not move to the folder"));
          }}
          onRemoveFromFolder={() => {
            const tab = menu.tab;
            setMenu(null);
            if (!tab.domId) return;
            // Out of the folder, staying in the folder's section.
            const inPinned = folders.find((row) => row.id === tab.folderId)?.pinned !== false;
            place({ kind: "tab", id: tab.domId }, { kind: inPinned ? "pinnedEnd" : "normalStart" });
          }}
          onCreateFolder={() => {
            const tab = menu.tab;
            setMenu(null);
            setPrompt({
              kind: "newFolder",
              tab,
              pinned: Boolean(tab.pinned || tab.essential),
              value: "",
            });
          }}
        />
      )}
      {spaceMenu && (
        <SpaceMenu
          iconPicker={IconPicker}
          {...spaceMenu}
          canDelete={spaces.length > 1}
          onClose={() => setSpaceMenu(null)}
          onPreviewLook={setLookPreview}
        />
      )}
      {menu?.kind === "folder" && (
        <FolderMenu
          menu={menu}
          tabs={tabsInFolder(menu.folder.id)}
          onDone={() => setMenu(null)}
          onRename={(folder) => setPrompt({ kind: "renameFolder", folder, value: folder.name })}
          onNewTab={(folder) =>
            void sendExtensionMessage({ type: "newTabInFolder", folderId: folder.id }).catch(
              warn("could not open a New Tab for the folder"),
            )
          }
          onNewSubfolder={
            folderDepth(folders, menu.folder.id) < MAX_FOLDER_DEPTH
              ? (folder) => setPrompt({ kind: "newFolder", parentId: folder.id, value: "" })
              : undefined
          }
          onMove={(folder) =>
            place(
              { kind: "folder", id: folder.id },
              { kind: folder.pinned === false ? "pinnedEnd" : "normalStart" },
            )
          }
          onSelectAll={(picked) => {
            setSelection({
              ids: new Set(picked.map(tabListId)),
              anchor: picked[0] ? tabListId(picked[0]) : null,
            });
          }}
          onUnloadAll={unload}
          onDeleteAll={(picked) => {
            const ids = picked.flatMap((tab) => (tab.domId ? [tab.domId] : []));
            if (ids.length === 0) return;
            clearPick();
            void sendExtensionMessage({ type: "removeDeckTabs", ids }).catch(
              warn("could not delete the folder's tabs"),
            );
          }}
        />
      )}

      {menu?.kind === "sidebar" && (
        <SidebarMenu
          menu={menu}
          hasTabs={selectedTabs.some((tab) => tab.id != null || Boolean(tab.domId))}
          hasLinks={tabLinks(selectedTabs) !== ""}
          onDone={() => setMenu(null)}
          onCloseSidebar={() => window.close()}
          onNewTab={newTab}
          onNewFolder={() => setPrompt({ kind: "newFolder", pinned: menu.pinned, value: "" })}
          onReload={() => {
            void sendExtensionMessage(reloadRequest(selectedTabs)).catch(warn("could not reload"));
          }}
          onDuplicate={() => duplicateTabs(selectedTabs)}
          onCopyLinks={() => copyLinks(selectedTabs)}
          onBookmark={() => openBookmarkPrompt(selectedTabs)}
          onSelectAll={selectAllTabs}
          onReopen={() => void reopenClosedTab().catch(warn("could not reopen the closed tab"))}
        />
      )}

      {spaces.length > 0 && tutorial.space !== undefined && (
        <TutorialGuide
          tutorial={tutorial}
          place="panel"
          asideOf=".cd-spaces"
          view={{
            ...EMPTY_VIEW,
            pins: tabs.filter((tab) => tab.pinned || tab.essential).length,
            splits: tabs.filter((tab) => tab.split?.[0] === tab.domId).length,
          }}
        />
      )}

      {prompt?.kind === "pinnedUrl" && (
        <EditPinnedUrlDialog
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(url) => {
            const tab = prompt.tab;
            setPrompt(null);
            if (!url) return;
            void sendExtensionMessage({
              type: "setPinnedUrl",
              url,
              ...(tab.id != null ? { tabId: tab.id } : {}),
              ...(tab.domId ? { deckTabId: tab.domId } : {}),
            }).catch(warn("could not set the pinned URL"));
          }}
        />
      )}
      {prompt?.kind === "renameTab" && (
        <TextPromptDialog
          title="Rename tab"
          fieldLabel="Name"
          description="Shown while the tab is on its pinned page; elsewhere it shows on hover. Leave empty to use the page title."
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const deckTabId = prompt.tab.domId;
            setPrompt(null);
            if (!deckTabId) return;
            void sendExtensionMessage({
              type: "renameDeckTab",
              deckTabId,
              name: raw.trim().replace(/\s+/g, " "),
            }).catch(warn("could not rename the tab"));
          }}
        />
      )}
      {prompt?.kind === "newSpace" && (
        <NewSpaceDialog
          count={spaces.length}
          iconPicker={IconPicker}
          onClose={() => setPrompt(null)}
        />
      )}
      {(prompt?.kind === "newFolder" || prompt?.kind === "renameFolder") && (
        <TextPromptDialog
          title={prompt.kind === "newFolder" ? "New folder" : "Rename folder"}
          fieldLabel="Name"
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const current = prompt;
            setPrompt(null);
            if (!name) return;
            if (current.kind === "renameFolder") {
              void sendExtensionMessage({
                type: "renameDeckFolder",
                id: current.folder.id,
                name,
              }).catch(warn("could not rename the folder"));
              return;
            }
            void sendExtensionMessage({
              type: "createDeckFolder",
              name,
              ...(current.pinned != null ? { pinned: current.pinned } : {}),
              ...(current.parentId ? { parentId: current.parentId } : {}),
            })
              .then((created) => {
                // A picked set (or the one tab) goes straight into the new folder.
                const ids =
                  current.tabs?.flatMap((tab) => (tab.domId ? [tab.domId] : [])) ??
                  (current.tab?.domId ? [current.tab.domId] : []);
                if (created?.id && ids.length > 0) {
                  return sendExtensionMessage({
                    type: "moveDeckTabsToFolder",
                    ids,
                    folderId: created.id,
                  });
                }
              })
              .catch(warn("could not create the folder"));
          }}
        />
      )}
      {prompt?.kind === "bookmarkFolder" && (
        <TextPromptDialog
          title={prompt.tabs.length > 1 ? `Bookmark ${prompt.tabs.length} tabs` : "Bookmark tab"}
          fieldLabel="Folder name"
          description="Bookmarks are kept in a folder with this name in the bookmarks bar."
          value={prompt.value}
          error={null}
          onChange={(value) => setPrompt({ ...prompt, value })}
          onCancel={() => setPrompt(null)}
          onSubmit={(raw) => {
            const name = raw.trim().replace(/\s+/g, " ");
            const picked = prompt.tabs;
            setPrompt(null);
            if (!name) return;
            void bookmarkTabs(browser.bookmarks, name, picked).catch(warn("could not bookmark"));
          }}
        />
      )}
    </div>
  );
}

/**
 * The sidebar background's right-click menu (Zen's sidebar menu): close the
 * panel, or act on the whole list and the current pick.
 */
function SidebarMenu({
  menu,
  hasTabs,
  hasLinks,
  onDone,
  onCloseSidebar,
  onNewTab,
  onNewFolder,
  onReload,
  onDuplicate,
  onCopyLinks,
  onBookmark,
  onSelectAll,
  onReopen,
}: {
  menu: Extract<Menu, { kind: "sidebar" }>;
  /** Whether the selection has a tab to reload or duplicate. */
  hasTabs: boolean;
  /** Whether a selected tab has an address to copy or bookmark. */
  hasLinks: boolean;
  onDone: () => void;
  onCloseSidebar: () => void;
  onNewTab: () => void;
  onNewFolder: () => void;
  onReload: () => void;
  onDuplicate: () => void;
  onCopyLinks: () => void;
  onBookmark: () => void;
  onSelectAll: () => void;
  onReopen: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, menu.x, menu.y);
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  const separator = <div class="zs-hardware-menu-separator" role="separator" />;
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      data-testid="cd-sidebar-menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton icon={<path d="M6 6l12 12M18 6 6 18" />} onClick={act(onCloseSidebar)}>
        Close sidebar
      </MenuButton>
      {separator}
      <MenuButton icon={<path d="M12 5v14M5 12h14" />} onClick={act(onNewTab)}>
        New tab
      </MenuButton>
      <MenuButton
        icon={
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        }
        onClick={act(onNewFolder)}
      >
        New folder
      </MenuButton>
      {separator}
      <MenuButton
        icon={<path d="M20 12a8 8 0 1 1-2.34-5.66M20 3v5h-5" />}
        disabled={!hasTabs}
        onClick={act(onReload)}
      >
        Reload selected tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M9 9h11v11H9zM5 15H4V4h11v1" />}
        disabled={!hasTabs}
        onClick={act(onDuplicate)}
      >
        Duplicate selected tabs
      </MenuButton>
      <MenuButton
        icon={
          <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        }
        disabled={!hasLinks}
        onClick={act(onCopyLinks)}
      >
        Copy selected links
      </MenuButton>
      <MenuButton
        icon={<path d="M6 3h12v18l-6-4.5L6 21z" />}
        disabled={!hasLinks}
        onClick={act(onBookmark)}
      >
        Bookmark selected tabs
      </MenuButton>
      <MenuButton icon={<path d="M4 6h16M4 12h16M4 18h16" />} onClick={act(onSelectAll)}>
        Select all tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v5h5M12 8v4l2.5 1.5" />}
        onClick={act(onReopen)}
      >
        Reopen closed tab
      </MenuButton>
    </div>
  );
}

/** The folder's right-click menu, in the tab menu's own look. */
function FolderMenu({
  menu,
  tabs,
  onDone,
  onRename,
  onNewTab,
  onNewSubfolder,
  onMove,
  onSelectAll,
  onUnloadAll,
  onDeleteAll,
}: {
  menu: Extract<Menu, { kind: "folder" }>;
  tabs: readonly TabInfo[];
  onDone: () => void;
  onRename: (folder: OverlayFolderInfo) => void;
  onNewTab: (folder: OverlayFolderInfo) => void;
  /** Absent for a folder as deep as they go. */
  onNewSubfolder?: ((folder: OverlayFolderInfo) => void) | undefined;
  onMove: (folder: OverlayFolderInfo) => void;
  onSelectAll: (tabs: readonly TabInfo[]) => void;
  onUnloadAll: (tabs: readonly TabInfo[]) => void;
  onDeleteAll: (tabs: readonly TabInfo[]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, menu.x, menu.y);
  const { folder } = menu;
  const act = (run: () => unknown) => () => {
    onDone();
    void Promise.resolve(run()).catch(warn("menu action failed"));
  };
  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton icon={<path d="M12 5v14M5 12h14" />} onClick={act(() => onNewTab(folder))}>
        New tab in folder
      </MenuButton>
      <MenuButton
        icon={<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />}
        onClick={act(() => onRename(folder))}
      >
        Rename
      </MenuButton>
      <MenuButton
        icon={<path d="M3 6h6l2 2h10v10H3zM12 11v5M9.5 13.5h5" />}
        disabled={!onNewSubfolder}
        onClick={act(() => onNewSubfolder?.(folder))}
      >
        New subfolder
      </MenuButton>
      <MenuButton
        icon={<path d="M12 17v5M9 10V4h6v6l2 3H7l2-3z" />}
        onClick={act(() => onMove(folder))}
      >
        {folder.pinned === false ? "Move to pinned" : "Move to tabs"}
      </MenuButton>
      <MenuButton
        icon={<path d="M4 6h16M4 12h16M4 18h16" />}
        disabled={tabs.length === 0}
        onClick={act(() => onSelectAll(tabs))}
      >
        Select all in folder
      </MenuButton>
      <MenuButton
        icon={<path d="M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3" />}
        disabled={!tabs.some(isLoadedTab)}
        onClick={act(() => onUnloadAll(tabs))}
      >
        Unload all tabs
      </MenuButton>
      <div class="zs-hardware-menu-separator" role="separator" />
      <MenuButton
        icon={<path d="M6 6l12 12M18 6 6 18" />}
        disabled={tabs.length === 0}
        onClick={act(() => {
          if (
            !window.confirm(
              `Delete all ${tabs.length} ${tabs.length === 1 ? "tab" : "tabs"} in “${folder.name}”?`,
            )
          )
            return;
          onDeleteAll(tabs);
        })}
      >
        Delete all tabs
      </MenuButton>
      <MenuButton
        icon={<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
        onClick={act(() => {
          if (!window.confirm(`Delete folder “${folder.name}”? Everything in it is closed too.`))
            return;
          return sendExtensionMessage({ type: "deleteDeckFolder", id: folder.id });
        })}
      >
        Delete folder
      </MenuButton>
    </div>
  );
}

function MenuButton({
  icon,
  onClick,
  children,
  disabled,
}: {
  icon: ComponentChildren;
  onClick: () => void;
  children: ComponentChildren;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      class="zs-hardware-menu-item w-full"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        class="zen-icon size-[var(--zen-icon-md)] shrink-0"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        {icon}
      </svg>
      {children}
    </button>
  );
}

function Favicon({ tab }: { tab: TabInfo }) {
  // A saved icon that no longer loads falls back to Chrome's icon cache, then a letter.
  const [failed, setFailed] = useState(0);
  const sources = [tab.favIconUrl, chromeFaviconUrl(tab.url)].filter(
    (url, index, all) => url && all.indexOf(url) === index,
  );
  const src = sources[failed];
  return src ? (
    <img class="cd-favicon" src={src} alt="" onError={() => setFailed((count) => count + 1)} />
  ) : (
    <span class="cd-favicon cd-favicon-blank" aria-hidden="true">
      {(rowTitle(tab).replace(/^https?:\/\/(www\.)?/, "") || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function ClearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** A pin's hover button unloads it rather than closing it, so it wears the unload icon. */
/** Zen's minus: the tab leaves memory, its row stays. */
/** Lucide's "ungroup": two loose boxes. */
function UnsplitIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="10" height="7" rx="2" />
      <rect x="11" y="14" width="10" height="7" rx="2" />
    </svg>
  );
}

function UnloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg class="cd-favicon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

/** Rows slide out of the header and back in. Shut, they are not on the page. */
function FolderPanel({ open, children }: { open: boolean; children: () => ComponentChildren }) {
  const [present, setPresent] = useState(open);
  // Kept through the slide: Deck's list no longer has to be asked for them.
  const [slid, setSlid] = useState(open);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (open) {
      setPresent(true);
      if (still) setSlid(true);
      else requestAnimationFrame(() => requestAnimationFrame(() => setSlid(true)));
      return;
    }
    setSlid(false);
    if (still) {
      setPresent(false);
      return;
    }
    const timer = setTimeout(() => setPresent(false), FOLDER_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  if (!open && !present) return null;
  return (
    <div class="cd-folder-panel" data-open={(open && slid) || undefined}>
      <ul class="cd-list cd-folder-kids" inert={!open}>
        {children()}
      </ul>
    </div>
  );
}

/**
 * A folder of two sheets that tilt apart when it opens. Three dots stand for a tab
 * that is still in view while the folder is shut.
 */
function FolderIcon({ open, active }: { open: boolean; active: boolean }) {
  return (
    <svg
      class="cd-folder-icon"
      viewBox="0 0 28 28"
      data-open={open || undefined}
      data-active={(active && !open) || undefined}
      aria-hidden="true"
    >
      <path
        class="cd-folder-back"
        d="M6 9.5A3 3 0 0 1 9 6.5h3.2a2 2 0 0 1 1.3.5l1 .9a2 2 0 0 0 1.3.5H19a3 3 0 0 1 3 3V19a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z"
      />
      <rect class="cd-folder-front" x="6" y="10.5" width="16" height="11.5" rx="2.5" />
      <g class="cd-folder-dots">
        <circle cx="10.25" cy="16.25" r="1.2" />
        <circle cx="14" cy="16.25" r="1.2" />
        <circle cx="17.750" cy="16.25" r="1.2" />
      </g>
    </svg>
  );
}

function folderDepth(folders: readonly OverlayFolderInfo[], id: string | undefined): number {
  const folder = folders.find((row) => row.id === id);
  return folder ? 1 + folderDepth(folders, folder.parentId) : 0;
}
