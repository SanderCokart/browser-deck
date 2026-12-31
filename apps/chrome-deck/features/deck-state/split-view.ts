/** Chrome's split view for extensions: made and undone from Chrome 155, read from 140. */
type SplitTabs = {
  createSplit?(tabIds: [number, number]): Promise<number>;
  unsplit?(splitViewId: number): Promise<void>;
};
type SplitTab = { splitViewId?: number };

const NO_SPLIT = -1;

const api = () => browser.tabs as unknown as SplitTabs;

export const canSplitTabs = (): boolean => typeof api().createSplit === "function";

/** Whether `tabs.onUpdated` reports that a tab was split, or left its split. */
export const hasSplitChange = (change: object): boolean =>
  (change as SplitTab).splitViewId !== undefined;

export const splitViewIdOf = (tab: object): number | undefined => {
  const id = (tab as SplitTab).splitViewId;
  return id === undefined || id === NO_SPLIT ? undefined : id;
};

/** Puts two tabs of one window side by side. Nothing to do when they already are. */
export async function splitChromeTabs(leftId: number, rightId: number): Promise<void> {
  const tabs = api();
  if (!tabs.createSplit || !tabs.unsplit) return;
  const [left, right] = await Promise.all([browser.tabs.get(leftId), browser.tabs.get(rightId)]);
  if (left.windowId !== right.windowId) return;
  const [ofLeft, ofRight] = [splitViewIdOf(left), splitViewIdOf(right)];
  if (ofLeft !== undefined && ofLeft === ofRight && left.index < right.index) return;
  for (const id of new Set([ofLeft, ofRight])) if (id !== undefined) await tabs.unsplit(id);
  // Chrome splits only neighbours. Taking the right one out first moves what is behind it.
  const index = right.index < left.index ? left.index : left.index + 1;
  if (right.index !== index) await browser.tabs.move(rightId, { index });
  await tabs.createSplit([leftId, rightId]);
}

export async function unsplitChromeTabs(leftId: number, rightId: number): Promise<void> {
  const [left, right] = await Promise.all([browser.tabs.get(leftId), browser.tabs.get(rightId)]);
  const id = splitViewIdOf(left);
  if (id !== undefined && id === splitViewIdOf(right)) await api().unsplit?.(id);
}

/** What Chrome has among a window's tabs: which are there, and which are split, left first. */
export function splitsAmong(tabs: readonly Browser.tabs.Tab[]): {
  tabIds: number[];
  pairs: [number, number][];
} {
  const byView = new Map<number, number[]>();
  const inOrder = [...tabs].sort((a, b) => a.index - b.index);
  for (const tab of inOrder) {
    const view = splitViewIdOf(tab);
    if (view === undefined || tab.id == null) continue;
    byView.set(view, [...(byView.get(view) ?? []), tab.id]);
  }
  return {
    tabIds: inOrder.flatMap((tab) => tab.id ?? []),
    pairs: [...byView.values()].flatMap(([left, right]): [number, number][] =>
      left != null && right != null ? [[left, right]] : [],
    ),
  };
}
