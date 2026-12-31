import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import { cn } from "@browser-deck/ui/cn";
import type { DropMark } from "../../../tab-list/model/drop";
import type { DropMark as TreeDropMark } from "../../../tab-list/model/tree-drop";
import type { SidebarFolder, SidebarItem, SidebarTree } from "../../../tab-list/model/tree";
import { useRowGlide } from "../../../tab-list/ui/useRowGlide";
import type { SpaceInfo, TabInfo } from "../../../../shared/types";
import type { TabDropTarget } from "../hooks/useTabDrag";

/**
 * How a result is drawn: a row, a row tabs can be dropped beside, an
 * essential's tile, or a space's icon.
 */
export type RowLook = "row" | "loose" | "tile" | "space";

/** Where the dragged tab would sit among the essentials. */
export function EssentialSlot({
  label,
  beforeId,
  icon = false,
}: {
  label: string;
  beforeId?: string;
  /** Among tiles there is only room for a plus. */
  icon?: boolean;
}) {
  return (
    <li
      class={cn("zs-drop-slot", icon && "zs-essential-tile")}
      data-hot=""
      data-before={beforeId}
      data-testid="zen-essential-slot"
      role="presentation"
      title={label}
    >
      {icon ? (
        <svg class="zen-icon size-[var(--zen-icon-md)]" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      ) : (
        label
      )}
    </li>
  );
}

const listClass = "m-0 flex list-none flex-col gap-[var(--zen-tab-gap)] p-0";

/**
 * The tab list as the side panel has it: essentials as tiles, the space's name,
 * its pins, the divider, normal tabs, folders among both, and the spaces as icons at
 * the foot. No headings: the place says what a tab is.
 */
export function DeckTabList({
  tree,
  spaces,
  target,
  mark,
  dragging,
  slotLabel,
  headTools,
  onNewSpace,
  renderRow,
  renderFolder,
}: {
  tree: SidebarTree;
  /** Empty where the list has no space switcher. */
  spaces: SpaceInfo[];
  target?: TabDropTarget;
  mark?: DropMark | TreeDropMark | undefined;
  dragging: boolean;
  slotLabel: string;
  headTools?: ComponentChildren;
  /** Absent where spaces cannot be added. */
  onNewSpace?: (() => void) | undefined;
  renderRow: (data: TabInfo | SpaceInfo, look: RowLook) => ComponentChildren;
  renderFolder: (folder: SidebarFolder) => ComponentChildren;
}) {
  const { essentials, pinned, normal } = tree;
  const rows = useRef<HTMLDivElement>(null);
  useRowGlide(
    rows,
    "[data-deck-id]:not([data-essential]), [data-folder-head]",
    (row) => row.dataset.deckId ?? row.dataset.folderHead,
  );

  const slot = target?.kind === "essentials" ? target : undefined;
  const tiles = essentials.map((tab) => renderRow(tab, "tile"));
  if (slot) {
    const at = essentials.findIndex((tab) => tab.domId === slot.beforeId);
    tiles.splice(
      slot.beforeId && at !== -1 ? at : tiles.length,
      0,
      <EssentialSlot
        key="slot"
        label={slotLabel}
        beforeId={slot.beforeId}
        icon={essentials.length > 0}
      />,
    );
  }
  const space = spaces.find((candidate) => candidate.isActive);
  const hasNormal = normal.length > 0;
  const list = (items: readonly SidebarItem[]) =>
    items.map((item) => (item.kind === "tab" ? renderRow(item.tab, "loose") : renderFolder(item)));

  return (
    <li class="zs-deck-list" data-testid="zen-deck-list">
      <div ref={rows} class="zs-deck-rows zen-scroll">
        {tiles.length > 0 && (
          <ul class="zs-essential-tiles" data-testid="zen-essential-grid">
            {tiles}
          </ul>
        )}
        <div class="zs-space-name" data-space-name="" data-drop={mark?.at === "name" || undefined}>
          <span class="min-w-0 flex-1 truncate">{space?.name || "Tabs"}</span>
          {headTools}
        </div>
        {pinned.length > 0 && (
          <ul class={listClass} data-testid="zen-pinned-list">
            {list(pinned)}
          </ul>
        )}
        {hasNormal && (
          <div
            class="zs-pin-divider"
            data-testid="zen-pin-divider"
            data-normal-start=""
            role="separator"
            aria-label="Pinned above, tabs below"
          />
        )}
        {normal.length > 0 && (
          <ul class={listClass} data-testid="zen-tab-list">
            {list(normal)}
          </ul>
        )}
        {/* With no normal tab there is no row to drop beside. */}
        {dragging && !hasNormal && (
          <div
            class="zs-drop-slot"
            data-testid="zen-loose-slot"
            data-normal-start=""
            data-hot={mark?.at === "newTab" || undefined}
          >
            Drop to unpin
          </div>
        )}
      </div>
      {spaces.length > 0 && (
        <ul class="zs-space-bar" data-space-bar="" data-testid="zen-space-bar" aria-label="Spaces">
          {spaces.map((item) => renderRow(item, "space"))}
          {onNewSpace && (
            <li class="zs-space-add" role="presentation">
              <button
                type="button"
                title="New space"
                aria-label="New space"
                data-testid="zen-space-add"
                onClick={onNewSpace}
              >
                <svg
                  class="zen-icon size-[var(--zen-icon-md)]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
