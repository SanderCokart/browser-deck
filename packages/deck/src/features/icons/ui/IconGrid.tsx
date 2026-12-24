import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { cn } from "@browser-deck/ui/cn";

export interface GridIcon {
  /** What is stored when it is picked. */
  ref: string;
  name: string;
  draw: () => ComponentChildren;
}

const CELL_PX = 36;
const SPARE_ROWS = 3;

/** How many cells fit, following the panel's size. */
function useGridSize(box: { current: HTMLDivElement | null }) {
  const [size, setSize] = useState({ columns: 8, height: 252 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      // Nothing is laid out in tests.
      if (width > 0) setSize({ columns: Math.max(1, Math.floor(width / CELL_PX)), height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);
  return size;
}

/**
 * A grid of thousands of icons that only draws the rows in view. Focus stays in
 * the search field, which moves `active` through `onColumns`' row length.
 */
export function IconGrid({
  id,
  icons,
  value,
  active,
  onColumns,
  onPick,
}: {
  id: string;
  icons: readonly GridIcon[];
  value: string | undefined;
  /** The cell the arrow keys are on, or -1. */
  active: number;
  onColumns: (columns: number) => void;
  onPick: (icon: GridIcon) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { columns, height } = useGridSize(box);
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => onColumns(columns), [columns, onColumns]);

  // A new search starts at the top.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
    setScrollTop(0);
  }, [icons]);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element || active < 0) return;
    const top = Math.floor(active / columns) * CELL_PX;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + CELL_PX > element.scrollTop + height) {
      element.scrollTop = top + CELL_PX - height;
    }
  }, [active, columns, height]);

  const firstRow = Math.max(0, Math.floor(scrollTop / CELL_PX) - SPARE_ROWS);
  const lastRow = Math.ceil((scrollTop + height) / CELL_PX) + SPARE_ROWS;
  const first = firstRow * columns;

  return (
    <div
      ref={box}
      id={id}
      role="listbox"
      aria-label="Icons"
      class="zen-scroll h-[252px] overflow-x-hidden overflow-y-auto"
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <div class="relative" style={{ height: `${Math.ceil(icons.length / columns) * CELL_PX}px` }}>
        {icons.slice(first, lastRow * columns).map((icon, offset) => {
          const index = first + offset;
          return (
            <button
              key={icon.ref}
              id={`${id}-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              title={icon.name}
              aria-label={icon.name}
              aria-selected={icon.ref === value}
              aria-posinset={index + 1}
              aria-setsize={icons.length}
              data-testid={`zen-icon-${icon.ref}`}
              class={cn(
                "absolute flex cursor-pointer items-center justify-center rounded-[var(--zs-r-seg)] border-0 bg-transparent p-0 text-[20px] leading-none text-[var(--zs-ink-1)]",
                "hover:bg-[var(--zs-card-hi)]",
                icon.ref === value && "bg-[var(--zs-card-hi)] shadow-[var(--zs-key-shadow)]",
                index === active && "outline-2 -outline-offset-2 outline-[var(--zs-red)]",
              )}
              style={{
                width: `${100 / columns}%`,
                height: `${CELL_PX}px`,
                left: `${((index % columns) * 100) / columns}%`,
                top: `${Math.floor(index / columns) * CELL_PX}px`,
              }}
              onClick={() => onPick(icon)}
            >
              {icon.draw()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
