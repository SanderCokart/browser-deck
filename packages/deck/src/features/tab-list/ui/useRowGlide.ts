import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

const GLIDE_MS = 120;

/** The row's place in the list, whatever it is nested in. Ignores scrolling and transforms. */
function topIn(list: HTMLElement, row: HTMLElement): number {
  let top = 0;
  for (
    let element: Element | null = row;
    element instanceof HTMLElement && element !== list && list.contains(element);
    element = element.offsetParent
  ) {
    top += element.offsetTop;
  }
  return top;
}

/**
 * Rows that changed place glide there from where they were, as Zen's do after a
 * drop. `rowSelector` finds the rows, `idOf` names one across renders. Only a
 * change in which rows there are, or their order, starts a glide: a folder that
 * eases open moves the rows below it by itself.
 */
export function useRowGlide(
  list: RefObject<HTMLElement>,
  rowSelector: string,
  idOf: (row: HTMLElement) => string | undefined,
): void {
  const last = useRef({ tops: new Map<string, number>(), order: "" });
  useLayoutEffect(() => {
    const root = list.current;
    if (!root) return;
    const { tops: before, order: orderBefore } = last.current;
    const tops = new Map<string, number>();
    const rows = [...root.querySelectorAll<HTMLElement>(rowSelector)].flatMap((row) => {
      const id = idOf(row);
      if (!id) return [];
      tops.set(id, topIn(root, row));
      return [{ row, id }];
    });
    const order = rows.map(({ id }) => id).join();
    last.current = { tops, order };
    if (order === orderBefore) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    for (const { row, id } of rows) {
      const from = before.get(id);
      const to = tops.get(id)!;
      if (from === undefined || from === to) continue;
      row.animate?.([{ transform: `translateY(${from - to}px)` }, { transform: "none" }], {
        duration: GLIDE_MS,
        easing: "ease-out",
      });
    }
  });
}
