import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { TagDefinition } from "../model/tags";
import type { TabInfo, TabKey } from "../../../shared/types";

/**
 * What a tag key or chip needs, shared through context so rows do not have to
 * pass it down. Null while the Tags feature is off, which hides every tag UI.
 */
export interface TagContextValue {
  tags: readonly TagDefinition[];
  /** Tag IDs per tab; may hold IDs of deleted tags, which readers skip. */
  tabTags: ReadonlyMap<TabKey, readonly string[]>;
  /** The tab whose tag menu is open, if any. */
  menuTabId: TabKey | null;
  /** Opens (or closes, when already open for `tab`) the tag menu under `anchor`. */
  toggleMenu: (tab: TabInfo, anchor: DOMRect) => void;
  /** Takes one tag off one tab, from the chip's close key. */
  removeFromTab: (tabId: TabKey, tagId: string) => void;
}

export const TagContext = createContext<TagContextValue | null>(null);

/**
 * Adds `tag:<name>` to the search, from a right-click on a tag or a GitHub/GitLab label.
 * Apart from the tags, as labels show without them too. Undefined where there is no search.
 */
export const TagSearchContext = createContext<((name: string) => void) | undefined>(undefined);

export function useTagSearch(): ((name: string) => void) | undefined {
  return useContext(TagSearchContext);
}

export function useTagContext(): TagContextValue | null {
  return useContext(TagContext);
}
