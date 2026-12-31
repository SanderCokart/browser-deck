/**
 * Tabs that share the screen, as in Zen: two tabs, left and right, that are one row in
 * the side panel. Deck keeps the pair, also while its tabs are not loaded; Chrome's own
 * split view is made again whenever the pair comes on screen.
 */
import type { DeckState, DeckTab } from "./schema";

/** Deck tab ids, left then right. */
export type Split = [left: string, right: string];

export const splitOf = (state: DeckState, id: string): Split | undefined =>
  state.splits?.find((split) => split.includes(id));

export function partnerOf(state: DeckState, id: string): string | undefined {
  const split = splitOf(state, id);
  return split && (split[0] === id ? split[1] : split[0]);
}

const sameList = (a: DeckTab, b: DeckTab) =>
  a.kind === b.kind && a.spaceId === b.spaceId && a.folderId === b.folderId;

/**
 * After every change: a pair is two tabs of one list, side by side. One that is gone, or
 * was put elsewhere by itself, ends the pair.
 */
export function settleSplits(state: DeckState): void {
  if (!state.splits) return;
  const taken = new Set<string>();
  const kept = state.splits.filter((split) => {
    const [left, right] = split.map((id) => state.tabs.find((tab) => tab.id === id));
    if (!left || !right || left === right || left.kind === "essential") return false;
    if (!sameList(left, right) || split.some((id) => taken.has(id))) return false;
    split.forEach((id) => taken.add(id));
    return true;
  });
  for (const [leftId, rightId] of kept) {
    const right = state.tabs.find((tab) => tab.id === rightId)!;
    state.tabs = state.tabs.filter((tab) => tab !== right);
    state.tabs.splice(state.tabs.findIndex((tab) => tab.id === leftId) + 1, 0, right);
  }
  if (kept.length > 0) state.splits = kept;
  else delete state.splits;
}
