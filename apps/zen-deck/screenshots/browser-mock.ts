import { SETUP_STEP_KEY } from "@browser-deck/deck/features/onboarding/model/steps";
import { COMPLEXITY_SETUP_DONE_KEY } from "@browser-deck/deck/features/settings/model/complexity";
import { ZEN_ICONS_KEY } from "@browser-deck/deck/features/icons/model/saved-icons";
// Zen Browser's own space icons (MPL-2.0), for these pictures only: the extension
// reads them from the installed Zen.
import zenIcons from "./zen-icons.json";
import packageJson from "@/package.json";
import { QUICK_ACTIONS_STORAGE_KEY } from "@browser-deck/deck/features/actions/model/quick-actions";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import {
  SNAPSHOT_CHANGED_TYPE,
  type ExtensionRequest,
  type SearchSnapshot,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup, SpaceInfo, TabInfo } from "@browser-deck/deck/shared/types";
import {
  DEMO_FOLDERS,
  DEMO_GLOBAL_HOST_GROUPS,
  DEMO_HOST_GROUPS,
  DEMO_OTHER_TAB_HOST_OVERRIDES,
  DEMO_PROXY_REPORT,
  DEMO_QUICK_ACTIONS,
  DEMO_SEEN_HOSTS,
  demoSnapshot,
  demoStorage,
  demoTodos,
  tutorialSnapshot,
  tutorialStorage,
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
 * Stands in for the background script so the real UI can render without Zen.
 * Snapshot, storage and host-override replies come from the demo fixtures.
 */
export function installBrowserMock(
  displaySettings: DisplaySettings,
  {
    updateAvailable = false,
    space,
    quickActions = false,
    tutorialStep,
    setupStep,
  }: Partial<HarnessScene> = {},
): void {
  const busy = new URLSearchParams(window.location.search).get("busy") === "1";
  const snapshot: SearchSnapshot = tutorialStep
    ? tutorialSnapshot()
    : demoSnapshot(Date.now(), { busy, space });
  const store: Record<string, unknown> = {
    ...demoStorage(displaySettings),
    [ZEN_ICONS_KEY]: zenIcons,
    ...(tutorialStep ? tutorialStorage(tutorialStep) : {}),
    ...(setupStep ? { [COMPLEXITY_SETUP_DONE_KEY]: false, [SETUP_STEP_KEY]: setupStep } : {}),
    ...(quickActions ? { [QUICK_ACTIONS_STORAGE_KEY]: DEMO_QUICK_ACTIONS } : {}),
  };
  let tabGroups = DEMO_HOST_GROUPS.map((group) => ({ ...group }));
  const otherTabOverrides = DEMO_OTHER_TAB_HOST_OVERRIDES.map((entry) => ({
    tabId: entry.tabId,
    groups: entry.groups.map((group) => ({ ...group })),
  }));
  let globalGroups = DEMO_GLOBAL_HOST_GROUPS.map((group) => ({ ...group }));
  const storageListeners = new Set<StorageChangeListener>();
  const messageListeners = new Set<MessageListener>();

  /** After the reply, as the background's broadcast comes. */
  const changed = () =>
    void setTimeout(() => {
      for (const listener of messageListeners) listener({ type: SNAPSHOT_CHANGED_TYPE });
    });
  const changeSpace = (id: string, change: Partial<SpaceInfo>) => {
    snapshot.spaces = snapshot.spaces.map((space) =>
      space.id === id ? { ...space, ...change } : space,
    );
    changed();
  };
  /** Puts tabs last in a section, in this order; Zen's folders only hold pins. */
  const placeTabs = (
    ids: readonly string[],
    pinned: boolean,
    folderId?: string,
    beforeId?: string,
  ) => {
    const folder = DEMO_FOLDERS.find((item) => item.id === folderId);
    const placed = ids.flatMap((id): TabInfo[] => {
      const tab = snapshot.tabs.find((item) => item.domId === id);
      if (!tab) return [];
      const { folderId: _id, folderName: _name, folderPath: _path, ...rest } = tab;
      return [
        {
          ...rest,
          essential: false,
          pinned,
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
    const rest = snapshot.tabs.filter((tab) => !tab.domId || !ids.includes(tab.domId));
    const at = beforeId ? rest.findIndex((tab) => tab.domId === beforeId) : -1;
    snapshot.tabs = rest.toSpliced(at === -1 ? rest.length : at, 0, ...placed);
    changed();
  };

  const reply = (message: ExtensionRequest): unknown => {
    switch (message.type) {
      case "getSnapshot":
        return snapshot;
      case "getTodos":
        return demoTodos({ busy }).filter((todo) => message.tabIds.includes(todo.tabId));
      case "getTabs":
        return snapshot.tabs;
      case "getSpaces":
        return snapshot.spaces;
      case "getTimers":
        return snapshot.timers;
      case "getTab":
        if (message.tabId === undefined) return snapshot.tabs[0]!;
        return snapshot.tabs.find((tab) => tab.id === message.tabId) ?? snapshot.tabs[0]!;
      case "getHostOverrides":
        return (
          otherTabOverrides.find((entry) => entry.tabId === message.tabId)?.groups ?? tabGroups
        );
      case "getGlobalHostOverrides":
        return globalGroups;
      case "setHostOverrides": {
        const other = otherTabOverrides.find((entry) => entry.tabId === message.tabId);
        if (other) {
          other.groups = message.groups as HostOverrideGroup[];
          return other.groups;
        }
        tabGroups = message.groups as HostOverrideGroup[];
        return tabGroups;
      }
      case "setGlobalHostOverrides":
        globalGroups = message.groups as HostOverrideGroup[];
        return globalGroups;
      case "getHostProxyStatus":
      case "trustHostCertificates":
      case "removeHostCertificates":
        return DEMO_PROXY_REPORT;
      case "getAllTabHostOverrides":
        return otherTabOverrides.map(({ tabId, groups }) => ({
          tabId,
          groups: groups.map((group) => ({ ...group })),
        }));
      case "getSeenHosts":
        return DEMO_SEEN_HOSTS;
      case "setTimer": {
        const timer = {
          timerId: "demo-new",
          tabId: message.tabId ?? 0,
          endAt: message.endAt ?? Date.now() + 30 * 60_000,
          originalLabel: "",
          title: snapshot.tabs.find((tab) => tab.id === message.tabId)?.title ?? "",
          url: "",
        };
        snapshot.timers = [...snapshot.timers.filter((item) => item.tabId !== timer.tabId), timer];
        changed();
        return timer;
      }
      case "getTabZoom":
        return 1;
      case "getBridgeStatus":
        return { connected: false };
      case "resetExtensionData":
        return undefined;
      case "getUpdateStatus":
        return {
          currentVersion: packageJson.version,
          latest: updateAvailable
            ? {
                version: "4.1.0",
                zipUrl: "https://github.com/demo/releases/download/v4.1.0/demo-firefox.zip",
                releaseUrl: "https://github.com/demo/releases/tag/v4.1.0",
              }
            : null,
          updateAvailable,
          demo: false,
          canInstall: true,
          checkedAt: Date.now() - 20 * 60_000,
        };
      case "clearTimer":
        return { success: true as const, cleared: true };
      case "clearAllTimers":
        return { success: true as const, cleared: snapshot.timers.length };
      case "switchTab":
      case "switchSpace":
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
      case "newTabInFolder":
      case "renameDeckTab":
      case "setDeckTabsPinned":
      case "closeDeckTabs":
      case "reopenClosedDeckTab":
      case "removeDeckTabs":
      case "moveDeckFolderToSpace":
      case "moveDeckTabsToSpace":
      case "setDeckTabsEssential":
      case "createDeckSpace":
      case "deleteDeckSpace":
      case "placeDeckEssential":
      case "renameDeckFolder":
      case "deleteDeckFolder":
      case "removeTabFromFolder":
      case "setPinnedUrl":
      case "replacePinnedUrlWithCurrent":
      case "openUrl":
      case "linkOpensNewTab":
        return undefined;
      case "renameDeckSpace":
        changeSpace(message.id, { name: message.name });
        return undefined;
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
      case "placeDeckItems":
        if ("ids" in message.item) {
          placeTabs(message.item.ids, true, message.parentId, message.beforeId);
        }
        return undefined;
      case "createDeckFolder":
        return { id: "folder" };
      case "getFolders":
        return DEMO_FOLDERS;
      case "organizeForgeIssueTabs":
        return { foldersCreated: 0, tabsMoved: 0, skipped: 0 };
      case "stashForgeTabsInBookmarks":
        return { foldersCreated: 0, bookmarksCreated: 0, skipped: 0 };
      case "listChromeDeckSpaces":
        return [];
      case "switchChromeDeckSpace":
        return { tabsOpened: 0, foldersCreated: 0, tabsMoved: 0 };
      case "leaveChromeDeckSpace":
        return undefined;
      case "getPinnedUrl":
        return snapshot.tabs.find((tab) => tab.id === message.tabId)?.url ?? "https://example.com/";
      default: {
        const exhaustive: never = message;
        throw new Error(`Unhandled harness message: ${JSON.stringify(exhaustive)}`);
      }
    }
  };

  const local = {
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      return pickStorage(store, keys);
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: store[key], newValue: value };
        store[key] = value;
      }
      for (const listener of storageListeners) {
        listener(changes, "local");
      }
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
      for (const key of list) {
        changes[key] = { oldValue: store[key], newValue: undefined };
        delete store[key];
      }
      for (const listener of storageListeners) {
        listener(changes, "local");
      }
    },
  };

  Object.assign(globalThis, {
    browser: {
      runtime: {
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
      bookmarks: {
        getTree: async () => [{ children: [{ id: "toolbar_____", children: [] }] }],
        create: async (node: Record<string, unknown>) => ({ id: "demo-bookmark", ...node }),
      },
      storage: {
        local,
        onChanged: {
          addListener: (listener: StorageChangeListener) => {
            storageListeners.add(listener);
          },
          removeListener: (listener: StorageChangeListener) => {
            storageListeners.delete(listener);
          },
        },
      },
    },
  });
}
