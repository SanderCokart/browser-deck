import { SETUP_STEP_KEY } from "@browser-deck/deck/features/onboarding/model/steps";
import { COMPLEXITY_SETUP_DONE_KEY } from "@browser-deck/deck/features/settings/model/complexity";
import packageJson from "@/package.json";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { QUICK_ACTIONS_STORAGE_KEY } from "@browser-deck/deck/features/actions/model/quick-actions";
import {
  SNAPSHOT_CHANGED_TYPE,
  type ExtensionRequest,
  type TabTodo,
} from "@browser-deck/deck/shared/messaging/protocol";
import { demoTabs, TUTORIAL_SPACE_KEY } from "@browser-deck/deck/features/tutorial/model/demo";
import { TUTORIAL_STEP_KEY } from "@browser-deck/deck/features/tutorial/model/progress";
import { FakeChrome } from "@/features/deck-state/background/fake-chrome";
import { deckSearchTabInfos } from "@/features/deck-state/background/snapshot";
import {
  handleDeckRequest,
  NOT_HANDLED,
  type DeckRequestDeps,
} from "@/features/deck-state/background/ui-requests";
import { windowSpaceId, type DeckEvent } from "@/features/deck-state/model/reducer";
import { demoSpaceEvent } from "@/features/tutorial/demo-rows";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import {
  DEMO_HOST_TAB,
  DEMO_HOSTS,
  DEMO_QUICK_ACTIONS,
  demoMarks,
  demoModel,
  demoPage,
  demoSnapshot,
  demoStorage,
  type DemoHosts,
} from "@/screenshots/demo-data";
import type { HarnessScene } from "@/screenshots/scenes";

type StorageChangeListener = (
  changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
  area: string,
) => void;

const DEMO_WINDOW = 1;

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

/** What the fake browser window draws: Chrome's own side of the demo. */
export interface DemoWindow {
  tabs: { url: string; title: string; icon: string }[];
  /** The pages on screen: one, or the two of a split view. */
  shown: string[];
}

/**
 * Stands in for the background service worker so the real Chrome surfaces
 * (Alt+F overlay, side panel, New Tab, settings, timer window) can render
 * without Chrome. Deck's own code answers everything about tabs, folders and
 * spaces, on a fake Chrome: what a recording shows is what Deck does. The rest
 * comes from the demo data, or is accepted quietly.
 */
