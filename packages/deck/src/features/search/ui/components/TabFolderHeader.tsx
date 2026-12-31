import type { ComponentChildren } from "preact";
import { cn } from "@browser-deck/ui/cn";
import { useSound } from "@browser-deck/ui/sound/SoundContext";

const chevronClass = "zen-icon h-[calc(var(--zen-icon-sm)*0.85)] w-[calc(var(--zen-icon-sm)*0.85)]";

const PRESS_ENDS = ["mouseup", "drop", "dragend"] as const;

/**
 * Gives focus back to where it is now once the mouse is let go. Not sooner: moving
 * focus while the button is down makes the browser give up on the drag.
 */
function returnFocusAfterPress(): void {
  const before = document.activeElement;
  const restore = () => {
    for (const type of PRESS_ENDS) document.removeEventListener(type, restore, true);
    if (before instanceof HTMLElement && before.isConnected) before.focus();
  };
  for (const type of PRESS_ENDS) document.addEventListener(type, restore, true);
}

/**
 * The heading of a tab folder: the forge tree's slim chevron key, then the name,
 * a hairline and the count of tabs inside. It is a button; the mouse-down does not
 * take focus, so the search box keeps it and the arrow keys keep working.
 */
export function TabFolderHeader({
  open,
  plain = false,
  sub,
  dim,
  count,
  onToggle,
  onContextMenu,
  onDragStart,
  folderId,
  rowsBelow = false,
  children,
}: {
  open: boolean;
  /** The side panel's look: a folder icon and the name, no number or line. */
  plain?: boolean;
  /** A sub-folder: no section number. */
  sub: boolean;
  dim?: boolean;
  count: number;
  onToggle: () => void;
  onContextMenu?: (event: MouseEvent) => void;
  /** The folder can be dragged by its heading. */
  onDragStart?: ((event: DragEvent) => void) | undefined;
  folderId?: string | undefined;
  /** Open, with rows: a drop right under the heading is inside it. */
  rowsBelow?: boolean;
  children: ComponentChildren;
}) {
  const { play } = useSound();

  return (
    <button
      type="button"
      class={cn(
        plain ? "zs-folder-row" : "zs-section-label",
        "zs-folder-header",
        dim && "opacity-80",
      )}
      data-sub={sub || undefined}
      data-testid="zen-folder-group"
      aria-expanded={open}
      data-folder-head={folderId}
      data-rows-below={rowsBelow || undefined}
      draggable={onDragStart !== undefined || undefined}
      onDragStart={onDragStart}
      onMouseDown={(event) => {
        // Refusing the mouse-down keeps focus in the search box, but would refuse the
        // drag that starts with it too.
        if (onDragStart) returnFocusAfterPress();
        else event.preventDefault();
      }}
      onContextMenu={onContextMenu}
      onClick={(event) => {
        event.stopPropagation();
        play("tick");
        onToggle();
      }}
    >
      {plain ? (
        <svg class="zen-icon size-[var(--zen-icon-md)]" viewBox="0 0 24 24" aria-hidden="true">
          <path d={open ? "M3 7h6l2 2h10v9H3zM3 11h18" : "M3 6h6l2 2h10v10H3z"} />
        </svg>
      ) : (
        <span class="zs-tree-toggle zs-folder-toggle" aria-hidden="true">
          <svg class={chevronClass} viewBox="0 0 24 24">
            <path d={open ? "m7 10 5 5 5-5" : "m10 7 5 5-5 5"} />
          </svg>
        </span>
      )}
      {children}
      {(!plain || !open) && <span class="zs-section-count zs-digits">{count}</span>}
    </button>
  );
}
