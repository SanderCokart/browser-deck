export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const EDGE = 12;

/** In the middle: for a step that points at nothing. */
export function placeCentred(
  card: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number } {
  return {
    left: Math.max(EDGE, (view.width - card.width) / 2),
    top: Math.max(EDGE, (view.height - card.height) / 2),
  };
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height;

const GAP = 14;

/** Under the left end, or beside it on the left. */
export type PopupSide = "under-left" | "left";

/**
 * Next to what a step is about: the first of `boxes` with room for it. It leaves all of
 * them in sight. Beside a row of the list when that fits, and otherwise under its right
 * end, where the names of the tabs below stay readable. `floor` is where the bottom is,
 * above a bar for instance; `side` asks for another place first.
 */
export function placeNear(
  boxes: readonly Box[],
  card: { width: number; height: number },
  view: { width: number; height: number },
  { floor = view.height, side }: { floor?: number; side?: PopupSide } = {},
): { left: number; top: number } {
  const right = Math.max(EDGE, view.width - card.width - EDGE);
  const bottom = Math.max(EDGE, floor - card.height - EDGE);
  const clampLeft = (left: number) => Math.min(Math.max(EDGE, left), right);
  const clampTop = (top: number) => Math.min(Math.max(EDGE, top), bottom);
  const spots = boxes.flatMap((box) => {
    const isWide = box.width > card.width;
    const left = clampLeft(isWide ? box.left + box.width - card.width : box.left);
    const upright = [
      { left, top: box.top + box.height + GAP },
      { left, top: box.top - card.height - GAP },
    ];
    const beside = [
      { left: box.left + box.width + GAP, top: clampTop(box.top) },
      { left: box.left - card.width - GAP, top: clampTop(box.top) },
    ];
    if (side === "under-left") {
      upright.unshift({ left: clampLeft(box.left), top: box.top + box.height + GAP });
      return upright;
    }
    if (side === "left") return [beside[1]!, ...upright, beside[0]!];
    return isWide ? [beside[0]!, ...upright, beside[1]!] : [...upright, ...beside];
  });
  const corners = [
    { left: right, top: bottom },
    { left: EDGE, top: bottom },
    { left: right, top: EDGE },
    { left: EDGE, top: EDGE },
  ];
  return (
    [...spots, ...corners].find(
      (spot) =>
        spot.left >= EDGE &&
        spot.left <= right &&
        spot.top >= EDGE &&
        spot.top <= bottom &&
        !boxes.some((box) => overlaps({ ...spot, ...card }, box)),
    ) ?? corners[0]!
  );
}
