import packageJson from "@/package.json";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { QUICK_ACTIONS_STORAGE_KEY } from "@browser-deck/deck/features/actions/model/quick-actions";
import {
  SNAPSHOT_CHANGED_TYPE,
  type ExtensionRequest,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { TabInfo } from "@browser-deck/deck/shared/types";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import {
  DEMO_HOST_TAB,
  DEMO_HOSTS,
  DEMO_QUICK_ACTIONS,
  demoDeck,
  demoSnapshot,
  demoStorage,
  demoTodos,
  shownFolders,
  shownTabs,
  type DemoHosts,
} from "@/screenshots/demo-data";
import type { HarnessScene } from "@/screenshots/scenes";

type StorageChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string,
) => void;

type MessageListener = (message: unknown) => unknown;

function isRequest(message: unknown): message is ExtensionRequest {
  return Boolean(message && typeof message === "object" && "type" in message);
}

function pickStorage(
  store: Record<string, unknown>,
  keys: string | string[] | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (keys == null) {
    return { ...store };
  }
  if (typeof keys === "string") {
    return { [keys]: store[keys] };
  }
  if (Array.isArray(keys)) {
    return Object.fromEntries(keys.map((key) => [key, store[key]]));
  }
  return Object.fromEntries(Object.keys(keys).map((key) => [key, store[key] ?? keys[key]]));
}

/**
 * Stands in for the background service worker so the real Chrome surfaces
 * (Alt+F overlay, side panel, New Tab, settings, timer window) can render
 * without Chrome. Replies come from the demo fixtures. The requests that a
 * recording shows the result of change them (switching and styling spaces,
 * dragging tabs); every other Deck-owned request is accepted quietly.
 */
