import type { SearchEngineId } from "@browser-deck/core/search/web-search";
import type { SpaceLook } from "@browser-deck/deck/features/spaces/model/space-look";
import {
  isUsableTabId,
  type HostOverrideGroup,
  type HostProxyReport,
  type SeenHost,
  type TabHostOverrides,
  type OverlayFolderInfo,
  type OrganizeForgeIssueTabsResult,
  type ForgeOrganizeMode,
  type TodoStatus,
  type TrafficLight,
  type UpdateStatus,
  type BridgeStatus,
  type TabTimer,
} from "@browser-deck/deck/shared/types";
import {
  type ExtensionRequest,
  invalidRequestMessage,
  isExtensionRequestType,
  parseExtensionRequest,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { ListRequest } from "@/features/zen/list-requests";

/** Zen tabs always have an id; only Chrome Deck sends a Deck id instead. */
function zenTabId(tabId: number | undefined): number {
  if (tabId === undefined) throw new Error("Missing tab ID.");
  return tabId;
}

export interface MessageRouterHandlers {
  queryTabs(anchorTabId?: number): Promise<unknown>;
  getSpaces(anchorTabId?: number): Promise<unknown>;
  getDebugInfo(anchorTabId?: number): Promise<unknown>;
  switchTab(tabId?: number, domId?: string, anchorTabId?: number): Promise<void>;
  switchSpace(spaceId: string, anchorTabId?: number): Promise<void>;
  renameSpace(spaceId: string, name: string): Promise<void>;
  setSpaceIcon(spaceId: string, icon: string): Promise<void>;
  /** Without a look the space shows the theme's own colours again. */
  setSpaceLook(spaceId: string, look: SpaceLook | undefined): Promise<void>;
  getTab(tabId: number): Promise<unknown>;
  getSnapshot(anchorTabId?: number): Promise<unknown>;
  getTodos(tabIds: number[]): Promise<unknown>;
  getTimers(): Promise<unknown>;
  openTimerPopup(tabId: number): Promise<void>;
  setTimer(tabId: number, endAt: number, repeat?: TabTimer["repeat"]): Promise<unknown>;
  clearTimer(tabId: number): Promise<boolean>;
  clearAllTimers(): Promise<number>;
  openSettings(): Promise<void>;
  setTabLabel(tabId: number, label: string): Promise<void>;
  setTodo(tabId: number, status: TodoStatus | "none"): Promise<void>;
  setTabStatus(tabId: number, light: TrafficLight | "none"): Promise<void>;
  setTabTags(tabId: number, tagIds: string[]): Promise<void>;
  setTabSearchEngine(tabId: number, engineId: SearchEngineId): Promise<void>;
  removeTagFromTabs(tagId: string): Promise<void>;
  clearTodos(tabIds: number[], close: boolean): Promise<void>;
  getHostOverrides(tabId: number): Promise<HostOverrideGroup[]>;
  setHostOverrides(tabId: number, groups: HostOverrideGroup[]): Promise<HostOverrideGroup[]>;
  getGlobalHostOverrides(): Promise<HostOverrideGroup[]>;
  setGlobalHostOverrides(groups: HostOverrideGroup[]): Promise<HostOverrideGroup[]>;
  getHostProxyStatus(): Promise<HostProxyReport>;
  getAllTabHostOverrides(): Promise<TabHostOverrides[]>;
  getSeenHosts(tabId: number): Promise<SeenHost[]>;
  openHostOverridesPopup(tabId?: number): Promise<void>;
  hideOmnibar(): Promise<void>;
  /** Zoom factor of a tab; 1 when there is no tab to ask. */
  getTabZoom(tabId?: number): Promise<number>;
  getUpdateStatus(force: boolean): Promise<UpdateStatus>;
  getBridgeStatus(): Promise<BridgeStatus>;
  resetExtensionData(): Promise<void>;
  openUpdate(page: "download" | "releaseNotes"): Promise<void>;
  installUpdate(): Promise<void>;
  closeTab(tabId: number): Promise<void>;
  /** Restore the most recently closed tab (Chrome Deck keeps its own stack instead). */
  reopenClosedTab(): Promise<void>;
  reloadTabs(tabIds: number[]): Promise<void>;
  duplicateTabs(tabIds: number[]): Promise<void>;
  openTabs(tabIds: number[], anchorTabId?: number): Promise<void>;
  sleepTabs(tabIds: number[]): Promise<void>;
  groupTabs(tabIds: number[], name: string, anchorTabId?: number): Promise<void>;
  moveTabsToNamedSpace(tabIds: number[], name: string, anchorTabId?: number): Promise<void>;
  /** Drags and bulk actions of the search's tab list, by DOM id. */
  changeTabList(request: ListRequest, anchorTabId?: number): Promise<void>;
  getFolders(anchorTabId?: number): Promise<OverlayFolderInfo[]>;
  moveTabToFolder(tabId: number, folderId: string): Promise<void>;
  removeTabFromFolder(tabId: number): Promise<void>;
  organizeForgeIssueTabs(
    mode: ForgeOrganizeMode,
    anchorTabId?: number,
    tabIds?: number[],
  ): Promise<OrganizeForgeIssueTabsResult>;
  getPinnedUrl(tabId: number): Promise<string>;
  setPinnedUrl(tabId: number, url: string): Promise<void>;
  replacePinnedUrlWithCurrent(tabId: number): Promise<void>;
  openUrl(url: string): Promise<void>;
  /** A page in `sourceTabId` is opening `url` in a new tab from a link click. */
  linkOpensNewTab(sourceTabId: number, url: string): Promise<void>;
  /** Anchor for a sender that is not a tab, such as the window-hosted omnibar. */
  anchorTabIdForSender?(sender: MessageSender): number | undefined;
  isAllowedTimerEnd(endAt: number): boolean;
}

export interface MessageSender {
  tab?: {
    id?: number;
    url?: string;
  };
  url?: string;
}

export type DispatchResult =
  | { handled: false }
  | { handled: true; async: false; response: unknown }
  | { handled: true; async: true; promise: Promise<unknown> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidTabId(value: unknown): value is number {
  return isUsableTabId(value);
}

function isUsableSenderTab(tab: MessageSender["tab"]): boolean {
  return (
    isValidTabId(tab?.id) &&
    !tab?.url?.startsWith("moz-extension:") &&
    !tab?.url?.startsWith("chrome-extension:")
  );
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}${error.stack ? `\n${error.stack}` : ""}`;
  }
  return String(error);
}

function resolveEndAt(message: Extract<ExtensionRequest, { type: "setTimer" }>): number {
  if (typeof message.endAt === "number") {
    return message.endAt;
  }
  if (typeof message.durationMinutes === "number") {
    return Date.now() + message.durationMinutes * 60_000;
  }
  return Number.NaN;
}

function handleParsedRequest(
  handlers: MessageRouterHandlers,
  message: ExtensionRequest,
  sender: MessageSender,
): Promise<unknown> {
  const senderTabId = isUsableSenderTab(sender.tab)
    ? sender.tab?.id
    : handlers.anchorTabIdForSender?.(sender);
  const anchorTabId =
    "anchorTabId" in message && message.anchorTabId !== undefined
      ? message.anchorTabId
      : senderTabId;

  switch (message.type) {
    case "getTabs":
      return handlers.queryTabs(anchorTabId);
    case "getSpaces":
      return handlers.getSpaces(anchorTabId);
    case "getDebugInfo":
      return handlers.getDebugInfo(anchorTabId);
    case "switchTab":
      return handlers.switchTab(message.tabId, message.domId, anchorTabId);
    case "switchSpace":
      return handlers.switchSpace(message.spaceId, anchorTabId);
    case "renameDeckSpace":
      return handlers.renameSpace(message.id, message.name);
    case "setDeckSpaceIcon":
      return handlers.setSpaceIcon(message.id, message.icon);
    case "setDeckSpaceLook":
      return handlers.setSpaceLook(message.id, message.look);
    case "getTab":
      if (message.tabId === undefined) throw new Error("Invalid tab ID.");
      return handlers.getTab(message.tabId);
    case "getSnapshot":
      return handlers.getSnapshot(anchorTabId);
    case "getTodos":
      return handlers.getTodos(message.tabIds);
    case "getTimers":
      return handlers.getTimers();
    case "openTimerPopup":
      return handlers.openTimerPopup(zenTabId(message.tabId));
    case "setTimer": {
      const endAt = resolveEndAt(message);
      if (!handlers.isAllowedTimerEnd(endAt)) {
        return Promise.resolve({
          error: "Timer duration must be between 1 minute and 31 days.",
        });
      }
      return handlers.setTimer(zenTabId(message.tabId), endAt, message.repeat);
    }
    case "clearTimer":
      return handlers
        .clearTimer(zenTabId(message.tabId))
        .then((cleared) => ({ success: true, cleared }));
    case "clearAllTimers":
      return handlers.clearAllTimers().then((cleared) => ({ success: true, cleared }));
    case "openSettings":
      return handlers.openSettings();
    case "setTabLabel":
      return handlers.setTabLabel(message.tabId, message.label);
    case "setTodo":
      return handlers.setTodo(zenTabId(message.tabId), message.status);
    case "setTabStatus":
      return handlers.setTabStatus(zenTabId(message.tabId), message.light);
    case "setTabTags":
      return handlers.setTabTags(zenTabId(message.tabId), message.tagIds);
    case "setTabSearchEngine":
      return handlers.setTabSearchEngine(zenTabId(message.tabId), message.engineId);
    case "removeTagFromTabs":
      return handlers.removeTagFromTabs(message.tagId);
    case "clearTodos":
      return handlers.clearTodos(message.tabIds, message.close === true);
    case "getHostOverrides":
      return handlers.getHostOverrides(zenTabId(message.tabId));
    case "setHostOverrides":
      return handlers.setHostOverrides(zenTabId(message.tabId), message.groups);
    case "getGlobalHostOverrides":
      return handlers.getGlobalHostOverrides();
    case "setGlobalHostOverrides":
      return handlers.setGlobalHostOverrides(message.groups);
    case "getHostProxyStatus":
      return handlers.getHostProxyStatus();
    // Zen's proxy sees the tab of each request, so nothing is ever decrypted.
    case "trustHostCertificates":
    case "removeHostCertificates":
      throw new Error("Zen Deck needs no certificates.");
    case "getAllTabHostOverrides":
      return handlers.getAllTabHostOverrides();
    case "getSeenHosts":
      return handlers.getSeenHosts(zenTabId(message.tabId));
    case "openHostOverridesPopup":
      return handlers.openHostOverridesPopup(message.tabId);
    case "hideOmnibar":
      return handlers.hideOmnibar();
    case "getTabZoom":
      // Only a content-script overlay sits inside a zoomed page; the window-hosted
      // omnibar and the extension pages are laid out at their own, unzoomed scale.
      return handlers.getTabZoom(isUsableSenderTab(sender.tab) ? sender.tab?.id : undefined);
    case "getUpdateStatus":
      return handlers.getUpdateStatus(message.force === true);
    case "getBridgeStatus":
      return handlers.getBridgeStatus();
    case "resetExtensionData":
      return handlers.resetExtensionData();
    case "openUpdate":
      return handlers.openUpdate(message.page);
    case "installUpdate":
      return handlers.installUpdate();
    case "closeTab":
      return handlers.closeTab(message.tabId);
    case "reopenClosedDeckTab":
      return handlers.reopenClosedTab();
    case "reloadTabs":
      return handlers.reloadTabs(message.tabIds);
    case "duplicateTabs":
      return handlers.duplicateTabs(message.tabIds);
    case "openTabs":
      return handlers.openTabs(message.tabIds, anchorTabId);
    case "sleepTabs":
      return handlers.sleepTabs(message.tabIds);
    case "groupTabs":
      return handlers.groupTabs(message.tabIds, message.name, anchorTabId);
    case "moveTabsToNamedSpace":
      return handlers.moveTabsToNamedSpace(message.tabIds, message.name, anchorTabId);
    case "getFolders":
      return handlers.getFolders(anchorTabId);
    case "moveTabToFolder":
      return handlers.moveTabToFolder(message.tabId, message.folderId);
    case "removeTabFromFolder":
      return handlers.removeTabFromFolder(message.tabId);
    case "organizeForgeIssueTabs":
      return handlers.organizeForgeIssueTabs(message.mode, anchorTabId, message.tabIds);
    // Zen's rows always carry a tab id; only Chrome Deck sends a Deck id.
    case "getPinnedUrl":
      return message.tabId == null
        ? Promise.resolve(undefined)
        : handlers.getPinnedUrl(message.tabId);
    case "setPinnedUrl":
      return message.tabId == null
        ? Promise.resolve(undefined)
        : handlers.setPinnedUrl(message.tabId, message.url);
    case "replacePinnedUrlWithCurrent":
      return message.tabId == null
        ? Promise.resolve(undefined)
        : handlers.replacePinnedUrlWithCurrent(message.tabId);
    case "openUrl":
      return handlers.openUrl(message.url);
    case "linkOpensNewTab":
      // Only a page's own content script can report its links.
      return isUsableSenderTab(sender.tab) && sender.tab?.id !== undefined
        ? handlers.linkOpensNewTab(sender.tab.id, message.url)
        : Promise.resolve();
    case "arrangeDeckTabs":
    case "placeDeckItems":
    case "moveDeckTabsToFolder":
    case "moveDeckTabsToSpace":
    case "setDeckTabsPinned":
    case "setDeckTabsEssential":
    case "placeDeckEssential":
    case "createDeckSpace":
      return handlers.changeTabList(message, anchorTabId);
    case "reorderDeckTabs":
    case "toggleDeckFolder":
    case "splitDeckTabs":
    case "unsplitDeckTab":
    case "newTabInFolder":
    case "renameDeckTab":
    case "closeDeckTabs":
    case "removeDeckTabs":
    case "moveDeckFolderToSpace":
    case "deleteDeckSpace":
    case "createDeckFolder":
    case "renameDeckFolder":
    case "deleteDeckFolder":
    case "stashForgeTabsInBookmarks":
    case "listChromeDeckSpaces":
    case "switchChromeDeckSpace":
    case "leaveChromeDeckSpace":
      return Promise.reject(new Error(`Zen Deck does not support "${message.type}".`));
  }
}

export function dispatchExtensionMessage(
  handlers: MessageRouterHandlers,
  rawMessage: unknown,
  sender: MessageSender = {},
): DispatchResult {
  if (!isRecord(rawMessage)) {
    return { handled: true, async: false, response: { error: "Invalid message." } };
  }

  const type = rawMessage.type;
  if (!isExtensionRequestType(type)) {
    return { handled: false };
  }

  let message: ExtensionRequest;
  try {
    message = parseExtensionRequest(rawMessage);
  } catch {
    return {
      handled: true,
      async: false,
      response: { error: invalidRequestMessage(type) },
    };
  }

  return {
    handled: true,
    async: true,
    promise: handleParsedRequest(handlers, message, sender),
  };
}

export function registerMessageRouter(handlers: MessageRouterHandlers): void {
  browser.runtime.onMessage.addListener(
    (rawMessage: unknown, sender: MessageSender, sendResponse: (response?: unknown) => void) => {
      const result = dispatchExtensionMessage(handlers, rawMessage, sender);
      if (!result.handled) {
        return false;
      }
      if (!result.async) {
        sendResponse(result.response);
        return false;
      }

      result.promise
        .then((value) => sendResponse(value))
        .catch((error) => sendResponse({ error: formatError(error) }));
      return true;
    },
  );
}
