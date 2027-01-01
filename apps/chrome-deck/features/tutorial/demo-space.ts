import type { DemoSpaceHost } from "@browser-deck/deck/features/tutorial/background/demo-space";
import { DEMO_SPACE, isDemoUrl } from "@browser-deck/deck/features/tutorial/model/demo";
import { deckDispatch, deckRead } from "@/features/deck-state/background/register";
import { windowSpaceId } from "@/features/deck-state/model/reducer";
import type { DeckFolder, DeckTab } from "@/features/deck-state/model/schema";

/** The tour's tabs are Deck's own and unloaded: no page opens before the user opens it. */
export const chromeDemoSpace: DemoSpaceHost = {
  async create(demo) {
    const window = await browser.windows.getLastFocused({ windowTypes: ["normal"] });
    if (window.id == null || window.incognito) throw new Error("no window for it");
    const windowId = window.id;
    const { session, state } = await deckRead();
    const back = windowSpaceId(session, windowId) ?? state.lastSpaceId;
    const spaceId = crypto.randomUUID();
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
    await deckDispatch({
      type: "showDemoSpace",
      space: { id: spaceId, ...DEMO_SPACE },
      folders: [...folders.values()],
      tabs,
      windowId,
    });
    // Started from the settings window, it is behind that.
    await browser.windows.update(windowId, { focused: true }).catch(() => undefined);
    return { id: spaceId, ...(back ? { back } : {}) };
  },

  async remove({ id, back }) {
    const { state } = await deckRead();
    const isDemo = (tab: DeckTab) =>
      (tab.spaceId === id || tab.kind === "essential") && isDemoUrl(tab.pinnedUrl ?? tab.url);
    await deckDispatch({
      type: "dropDemoSpace",
      spaceId: id,
      tabIds: state.tabs.filter(isDemo).map((tab) => tab.id),
      ...(back ? { backSpaceId: back } : {}),
    });
  },
};
