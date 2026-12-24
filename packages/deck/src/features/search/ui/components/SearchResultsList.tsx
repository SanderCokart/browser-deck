import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import type { SearchItemGroup } from "../../model/ranking";
import { isCurrentTab, tabFolderKey } from "../../model/tab-folder-collapse";
import { TabFolderHeader } from "./TabFolderHeader";
import { TabSearchRow } from "./TabSearchRow";
import { entryTextClass, UNLOADED_CLASS } from "../lib/styles";
import { Led } from "@browser-deck/ui/primitives/Led";
import { useTabDrag, type TabDropTarget } from "../hooks/useTabDrag";
import {
  dropMark,
  dropPlan,
  dropRequests,
  type Dragged,
  type DropMark,
} from "../../../tab-list/model/drop";
import { tabSections } from "../../model/tab-sections";
import type { ExtensionRequest } from "../../../../shared/messaging/protocol";
import { DeckIcon } from "../../../icons/ui/DeckIcon";
import { DeckTabList, EssentialSlot, type RowLook } from "./DeckTabList";
import type { DisplaySettings } from "../../../settings/model/display-settings";
import { statusRowClass } from "../../../status/ui/traffic-light";
import { isTodoRowAction } from "../../../todos/ui/hooks/useRowDrag";
import {
  formatSpaceDisplayTitle,
  isEssentialTab,
  tabKey,
  type SearchItem,
  type SpaceInfo,
  type TabInfo,
  type TabTimer,
  type TabTodo,
  type TrafficLight,
  type TabKey,
} from "../../../../shared/types";
import { tabListId } from "../../model/list-multi-select";
import { cn } from "@browser-deck/ui/cn";

