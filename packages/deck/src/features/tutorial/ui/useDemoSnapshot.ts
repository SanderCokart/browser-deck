import { useMemo } from "preact/hooks";
import { tabKey, type TabKey } from "../../../shared/types";
import type { SearchSnapshotState } from "../../search/ui/hooks/useSearchSnapshot";

/** While the tour runs, only what is in its own space. */
export function useDemoSnapshot(
  snapshot: SearchSnapshotState,
  spaceId: string | undefined,
): SearchSnapshotState {
  const { tabs, timers, todos, statuses, folders } = snapshot;
  const shown = useMemo(() => {
    if (!spaceId) return undefined;
    const own = tabs.filter((tab) => tab.workspaceId === spaceId);
    const keys = new Set(own.map(tabKey));
    const ofOwn = <T>(rows: Map<TabKey, T>) => new Map([...rows].filter(([key]) => keys.has(key)));
    return {
      tabs: own,
      timers: ofOwn(timers),
      todos: ofOwn(todos),
      statuses: ofOwn(statuses),
      folders: folders?.filter((folder) => folder.spaceId === spaceId),
    };
  }, [folders, spaceId, statuses, tabs, timers, todos]);
  return shown ? { ...snapshot, ...shown } : snapshot;
}
