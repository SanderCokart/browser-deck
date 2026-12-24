import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import { cn } from "@browser-deck/ui/cn";
import type { DropMark } from "../../../tab-list/model/drop";
import { useRowGlide } from "../../../tab-list/ui/useRowGlide";
import type { SpaceInfo, TabInfo } from "../../../../shared/types";
import type { TabFolder, TabSections } from "../../model/tab-sections";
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
 * its pins and pinned folders, the divider, normal folders and tabs, and the
 * spaces as icons at the foot. No headings: the place says what a tab is.
 */
export function DeckTabList({
  sections,
  target,
  mark,
  dragging,
  slotLabel,
  headTools,
  onNewSpace,
  renderRow,
  renderFolder,
}: {
  sections: TabSections;
  target?: TabDropTarget;
  mark?: DropMark;
  dragging: boolean;
  slotLabel: string;
  headTools?: ComponentChildren;
  /** Absent where spaces cannot be added. */
  onNewSpace?: (() => void) | undefined;
  renderRow: (data: TabInfo | SpaceInfo, look: RowLook) => ComponentChildren;
  renderFolder: (folder: TabFolder) => ComponentChildren;
}) {
  const { essentials, pinned, pinnedFolders, normalFolders, normal, spaces } = sections;
  const rows = useRef<HTMLDivElement>(null);
  useRowGlide(rows, "[data-deck-id]:not([data-essential])", (row) => row.dataset.deckId);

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
  const hasNormal = normal.length > 0 || normalFolders.length > 0;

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
            {pinned.map((tab) => renderRow(tab, "loose"))}
          </ul>
        )}
        {pinnedFolders.length > 0 && (
          <ul class={listClass}>{pinnedFolders.map((folder) => renderFolder(folder))}</ul>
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
        {normalFolders.length > 0 && (
          <ul class={listClass}>{normalFolders.map((folder) => renderFolder(folder))}</ul>
        )}
        {normal.length > 0 && (
          <ul class={listClass} data-testid="zen-tab-list">
            {normal.map((tab) => renderRow(tab, "loose"))}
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
