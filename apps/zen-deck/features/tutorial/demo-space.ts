import type { DemoSpaceHost } from "@browser-deck/deck/features/tutorial/background/demo-space";
import {
  DEMO_SPACE,
  isDemoUrl,
  type DemoTab,
} from "@browser-deck/deck/features/tutorial/model/demo";
import { tabBrowserId, type TabInfo } from "@browser-deck/deck/shared/types";
import type { WorkspaceAdapter } from "@/features/zen/adapter";

type DemoWorkspace = Pick<
  WorkspaceAdapter,
  | "listTabs"
  | "listSpaces"
  | "createSpace"
  | "setSpaceIcon"
  | "switchSpace"
  | "deleteSpaces"
  | "createFolder"
  | "moveTabsToSpace"
  | "setPinned"
  | "setLabel"
>;

const idsOf = (tabs: readonly TabInfo[]) =>
  tabs.flatMap((tab) => {
    const id = tabBrowserId(tab);
    return id === undefined ? [] : [id];
  });

export function zenDemoSpace(
  workspace: DemoWorkspace,
  /** Once the space is on screen. No tab of it is, so Deck fills the window (`home`). */
  onReady: () => Promise<unknown>,
): DemoSpaceHost {
  /** Not loaded: no page opens before the user opens it. */
  const openTab = async ({ url, title }: DemoTab, windowId: number) => {
    // Firefox takes a title for a discarded tab; the shared types only know Chrome's.
    const options = { url, title, windowId, active: false, discarded: true };
    const tab = await browser.tabs.create(options as Parameters<typeof browser.tabs.create>[0]);
    if (tab.id === undefined) throw new Error("no id for a new tab");
    return tab.id;
  };
  const removeSpace: DemoSpaceHost["remove"] = async ({ id, back }) => {
    const spaces = await workspace.listSpaces();
    if (!spaces.some((space) => space.id === id)) return;
    const target =
      spaces.find((space) => space.id === back) ?? spaces.find((space) => space.id !== id);
    // Zen keeps at least one space.
    if (!target) return;
    const tabs = await workspace.listTabs();
    const isDemo = (tab: TabInfo) => isDemoUrl(tab.pinnedUrl ?? tab.url);
    const inSpace = tabs.filter((tab) => tab.workspaceId === id && !tab.essential);
    const own = idsOf(inSpace.filter((tab) => !isDemo(tab)));
    if (own.length > 0) await workspace.moveTabsToSpace(own, target.id);
    await workspace.switchSpace(target.id);
    await browser.tabs.remove(idsOf(inSpace.filter(isDemo)));
    await workspace.deleteSpaces([id]);
  };

  return {
    async create(demo) {
      const window = await browser.windows.getLastFocused({ windowTypes: ["normal"] });
      if (window.id === undefined || window.incognito) throw new Error("no window for it");
      const windowId = window.id;
      const back = (await workspace.listSpaces()).find((space) => space.isActive)?.id;
      const id = await workspace.createSpace(DEMO_SPACE.name);
      const space = { id, ...(back ? { back } : {}) };
      const made: number[] = [];
      try {
        await workspace.setSpaceIcon(id, DEMO_SPACE.icon);
        const folders = new Map<string, number[]>();
        const pins: number[] = [];
        for (const tab of demo) {
          const tabId = await openTab(tab, windowId);
          made.push(tabId);
          // Zen itself calls a tab that never loaded "New Tab".
          await workspace.setLabel(tab.title, tabId, true);
          if (tab.folder) folders.set(tab.folder, [...(folders.get(tab.folder) ?? []), tabId]);
          else if (tab.pinned) pins.push(tabId);
        }
        await workspace.moveTabsToSpace(made, id);
        if (pins.length > 0) await workspace.setPinned(pins, true);
        for (const [name, tabIds] of folders) await workspace.createFolder(name, id, tabIds);
        await workspace.switchSpace(id);
      } catch (error) {
        await browser.tabs.remove(made).catch(() => undefined);
        await removeSpace(space).catch(() => undefined);
        throw error;
      }
      await browser.windows.update(windowId, { focused: true });
      await onReady();
      return space;
    },
    remove: removeSpace,
  };
}