export interface SearchResultsListProps {
  groups: SearchItemGroup[];
  /** Position of each item in the flat result list, for selection and refs. */
  itemIndices: Map<SearchItem, number>;
  selectedIndex: number;
  /** True while another overlay column owns the keyboard, so no result row looks selected. */
  navigateForge: boolean;
  displaySettings: DisplaySettings;
  /** Folders whose rows are folded away, by `tabFolderKey`; empty while a query is active. */
  collapsedFolders: ReadonlySet<string>;
  onToggleFolder: (key: string) => void;
  timers: Map<TabKey, TabTimer>;
  todos: Map<TabKey, TabTodo>;
  statuses: Map<TabKey, TrafficLight>;
  timerTabId: TabKey | null;
  /** The tab whose status menu is open, if any. */
  statusMenuTabId: TabKey | null;
  registerOption: (index: number, element: HTMLLIElement | null) => void;
  onActivate: (item: SearchItem) => void;
  onSelect?: (index: number) => void;
  /** When false, a row click selects only. Enter still activates. Default true. */
  clickOpensTab?: boolean;
  /** Ctrl/Shift pick set; a false return means the click was pick-only. */
  pickedIds?: ReadonlySet<string>;
  onListClick?: (tab: TabInfo, event: MouseEvent) => boolean;
  /**
   * Deck owns the tabs: rows and essentials can be dragged, as in the side
   * panel. A picked row brings its whole pick, in list order.
   */
  onMoveTabs?: (requests: ExtensionRequest[]) => void;
  /** How many more essentials fit. */
  essentialRoom?: number;
  /** Essentials cannot be put in order; a dropped tab goes last. */
  essentialsLast?: boolean | undefined;
  /** The side panel's look: no numbered headings. */
  sidebarLayout?: boolean;
  /**
   * Nothing is typed: with `sidebarLayout` the whole list is the side panel's.
   * While searching, the results keep their own order and rows only go to the
   * essentials.
   */
  browsing?: boolean;
  /** While browsing, every row is in the active space, so none names it. */
  oneSpace?: boolean | undefined;
  /** The right end of the space's name row: collapse all, the tab count. */
  headTools?: ComponentChildren;
  onOpenTab?: (tab: TabInfo) => void;
  onCloseTab?: (tab: TabInfo) => void;
  onContextMenu: (tab: TabInfo, event: MouseEvent) => void;
  /** Absent where spaces have no menu. */
  onSpaceContextMenu?: ((space: SpaceInfo, event: MouseEvent) => void) | undefined;
  /** Absent where spaces cannot be added. */
  onNewSpace?: (() => void) | undefined;
  onFolderContextMenu?: (folder: { id: string; name: string }, event: MouseEvent) => void;
  onToggleTodo: (tabId: TabKey) => void;
  onToggleTimerForm: (tabId: TabKey) => void;
  onOpenTimerPopup: (tabId: TabKey) => void;
  onSetTimer: (tabId: TabKey, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer: (tabId: TabKey) => void;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
}

/** Numbered by CSS counter (the list resets it), so no header text changes. */
const sectionHeaderClass = "zs-section-label";

/** Renders the (possibly folder-nested) tab and space results. */
export function SearchResultsList(props: SearchResultsListProps) {
  const { groups, onMoveTabs, pickedIds, essentialRoom = 0, itemIndices } = props;
  const asSidebar = props.sidebarLayout === true && props.browsing === true;
  const sections = tabSections(groups);
  const asDragged = (id: string, ids: ReadonlySet<string>): Dragged => ({
    kind: "tab",
    id,
    ids: [...ids],
  });
  const { drag, target, start } = useTabDrag({
    accepts: ({ id, dragged }, place) =>
      place.kind === "space" || dropPlan(sections, asDragged(id, dragged), place) !== null,
    onDrop: ({ id, dragged }, place) => {
      if (place.kind === "space") {
        const { spaceId } = place;
        onMoveTabs?.([{ type: "moveDeckTabsToSpace", ids: [...dragged], spaceId }]);
        return;
      }
      const plan = dropPlan(sections, asDragged(id, dragged), place);
      if (plan) onMoveTabs?.(dropRequests(plan, [...dragged]));
    },
  });

  const startDrag = (tab: TabInfo, listbox: Element) => {
    const isPick = pickedIds !== undefined && pickedIds.size > 1 && pickedIds.has(tabListId(tab));
    const dragged = isPick
      ? [...itemIndices.keys()].flatMap((item) =>
          item.kind === "tab" && item.data.domId && pickedIds.has(tabListId(item.data))
            ? [item.data]
            : [],
        )
      : [tab];
    const added = dragged.filter((item) => !isEssentialTab(item)).length;
    start({
      listbox,
      id: tab.domId!,
      dragged: new Set(dragged.map((item) => item.domId!)),
      essentials: added <= essentialRoom && !(props.essentialsLast === true && added === 0),
      essentialsLast: props.essentialsLast === true,
      list: asSidebar,
    });
  };

  const essentialIds = new Set(sections.essentials.map((tab) => tab.domId));
  const slotLabel =
    drag && [...drag.dragged].every((id) => essentialIds.has(id))
      ? "Drop to move here"
      : "Drop to add to essentials";
  const listProps: ListProps = {
    ...props,
    dropTarget: target,
    slotLabel,
    ...(onMoveTabs ? { startDrag } : {}),
  };

  if (asSidebar) {
    const mark =
      drag && target && target.kind !== "space"
        ? dropMark(sections, asDragged(drag.id, drag.dragged), target)
        : undefined;
    const itemOf = new Map([...groups.flatMap(itemsIn)].map((item) => [item.data, item] as const));
    return (
      <DeckTabList
        sections={sections}
        target={target}
        mark={mark}
        dragging={drag !== undefined}
        slotLabel={slotLabel}
        headTools={props.headTools}
        onNewSpace={props.onNewSpace}
        renderRow={(data, look) => renderItem(listProps, itemOf.get(data)!, true, look, mark)}
        renderFolder={({ group }) => renderGroups(listProps, [group], 0, false, mark)}
      />
    );
  }

  return (
    <>
      {target?.kind === "essentials" && sections.essentials.length === 0 && (
        <li class="zs-essential-drop min-w-0" data-testid="zen-essential-section">
          <ul class="zs-essential-grid">
            <EssentialSlot label={slotLabel} />
          </ul>
        </li>
      )}
      {renderGroups(listProps, groups, 0)}
    </>
  );
}

/** Every item of a group, its sub-folders included. */
function itemsIn(group: SearchItemGroup): SearchItem[] {
  return [...group.items, ...group.children.flatMap(itemsIn)];
}

type ListProps = SearchResultsListProps & {
  dropTarget?: TabDropTarget;
  /** What the open slot among the essentials says. */
  slotLabel: string;
  startDrag?: (tab: TabInfo, listbox: Element) => void;
};

function isEssentialItem(item: SearchItem): boolean {
  return item.kind === "tab" && isEssentialTab(item.data);
}

function renderGroups(
  props: ListProps,
  groups: SearchItemGroup[],
  level: number,
  /** A closed panel is drawing this group, so it must not repeat the current-tab row. */
  suppressKeep = false,
  mark?: DropMark,
) {
  const plain = props.sidebarLayout === true;
  return groups.map((group, groupIndex) => {
    if (group.folderId === undefined) {
      const spaces = group.items.filter((item) => item.kind === "space");
      const essentialTabs = group.items.filter(isEssentialItem);
      const slot = props.dropTarget?.kind === "essentials" ? props.dropTarget : undefined;
      const tiles = essentialTabs.map((item) => renderItem(props, item));
      if (slot) {
        const at = essentialTabs.findIndex(
          (item) => item.kind === "tab" && item.data.domId === slot.beforeId,
        );
        tiles.splice(
          slot.beforeId && at !== -1 ? at : tiles.length,
          0,
          <EssentialSlot key="slot" label={props.slotLabel} beforeId={slot.beforeId} />,
        );
      }
      const tabs = group.items.filter((item) => item.kind === "tab" && !isEssentialTab(item.data));

      return (
        <section key={`ungrouped-${level}-${groupIndex}`} class="contents">
          {spaces.length > 0 && (
            <li class="min-w-0" data-testid="zen-space-section">
              {!plain && <div class={sectionHeaderClass}>Spaces</div>}
              <ul
                class="m-0 grid list-none grid-cols-3 gap-[var(--zen-space-gap)] p-0"
                data-testid="zen-space-grid"
              >
                {spaces.map((item) => renderItem(props, item))}
              </ul>
            </li>
          )}
          {essentialTabs.length > 0 && (
            <li
              class={cn("min-w-0", slot && "zs-essential-drop")}
              data-testid="zen-essential-section"
            >
              {!plain && <div class={sectionHeaderClass}>Essential tabs</div>}
              <ul class="zs-essential-grid" data-testid="zen-essential-grid">
                {tiles}
              </ul>
            </li>
          )}
          {tabs.length > 0 && (
            <li class="min-w-0">
              {/* Under folders, a bare list would read as part of the folder above it. */}
              {!plain && level === 0 && groups.some((other) => other.folderId !== undefined) && (
                <div class={sectionHeaderClass} data-testid="zen-ungrouped-heading">
                  Tabs
                </div>
              )}
              <ul
                class="m-0 flex list-none flex-col gap-[var(--zen-tab-gap)] p-0"
                data-testid="zen-tab-list"
              >
                {tabs.map((item) => renderItem(props, item))}
              </ul>
            </li>
          )}
        </section>
      );
    }

    const count = countTabs(group);
    const folderKey = tabFolderKey(group.folderId);
    const open = !props.collapsedFolders.has(folderKey);
    const showCurrent =
      !open && !suppressKeep && folderContainsCurrent(group) ? currentBranch(group) : undefined;

    return (
      <li
        key={`${group.folderId}-${level}-${groupIndex}`}
        class={cn(
          "zs-acc min-w-0",
          // A sub-folder follows its siblings by the folder gap; top-level sections are
          // spaced by the list's own section gap.
          level > 0 && "zs-subfolder mt-[var(--zen-folder-gap)]",
        )}
        data-testid="zen-folder-section"
        data-folder-id={group.folderId}
        data-drop-into={(mark?.at === "into" && mark.id === group.folderId) || undefined}
        data-drop={mark?.at === "folder" && mark.id === group.folderId ? mark.edge : undefined}
        data-open={open || undefined}
      >
        <TabFolderHeader
          open={open}
          plain={plain}
          sub={level > 0}
          dim={level > 1}
          count={count}
          onToggle={() => props.onToggleFolder(folderKey)}
          onContextMenu={
            props.onFolderContextMenu
              ? (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  props.onFolderContextMenu?.(
                    {
                      id: group.folderId!,
                      name: group.folderName ?? "Folder",
                    },
                    event,
                  );
                }
              : undefined
          }
        >
          {group.folderName}
        </TabFolderHeader>
        {showCurrent && (
          <ul class="zs-tree-kids m-0 flex list-none flex-col gap-[var(--zen-tab-gap)]">
            {showCurrent.items.map((item) => renderItem(props, item))}
            {renderGroups(props, showCurrent.children, level + 1, false, mark)}
          </ul>
        )}
        {/* Stays mounted, like an issue folder, so the height can ease shut. */}
        <div class="zs-acc-panel" role="region" aria-hidden={!open}>
          <div class="zs-acc-clip" inert={!open}>
            <ul class="zs-tree-kids m-0 flex list-none flex-col gap-[var(--zen-tab-gap)]">
              {(showCurrent ? group.items.filter((item) => !isCurrentTab(item)) : group.items).map(
                (item) => renderItem(props, item, open),
              )}
              {renderGroups(props, group.children, level + 1, !open, mark)}
            </ul>
          </div>
        </div>
      </li>
    );
  });
}

/** The current tab, and the sub-folders that lead to it. Everything else stays folded. */
function currentBranch(group: SearchItemGroup): {
  items: SearchItem[];
  children: SearchItemGroup[];
} {
  return {
    items: group.items.filter(isCurrentTab),
    children: group.children.filter(folderContainsCurrent),
  };
}

function folderContainsCurrent(group: SearchItemGroup): boolean {
  return group.items.some(isCurrentTab) || group.children.some(folderContainsCurrent);
}

/** Every tab in a folder, sub-folders included. */
function countTabs(group: SearchItemGroup): number {
  return group.items.length + group.children.reduce((sum, child) => sum + countTabs(child), 0);
}

function itemKey(item: SearchItem): string {
  if (item.kind === "space") {
    return `space:${item.data.id}`;
  }
  return `tab:${item.data.id ?? "none"}:${item.data.domId ?? item.data.url}`;
}

function renderItem(
  props: ListProps,
  item: SearchItem,
  interactive = true,
  look: RowLook = "row",
  mark?: DropMark,
) {
  return (
    <SearchResultRow
      key={itemKey(item)}
      props={props}
      item={item}
      interactive={interactive}
      look={look}
      mark={mark}
    />
  );
}

function SearchResultRow({
  props,
  item,
  interactive,
  look,
  mark,
}: {
  props: ListProps;
  item: SearchItem;
  interactive: boolean;
  look: RowLook;
  mark?: DropMark;
}) {
  const {
    itemIndices,
    selectedIndex,
    navigateForge,
    timers,
    todos,
    timerTabId,
    registerOption,
    onActivate,
    onSelect,
    clickOpensTab = true,
    pickedIds,
    onListClick,
    onOpenTab,
    onCloseTab,
    onContextMenu,
    onToggleTodo,
    onToggleTimerForm,
    onOpenTimerPopup,
    onSetTimer,
    onClearTimer,
    statuses,
    statusMenuTabId,
    onOpenStatusMenu,
    startDrag,
    sidebarLayout,
  } = props;

  const index = itemIndices.get(item) ?? -1;
  const selected = interactive && index >= 0 && !navigateForge && selectedIndex === index;
  const picked = item.kind === "tab" && (pickedIds?.has(tabListId(item.data)) ?? false);
  const tabId = item.kind === "tab" ? tabKey(item.data) : undefined;
  const live = item.kind === "tab" && item.data.id != null;
  const light = tabId === undefined ? undefined : statuses.get(tabId);
  const essential = isEssentialItem(item);
  const current = item.kind === "tab" && item.data.active === true;
  const deckId = item.kind === "tab" ? item.data.domId || undefined : undefined;
  const rowRef = useRef<HTMLLIElement | null>(null);
  const isIcon = look === "tile" || look === "space";
  const rowClass = cn(
    "zen-search-row zs-row flex min-w-0 cursor-pointer",
    look === "tile" && "zs-essential-tile",
    look === "space" && "zs-space-icon",
    item.kind === "space" || isIcon ? "items-center" : "items-start",
    item.kind === "space"
      ? "[--zen-row-pad-y:var(--zen-space-pad)]"
      : isEssentialTab(item.data)
        ? "[--zen-row-pad-y:var(--zen-essential-pad)]"
        : "[--zen-row-pad-y:var(--zen-tab-pad)]",
    !isIcon && "rounded-[var(--zen-radius)] px-[var(--zen-row-pad)]",
    item.kind === "space" &&
      !isIcon &&
      "min-h-[calc(var(--zen-row-height)*1.1)] justify-center gap-[var(--zen-space-2)] text-center",
    // The current tab's ring is a shadow too, so it takes the place of these.
    essential && !current && !isIcon && "shadow-[inset_0_0_0_1px_var(--zs-hair)]",
    item.kind === "tab" && !live && "opacity-60",
    item.kind === "space" && item.data.isActive && !isIcon
      ? "bg-[var(--zs-key)] shadow-[var(--zs-key-shadow)]"
      : statusRowClass(light, selected || picked),
    picked && !current && "ring-1 ring-inset ring-[var(--zs-hair)]",
  );

  const skipClick = useRef(false);

  const onRowClick = (event: MouseEvent) => {
    if (skipClick.current) {
      skipClick.current = false;
      event.preventDefault();
      return;
    }
    if (isTodoRowAction(event.target)) return;
    if (onListClick && item.kind === "tab") {
      const activate = onListClick(item.data, event);
      if (!activate) {
        event.preventDefault();
        onSelect?.(index);
        return;
      }
    }
    if (!clickOpensTab && item.kind === "tab") {
      onSelect?.(index);
      return;
    }
    onActivate(item);
  };

  const onRowPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || isTodoRowAction(event.target)) return;
    if (onListClick && item.kind === "tab" && (event.ctrlKey || event.metaKey || event.shiftKey)) {
      skipClick.current = true;
      event.preventDefault();
      onListClick(item.data, event);
      onSelect?.(index);
    }
  };

  const body =
    look === "space" && item.kind === "space" ? (
      <SpaceIcon space={item.data} named={selected} />
    ) : look === "tile" && item.kind === "tab" ? (
      <TileIcon tab={item.data} isTodo={tabId !== undefined && todos.has(tabId)} />
    ) : item.kind === "space" ? (
      <>
        <span class="flex size-[var(--zen-icon-lg)] shrink-0 items-center justify-center text-[length:var(--zen-text-base)] leading-none">
          <DeckIcon
            icon={item.data.icon?.trim() || "◆"}
            class="size-[var(--zen-icon-md)]"
            fallback="◆"
          />
        </span>
        <span class={cn("zs-row-title", entryTextClass(props.displaySettings.truncateTabTitles))}>
          {formatSpaceDisplayTitle(item.data)}
        </span>
      </>
    ) : (
      <TabSearchRow
        tab={item.data}
        showPin={sidebarLayout !== true}
        showSpace={!(props.oneSpace === true && props.browsing === true)}
        timer={timers.get(tabId ?? -1)}
        isTodo={tabId !== undefined && todos.has(tabId)}
        displaySettings={props.displaySettings}
        light={light}
        statusMenuOpen={tabId !== undefined && statusMenuTabId === tabId}
        onOpenStatusMenu={onOpenStatusMenu}
        timerOpen={timerTabId !== null && timerTabId === tabId}
        truncate={props.displaySettings.truncateTabTitles}
        displayTitle={
          isEssentialTab(item.data) ? item.data.customLabel?.trim() || item.data.title : undefined
        }
        onToggleTodo={onToggleTodo}
        onToggleTimer={onToggleTimerForm}
        onOpenTimerPopup={onOpenTimerPopup}
        onSetTimer={onSetTimer}
        onClearTimer={onClearTimer}
        onOpenTab={onOpenTab}
        onCloseTab={onCloseTab}
      />
    );

  const rowProps = {
    "data-testid": "zen-search-item",
    "data-selected": selected ? ("true" as const) : undefined,
    "data-picked": picked ? ("true" as const) : undefined,
    "data-current": current ? ("true" as const) : undefined,
    "aria-current": current ? ("true" as const) : undefined,
    "data-timer-open":
      item.kind === "tab" && timerTabId !== null && timerTabId === tabId
        ? ("true" as const)
        : undefined,
    "data-live": item.kind === "tab" ? (live ? "true" : "false") : undefined,
    "data-essential": essential ? ("true" as const) : undefined,
    "data-deck-id": deckId,
    "data-loose": look === "loose" ? "" : undefined,
    "data-drop": mark?.at === "row" && mark.id === deckId ? mark.edge : undefined,
    "data-space-id": look === "space" && item.kind === "space" ? item.data.id : undefined,
    "data-active-space":
      look === "space" && item.kind === "space" && item.data.isActive ? "" : undefined,
    "data-hot":
      look === "space" &&
      item.kind === "space" &&
      props.dropTarget?.kind === "space" &&
      props.dropTarget.spaceId === item.data.id
        ? ""
        : undefined,
    title: isIcon ? iconTitle(item) : undefined,
    "aria-label": isIcon ? iconTitle(item) : undefined,
    "data-status-light": light,
    "data-gap-pad": "",
    role: "option" as const,
    "aria-selected": selected,
    onContextMenu: (event: MouseEvent) => {
      if (item.kind === "tab") onContextMenu(item.data, event);
      else props.onSpaceContextMenu?.(item.data, event);
    },
    onClick: onRowClick,
    onPointerDown: onRowPointerDown,
  };

  const setRef = (element: HTMLLIElement | null) => {
    rowRef.current = element;
    if (interactive && index >= 0) registerOption(index, element);
  };

  return (
    <li
      {...rowProps}
      class={rowClass}
      ref={setRef}
      draggable={(startDrag !== undefined && deckId !== undefined) || undefined}
      onDragStart={(event: DragEvent) => {
        const row = rowRef.current;
        const listbox = row?.closest("[role='listbox']");
        if (!row || !listbox || !startDrag || item.kind !== "tab" || !deckId) return;
        event.dataTransfer?.setData("text/plain", item.data.url);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        // The browser takes its picture of the row right after this: lit.
        row.dataset.lifted = "";
        setTimeout(() => delete row.dataset.lifted, 0);
        startDrag(item.data, listbox);
      }}
    >
      {body}
    </li>
  );
}