export async function installBrowserMock(
  displaySettings: DisplaySettings,
  {
    missingShortcuts = false,
    space,
    hosts: hostScene,
    quickActions = false,
    tutorialStep,
    setupStep,
    split,
  }: Partial<HarnessScene> = {},
): Promise<{ window: () => Promise<DemoWindow> }> {
  const model = demoModel(space);
  const marks = demoMarks(Date.now());
  const hosts: DemoHosts = hostScene
    ? { ...DEMO_HOSTS[hostScene] }
    : { tab: [], global: [], report: { logPath: "", proxies: [] }, seen: [] };
  const store: Record<string, unknown> = {
    ...demoStorage(displaySettings),
    ...(setupStep ? { [COMPLEXITY_SETUP_DONE_KEY]: false, [SETUP_STEP_KEY]: setupStep } : {}),
    ...(quickActions ? { [QUICK_ACTIONS_STORAGE_KEY]: DEMO_QUICK_ACTIONS } : {}),
  };
  const messageListeners = new Set<MessageListener>();

  const { links, windows } = model.session;
  const chrome = new FakeChrome(
    model,
    Object.entries(links).map(([deckTabId, { chromeTabId, windowId }]) => ({
      id: chromeTabId,
      windowId,
      url: model.state.tabs.find((tab) => tab.id === deckTabId)!.url,
      active: windows[windowId]?.activeChromeTabId === chromeTabId,
    })),
  );

  /** After the reply, as the background's broadcast comes. */
  const changed = () =>
    void setTimeout(() => {
      for (const listener of messageListeners) listener({ type: SNAPSHOT_CHANGED_TYPE });
    });
  const dispatch = async (event: DeckEvent) => {
    await chrome.deck.dispatch(event);
    await chrome.settle();
    changed();
  };
  const deckDeps: DeckRequestDeps = {
    read: () => chrome.deck.read(),
    dispatch,
    compose: async (tabs) => demoSnapshot(tabs, marks),
    newTabIn: async () => undefined,
  };
  const snapshot = async () =>
    demoSnapshot(deckSearchTabInfos(await chrome.deck.read(), DEMO_WINDOW), marks);

  if (split) {
    const [deckTabId, withId] = split;
    await dispatch({ type: "split", deckTabId, withId, side: "right", windowId: DEMO_WINDOW });
  }
  if (tutorialStep) {
    const event = demoSpaceEvent(demoTabs({ forgeTree: true }), DEMO_WINDOW);
    await dispatch(event);
    store[TUTORIAL_STEP_KEY] = tutorialStep;
    store[TUTORIAL_SPACE_KEY] = { id: event.space.id, at: Date.now() + 60_000 };
  }

  /** The Deck id of the tab a mark is for. */
  const markedTab = async (message: {
    tabId?: number | undefined;
    deckTabId?: string | undefined;
  }) =>
    message.deckTabId ??
    Object.entries((await chrome.deck.read()).session.links).find(
      ([, link]) => link.chromeTabId === message.tabId,
    )?.[0] ??
    "";

  const reply = async (message: ExtensionRequest): Promise<unknown> => {
    const answer = await handleDeckRequest(message, DEMO_WINDOW, deckDeps);
    if (answer !== NOT_HANDLED) return answer;
    switch (message.type) {
      case "getTodos": {
        const { tabs } = await snapshot();
        return tabs.flatMap(({ id, domId = "" }): TabTodo[] => {
          const status = marks.todos[domId];
          const asked =
            id === null ? message.deckTabIds?.includes(domId) : message.tabIds.includes(id);
          if (!status || !asked) return [];
          return [id === null ? { tabId: 0, domId, status } : { tabId: id, status }];
        });
      }
      case "setTodo":
        if (message.status === "none") delete marks.todos[await markedTab(message)];
        else marks.todos[await markedTab(message)] = message.status;
        changed();
        return undefined;
      case "setTabStatus":
        if (message.light === "none") delete marks.statuses[await markedTab(message)];
        else marks.statuses[await markedTab(message)] = message.light;
        changed();
        return undefined;
      case "setTabSearchEngine":
        return undefined;
      case "setTabTags":
        marks.tags[await markedTab(message)] = message.tagIds;
        changed();
        return undefined;
      case "getTimers":
        return (await snapshot()).timers;
      case "setTimer": {
        const endAt = message.endAt ?? Date.now() + 30 * 60_000;
        const deckTabId = await markedTab(message);
        const { repeat } = message;
        marks.timers[deckTabId] = { endAt, ...(repeat ? { repeat } : {}) };
        changed();
        return (await snapshot()).timers.find((timer) => timer.timerId === `demo-${deckTabId}`);
      }
      case "clearTimer":
        delete marks.timers[await markedTab(message)];
        changed();
        return { success: true as const, cleared: true };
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
      case "clearAllTimers":
        return { success: true as const, cleared: Object.keys(marks.timers).length };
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
      case "organizeForgeIssueTabs":
        return { foldersCreated: 0, tabsMoved: 0, skipped: 0 };
      case "stashForgeTabsInBookmarks":
        return { foldersCreated: 0, bookmarksCreated: 0, skipped: 0 };
      default:
        return undefined;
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
        reload: async () => undefined,
        // There, so Deck offers split view; the fake Chrome does the work.
        createSplit: async () => 0,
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

  return {
    window: async () => {
      const shownTab = chrome.active(DEMO_WINDOW);
      const pair = chrome.splits(DEMO_WINDOW).find((urls) => urls.includes(shownTab?.url ?? ""));
      const { session, state } = await chrome.deck.read();
      const spaceId = windowSpaceId(session, DEMO_WINDOW);
      let rest = 0;
      const own = (url: string) => {
        const tab = state.tabs.find((candidate) => candidate.url === url);
        return tab?.kind === "essential" || tab?.spaceId === spaceId;
      };
      const shown = pair ?? (shownTab ? [shownTab.url] : []);
      return {
        tabs: (chrome.windows.get(DEMO_WINDOW)?.tabs ?? []).flatMap((id) => {
          const tab = chrome.tabs.get(id)!;
          // Chrome has every space's loaded tabs here; a few are enough to read.
          if (!own(tab.url) || (!shown.includes(tab.url) && (rest += 1) > 4)) return [];
          return [{ ...demoPage(tab.url), url: tab.url }];
        }),
        shown,
      };
    },
  };
}
