import type { DemoSpaceHost } from "@browser-deck/deck/features/tutorial/background/demo-space";
import { isDemoUrl } from "@browser-deck/deck/features/tutorial/model/demo";
import { deckDispatch, deckRead } from "@/features/deck-state/background/register";
import { windowSpaceId } from "@/features/deck-state/model/reducer";
import type { DeckTab } from "@/features/deck-state/model/schema";
import { demoSpaceEvent } from "./demo-rows";

/** No page opens before the user opens it. */
export const chromeDemoSpace: DemoSpaceHost = {
  async create(demo) {
    const window = await browser.windows.getLastFocused({ windowTypes: ["normal"] });
    if (window.id == null || window.incognito) throw new Error("no window for it");
    const windowId = window.id;
    const { session, state } = await deckRead();
    const back = windowSpaceId(session, windowId) ?? state.lastSpaceId;
    const event = demoSpaceEvent(demo, windowId);
    await deckDispatch(event);
    // Started from the settings window, it is behind that.
    await browser.windows.update(windowId, { focused: true }).catch(() => undefined);
    return { id: event.space.id, ...(back ? { back } : {}) };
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
