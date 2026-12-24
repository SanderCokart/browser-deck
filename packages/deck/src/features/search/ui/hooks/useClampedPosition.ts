import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";

/** Between the pointer and a popup above it. */
const GAP = 4;

/**
 * Where to place a fixed popup opened at `x`/`y`: the pointer position, shifted
 * left when the popup would overflow the viewport. Without room below it opens
 * above the pointer, so no item is under it to be pressed by accident.
 */
export function useClampedPosition(ref: RefObject<HTMLElement>, x: number, y: number) {
  const [position, setPosition] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const { width = 0, height = 0 } = ref.current?.getBoundingClientRect() ?? {};
    const lowest = Math.max(0, window.innerHeight - height);
    const above = y - height - GAP;
    setPosition({
      left: Math.max(0, Math.min(x, window.innerWidth - width)),
      top: y <= lowest ? y : above >= 0 ? above : lowest,
    });
  }, [ref, x, y]);
  return position;
}