/** An icon has no room for its name, so it is a tooltip. */
function iconTitle(item: SearchItem): string {
  return item.kind === "space"
    ? formatSpaceDisplayTitle(item.data)
    : item.data.customLabel?.trim() || item.data.title;
}

/** A space at the foot of the list; the arrow keys also spell out its name. */
function SpaceIcon({ space, named }: { space: SpaceInfo; named: boolean }) {
  return (
    <>
      {space.icon?.trim() ? (
        <span>
          <DeckIcon
            icon={space.icon}
            class="block size-[var(--zen-icon-md)]"
            fallback={<span class="zs-space-dot block" />}
          />
        </span>
      ) : (
        <span class="zs-space-dot" />
      )}
      {named && <span class="truncate">{formatSpaceDisplayTitle(space)}</span>}
    </>
  );
}

function TileIcon({ tab, isTodo }: { tab: TabInfo; isTodo: boolean }) {
  const label = tab.customLabel?.trim() || tab.title;
  return (
    <span class={cn("contents", tab.loaded === false && UNLOADED_CLASS)}>
      {tab.favIconUrl ? (
        <img src={tab.favIconUrl} alt="" draggable={false} />
      ) : (
        <span aria-hidden="true">{label.slice(0, 1).toUpperCase()}</span>
      )}
      {isTodo && <Led on class="zs-todo-dot" />}
    </span>
  );
}
