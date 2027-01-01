import { DEMO_SPACE, type DemoTab } from "@browser-deck/deck/features/tutorial/model/demo";
import type { DeckEvent } from "@/features/deck-state/model/reducer";
import type { DeckFolder, DeckTab } from "@/features/deck-state/model/schema";

/** The event that puts the tour's space on screen. Its tabs are Deck's own and unloaded. */
export function demoSpaceEvent(
  demo: readonly DemoTab[],
  windowId: number,
  spaceId: string = crypto.randomUUID(),
): Extract<DeckEvent, { type: "showDemoSpace" }> {
  const folders = new Map<string, DeckFolder>();
  const tabs = demo.map((tab): DeckTab => {
    const { url, title } = tab;
    if (tab.folder && !folders.has(tab.folder)) {
      const row = { id: crypto.randomUUID(), spaceId, name: tab.folder };
      folders.set(tab.folder, { ...row, collapsed: false, pinned: true });
    }
    const folderId = tab.folder && folders.get(tab.folder)?.id;
    const row = { id: crypto.randomUUID(), url, title, spaceId, lastUsed: 0 };
    if (!folderId && !tab.pinned) return { ...row, kind: "normal" };
    const pin = { pinnedUrl: url, pinnedTitle: title, ...(folderId ? { folderId } : {}) };
    return { ...row, ...pin, kind: "pinned" };
  });
  return {
    type: "showDemoSpace",
    space: { id: spaceId, ...DEMO_SPACE },
    folders: [...folders.values()],
    tabs,
    windowId,
  };
}
