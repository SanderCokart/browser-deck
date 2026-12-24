import { itemKey, type TabHostOverrides, type TabKey } from "../../../shared/types";

/**
 * The tabs with routes other than the one being viewed, for the "Other tabs"
 * section. Entries without groups are dropped, and the viewed tab never
 * lists itself.
 */
export function otherTabsWithRoutes(
  all: readonly TabHostOverrides[],
  viewedTab: TabKey | undefined,
): TabHostOverrides[] {
  return all.filter((entry) => itemKey(entry) !== viewedTab && entry.groups.length > 0);
}