export function installBrowserMock(
  displaySettings: DisplaySettings,
  {
    missingShortcuts = false,
    space,
    hosts: hostScene,
    quickActions = false,
  }: Partial<HarnessScene> = {},
): void {
  const startedAt = Date.now();
  const deck = demoDeck(space);
  const hosts: DemoHosts = hostScene
    ? { ...DEMO_HOSTS[hostScene] }
    : { tab: [], global: [], report: { logPath: "", proxies: [] }, seen: [] };
  const store: Record<string, unknown> = {
    ...demoStorage(displaySettings),
    ...(quickActions ? { [QUICK_ACTIONS_STORAGE_KEY]: DEMO_QUICK_ACTIONS } : {}),
  };
  const messageListeners = new Set<MessageListener>();

  const findTab = (message: { tabId?: number | undefined; deckTabId?: string | undefined }) =>
    (message.tabId !== undefined ? deck.tabs.find((tab) => tab.id === message.tabId) : undefined) ??
    (message.deckTabId ? deck.tabs.find((tab) => tab.domId === message.deckTabId) : undefined);

  /** After the reply, as the background's broadcast comes. */
  const changed = () =>
    void setTimeout(() => {
      for (const listener of messageListeners) listener({ type: SNAPSHOT_CHANGED_TYPE });
    });

  const changeSpace = (id: string, change: Partial<(typeof deck.spaces)[number]>) => {
    deck.spaces = deck.spaces.map((item) => (item.id === id ? { ...item, ...change } : item));
    changed();
  };
  const showSpace = (id: string) => {
    deck.spaces = deck.spaces.map((item) => ({ ...item, isActive: item.id === id }));
    changed();
  };
  /** Puts tabs last in a section, in this order; a folder decides whether they are pins. */
  const placeTabs = (ids: readonly string[], pinned: boolean, folderId?: string) => {
    const folder = deck.folders.find((item) => item.id === folderId);
    const placed = ids.flatMap((id): TabInfo[] => {
      const tab = deck.tabs.find((item) => item.domId === id);
      if (!tab) return [];
      const { folderId: _id, folderName: _name, folderPath: _path, ...rest } = tab;
      return [
        {
          ...rest,
          essential: false,
          pinned: folder ? folder.pinned !== false : pinned,
          ...(folder
            ? {
                folderId: folder.id,
                folderName: folder.name,
                folderPath: [{ id: folder.id, name: folder.name }],
              }
            : {}),
        },
      ];
    });
    deck.tabs = [...deck.tabs.filter((tab) => !tab.domId || !ids.includes(tab.domId)), ...placed];
    changed();
  };

  const reply = (message: ExtensionRequest): unknown => {
    switch (message.type) {
      case "getSnapshot":
        return demoSnapshot(startedAt, deck);
      case "getTodos":
        return demoTodos().filter(
          (todo) =>
            message.tabIds.includes(todo.tabId) ||
            (todo.domId !== undefined && (message.deckTabIds?.includes(todo.domId) ?? false)),
        );
      case "getTabs":
        return shownTabs(deck);
      case "getSpaces":
        return deck.spaces;
      case "getTimers":
        return demoSnapshot(startedAt, deck).timers;
      case "getTab":
        return findTab(message) ?? deck.tabs[0]!;
      case "setTimer":
        return {
          timerId: "demo-new",
          tabId: message.tabId ?? 0,
          ...(message.deckTabId ? { domId: message.deckTabId } : {}),
          endAt: message.endAt ?? Date.now() + 30 * 60_000,
          originalLabel: "",
          title: "",
          url: "",
          ...(message.repeat ? { repeat: message.repeat } : {}),
        };
      case "getTabZoom":
        return 1;
      case "getBridgeStatus":
        return { connected: false };
      case "resetExtensionData":
        return undefined;
      case "getUpdateStatus":
        return {
          currentVersion: packageJson.version,
          latest: null,
          updateAvailable: false,
          demo: false,
          canInstall: false,
          checkedAt: Date.now() - 20 * 60_000,
        };
      case "clearTimer":
        return { success: true as const, cleared: true };
      case "clearAllTimers":
        return { success: true as const, cleared: demoSnapshot(startedAt, deck).timers.length };
      case "getHostOverrides":
        return hosts.tab;
      case "setHostOverrides":
        hosts.tab = message.groups;
        return hosts.tab;
      case "getGlobalHostOverrides":
        return hosts.global;
      case "setGlobalHostOverrides":
        hosts.global = message.groups;
        return hosts.global;
      case "getAllTabHostOverrides":
        return hosts.tab.length > 0 ? [{ tabId: DEMO_HOST_TAB, groups: hosts.tab }] : [];
      case "getSeenHosts":
        return hosts.seen;
      case "getHostProxyStatus":
      case "trustHostCertificates":
      case "removeHostCertificates":
        return hosts.report;
      case "getFolders":
        return shownFolders(deck);
      case "switchSpace":
        showSpace(message.spaceId);
        return undefined;
      case "createDeckSpace": {
        const id = `demo-space-${deck.spaces.length}`;
        deck.spaces = [...deck.spaces, { id, name: message.name, isActive: false }];
        showSpace(id);
        return undefined;
      }
      case "setDeckSpaceIcon":
        changeSpace(message.id, { icon: message.icon });
        return undefined;
      case "setDeckSpaceLook":
        changeSpace(message.id, { look: message.look });
        return undefined;
      case "arrangeDeckTabs":
        placeTabs(message.pinned, true);
        placeTabs(message.normal, false);
        return undefined;
      case "moveDeckTabsToFolder":
        placeTabs(message.ids, true, message.folderId);
        return undefined;
      case "createDeckFolder":
        return { id: "demo-folder" };
      case "organizeForgeIssueTabs":
        return { foldersCreated: 0, tabsMoved: 0, skipped: 0 };
      case "stashForgeTabsInBookmarks":
        return { foldersCreated: 0, bookmarksCreated: 0, skipped: 0 };
      case "listChromeDeckSpaces":
        return [];
      case "switchChromeDeckSpace":
        return { tabsOpened: 0, foldersCreated: 0, tabsMoved: 0 };
      case "getPinnedUrl": {
        const tab = findTab(message);
        return tab?.pinnedUrl ?? tab?.url ?? "https://example.com/";
      }
      case "switchTab":
      case "openTimerPopup":
      case "openSettings":
      case "openHostOverridesPopup":
      case "hideOmnibar":
      case "openUpdate":
      case "installUpdate":
      case "setTabLabel":
      case "setTodo":
      case "setTabStatus":
      case "setTabSearchEngine":
      case "setTabTags":
      case "removeTagFromTabs":
      case "clearTodos":
      case "getDebugInfo":
      case "closeTab":
      case "reloadTabs":
      case "duplicateTabs":
      case "openTabs":
      case "sleepTabs":
      case "groupTabs":
      case "moveTabsToNamedSpace":
      case "moveTabToFolder":
      case "reorderDeckTabs":
      case "toggleDeckFolder":
      case "splitDeckTabs":
      case "unsplitDeckTab":
      case "placeDeckItems":
      case "newTabInFolder":
      case "renameDeckTab":
      case "setDeckTabsPinned":
      case "closeDeckTabs":
      case "reopenClosedDeckTab":
      case "removeDeckTabs":
      case "moveDeckFolderToSpace":
      case "moveDeckTabsToSpace":
      case "setDeckTabsEssential":
      case "renameDeckSpace":
      case "deleteDeckSpace":
      case "placeDeckEssential":
      case "renameDeckFolder":
      case "deleteDeckFolder":
      case "removeTabFromFolder":
      case "setPinnedUrl":
      case "replacePinnedUrlWithCurrent":
      case "openUrl":
      case "linkOpensNewTab":
      case "leaveChromeDeckSpace":
        return undefined;
      default: {
        const exhaustive: never = message;
        throw new Error(`Unhandled harness message: ${JSON.stringify(exhaustive)}`);
      }
    }
  };

  const storageListeners = new Set<StorageChangeListener>();
  const notify = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => {
    for (const listener of storageListeners) {
      listener(changes, "local");
    }
  };
  const makeArea = (target: Record<string, unknown>) => ({
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      return pickStorage(target, keys);
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: target[key], newValue: value };
        target[key] = value;
      }
      notify(changes);
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const key of list) {
        changes[key] = { oldValue: target[key], newValue: undefined };
        delete target[key];
      }
      notify(changes);
    },
  });

  Object.assign(globalThis, {
    browser: {
      runtime: {
        id: "chrome-deck-harness",
        sendMessage: async (message: unknown) => {
          if (!isRequest(message)) {
            return undefined;
          }
          return reply(message);
        },
        onMessage: {
          addListener: (listener: MessageListener) => {
            messageListeners.add(listener);
          },
          removeListener: (listener: MessageListener) => {
            messageListeners.delete(listener);
          },
        },
        getURL: (path: string) => path,
      },
      storage: {
        local: makeArea(store),
        session: makeArea({}),
        onChanged: {
          addListener: (listener: StorageChangeListener) => {
            storageListeners.add(listener);
          },
          removeListener: (listener: StorageChangeListener) => {
            storageListeners.delete(listener);
          },
        },
      },
      windows: {
        getCurrent: async () => ({ id: 1 }),
      },
      tabs: {
        create: async () => ({ id: 999 }),
      },
      commands: {
        // Bound, so the shortcut notice stays out of the shots, unless
        // the scene asks for `?missingShortcuts=1` to show it.
        getAll: async () =>
          missingShortcuts
            ? CHROME_REQUIRED_SHORTCUTS.map((shortcut) => ({ name: shortcut.name, shortcut: "" }))
            : CHROME_REQUIRED_SHORTCUTS.map((shortcut) => ({
                name: shortcut.name,
                shortcut: shortcut.key,
              })),
      },
      bookmarks: {
        getTree: async () => [{ id: "1", title: "Bookmarks bar", children: [] }],
        create: async (node: Record<string, unknown>) => ({ id: "demo-bookmark", ...node }),
      },
    },
  });
}
