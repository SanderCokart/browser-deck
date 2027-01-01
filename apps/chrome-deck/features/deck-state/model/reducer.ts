/**
 * The Deck tab model: `reduceDeck(model, event, ctx) → { model, effects }`.
 * Pure: no `browser.*`, no clock, no random ids (both come in `ctx`). The
 * Chrome adapter (phase 2) feeds it Chrome events, commands and UI messages
 * one at a time through a single queue, saves the model, then runs the
 * effects in order.
 *
 * Rules (`.agents/deck-state-plan.md`):
 * - Deck state is the truth. A Chrome tab exists only while its Deck tab is
 *   loaded (`session.links`). Deck never discards and never Chrome-pins.
 * - Nothing is removed unless the user closes it. Ctrl+W closes a normal
 *   tab and unloads a pin or essential.
 * - A window shows one space; several windows may show the same space.
 *   A Deck tab is live in one window; another window showing it gets a
 *   placeholder, and focusing that window pulls the live tab over (story 11).
 */
import type { SpaceLook } from "@browser-deck/deck/features/spaces/model/space-look";
import { partnerOf, settleSplits, splitOf, type Split } from "./splits";
import { ICON_REF_MAX } from "@browser-deck/deck/features/icons/model/icon-ref";
import { normalizeComparableUrl } from "@browser-deck/core/search/reuse-url";
import { MAX_DECK_ESSENTIALS } from "@browser-deck/deck/shared/types";
import { ctrlWLanding } from "./landing";
import { MAX_CLOSED_TABS } from "./schema";
import {
  deckItemId,
  fitsInFolder,
  folderBranch,
  folderPath,
  listItems,
  listKey,
  sectionOf,
  settleOrder,
  type Section,
} from "./order";
import type { DeckFolder, DeckModel, DeckSession, DeckSpace, DeckState, DeckTab } from "./schema";

export type { DeckModel } from "./schema";

export type DeckContext = {
  now: number;
  newId: () => string;
};

/** What the adapter does to Chrome after saving the model, in order. */
export type DeckEffect =
  | { kind: "createTab"; deckTabId: string; windowId: number; url: string; active: boolean }
  | { kind: "activateTab"; chromeTabId: number; windowId: number }
  | { kind: "removeTab"; chromeTabId: number }
  | { kind: "navigateTab"; chromeTabId: number; url: string }
  /** Deck's pins replace Chrome's: a tab pinned on Chrome's strip is unpinned there. */
  | { kind: "unpinChromeTab"; chromeTabId: number }
  | { kind: "moveTabs"; chromeTabIds: number[]; windowId: number }
  /** `folderId`: what is opened in it goes in that folder. */
  | { kind: "openNewTab"; windowId: number; folderId?: string }
  /**
   * Stand-in for `deckTabId` in `windowId`, which is about to lose the live
   * tab: every window keeps the tabs it had, stale when live elsewhere. When
   * `active` (the tab is on screen there) capture it first; then open the
   * placeholder page at the live tab's index and report `placeholderLinked`.
   */
  | {
      kind: "createPlaceholder";
      deckTabId: string;
      windowId: number;
      chromeTabId: number;
      active: boolean;
    }
  /** Side by side in Chrome's split view, once both are loaded. */
  | { kind: "splitTabs"; deckTabIds: [left: string, right: string] }
  /** Only while Chrome still has these two together. */
  | { kind: "unsplitTabs"; chromeTabIds: [left: number, right: number] }
  /** Bring a window to the front (after Deck moved a tab into it). */
  | { kind: "focusWindow"; windowId: number }
  /** Give a duplicated tab what it needs before its page loads (host overrides). */
  | { kind: "copyTabRoutes"; fromDeckTabId: string; toDeckTabId: string }
  /** Drop the tab's labels, timers, todos, tags and status. */
  | { kind: "forgetTab"; deckTabId: string };

export type MoveTarget =
  | { section: "essentials"; beforeId?: string }
  | { section: "pinned"; spaceId: string; folderId?: string; beforeId?: string }
  | { section: "normal"; spaceId: string; folderId?: string; beforeId?: string };

export type DeckEvent =
  /** Loads the unloaded ones behind the tab on screen. */
  | { type: "load"; deckTabIds: string[]; windowId: number }
  /** Loads every tab and shows the last (Zen). `replaceChromeTabId` as for `open`. */
  | { type: "openAll"; deckTabIds: string[]; windowId: number; replaceChromeTabId?: number }
  // From the side panel, search and commands.
  | {
      type: "open";
      deckTabId: string;
      windowId: number;
      /**
       * The New Tab page the pick was made from (or over): it gives way to
       * the tab, as in Zen, once that tab is on screen.
       */
      replaceChromeTabId?: number;
    }
  /**
   * Ctrl+W, or a row's close button. `chromeTabId` for the command (the
   * active Chrome tab), `deckTabId` for a row. `active` is whether the tab is
   * the one on screen, which is when Ctrl+W picks where to land.
   */
  | {
      type: "closeOrUnload";
      windowId: number;
      chromeTabId?: number;
      deckTabId?: string;
      active: boolean;
    }
  /** The tab goes to `side` of another one, in that one's list, and both on screen (Zen). */
  | { type: "split"; deckTabId: string; withId: string; side: "left" | "right"; windowId: number }
  /** Both tabs of the pair go on by themselves. */
  | { type: "unsplit"; deckTabId: string }
  /**
   * What Chrome has split in a window. `ended`: the tab that just left its split, so a
   * pair with it that is no longer there was taken apart in Chrome.
   */
  | {
      type: "chromeSplits";
      windowId: number;
      tabIds: number[];
      pairs: [left: number, right: number][];
      ended?: number;
    }
  | { type: "pin"; deckTabIds: string[] }
  | { type: "unpin"; deckTabIds: string[]; spaceId?: string }
  | { type: "move"; deckTabIds: string[]; to: MoveTarget }
  /**
   * A drag inside one list: `deckTabIds` in their new order. They keep the
   * slots they hold in the stored order, so tabs outside the list stay put.
   */
  | { type: "reorder"; deckTabIds: string[] }
  /**
   * The side panel's one list of loose pins and normal tabs, split by the
   * divider: `pinned` above it, `normal` below, each in its new order. A
   * tab dragged across the divider is pinned or unpinned (as in Zen).
   */
  | { type: "arrange"; spaceId: string; pinned: string[]; normal: string[] }
  /**
   * Unload, Zen's "Unload tab": the Chrome tab goes, the row stays (normal
   * tabs too). A tab on screen lands like Ctrl+W first.
   */
  | { type: "unload"; deckTabIds: string[] }
  /** Deletes the tabs whatever their kind (Remove on a pin or essential). */
  | { type: "removeTabs"; deckTabIds: string[] }
  /** Bring back the most recently closed tab (Deck's own stack, unloaded ones included). */
  | { type: "reopenClosedTab"; windowId: number }
  /** Copy the rows, each next to its original. `open` puts the (last) copy on screen. */
  | { type: "duplicate"; deckTabIds: string[]; windowId: number; open: boolean }
  /**
   * A new tab Deck makes itself, for an agent. Unlike a tab that appears in Chrome,
   * it never takes over a row that already has this page.
   */
  | { type: "newTab"; deckTabId: string; url: string; windowId: number; active: boolean }
  | { type: "resetPinnedUrl"; deckTabId: string }
  /**
   * Browser start, or the last window closed: every pin and essential goes
   * back to its pinned URL. A second window beside one that is still open
   * does not send this.
   */
  | { type: "resetPinsForSession" }
  /** No `url`: the page the tab shows now becomes its pinned URL. */
  | { type: "setPinnedUrl"; deckTabId: string; url?: string }
  /** The tab's own name, any kind; blank clears it. */
  | { type: "renameTab"; deckTabId: string; name: string }
  /** `parentId`: inside that folder, in its section. */
  | { type: "createFolder"; spaceId: string; name: string; pinned?: boolean; parentId?: string }
  | { type: "renameFolder"; folderId: string; name: string }
  /** The folder and everything in it go (its tabs closed for good). */
  | { type: "deleteFolder"; folderId: string }
  /**
   * Drag a folder: into the pinned or the normal section, before another
   * folder or last. Its tabs become pins or normal tabs with it.
   */
  /** `spaceId`: the folder and its tabs move to that space too. */
  | {
      type: "placeFolder";
      folderId: string;
      pinned: boolean;
      beforeFolderId?: string;
      spaceId?: string;
    }
  /**
   * Tabs, or one folder, dropped in a list: a side of the divider or a folder,
   * before the tab or folder `beforeId`, else last.
   */
  | {
      type: "place";
      item: { deckTabIds: string[] } | { folderId: string };
      spaceId: string;
      section: Section;
      parentId?: string;
      beforeId?: string;
    }
  | { type: "toggleFolder"; folderId: string }
  /** A New Tab page whose first page becomes a tab of the folder. */
  | { type: "newTabInFolder"; folderId: string; windowId: number }
  /** Reported by the adapter once that page is there. */
  | { type: "newTabOpened"; folderId: string; chromeTabId: number }
  | { type: "createSpace"; name: string; icon?: string; windowId?: number }
  | { type: "renameSpace"; spaceId: string; name: string }
  /** The space's icon, as the picker names it; blank goes back to the plain dot. */
  | { type: "setSpaceIcon"; spaceId: string; icon: string }
  /** The space's frame colour and texture; without one the theme's shows. */
  | { type: "setSpaceLook"; spaceId: string; look?: SpaceLook | undefined }
  /** The next or previous space in the window, wrapping around (Zen's space shortcuts). */
  | { type: "stepSpace"; windowId: number; step: 1 | -1 }
  | { type: "deleteSpace"; spaceId: string }
  /** A ready-made space, shown in the window on a New Tab page (the tutorial). */
  | {
      type: "showDemoSpace";
      space: DeckSpace;
      folders: DeckFolder[];
      tabs: DeckTab[];
      windowId: number;
    }
  /** It goes with `tabIds`, for good; other tabs in it move to `backSpaceId`. */
  | { type: "dropDemoSpace"; spaceId: string; tabIds: string[]; backSpaceId?: string }
  | { type: "switchSpace"; windowId: number; spaceId: string }
  /** A tab shows another address. `byItself`: a redirect, or a page that moved on. */
  | { type: "chromeNavigated"; chromeTabId: number; url: string; byItself: boolean }
  // From Chrome.
  /** The Chrome tab a `createTab` effect made. */
  | { type: "linked"; deckTabId: string; chromeTabId: number; windowId: number }
  /** The Chrome tab a `createPlaceholder` effect made. */
  | {
      type: "placeholderLinked";
      deckTabId: string;
      chromeTabId: number;
      windowId: number;
      /** Opened as the window's active tab. Default true. */
      active?: boolean;
    }
  /**
   * A link opened this Chrome tab: show the tab Deck already has for `url`
   * instead, in any space, and close this one.
   */
  | {
      type: "reuseTab";
      chromeTabId: number;
      windowId: number;
      url: string;
      /** The page the link is on, which is never the tab to show. */
      sourceChromeTabId?: number;
    }
  /** `tabs.onCreated` / `onUpdated` for any tab, linked or not. */
  | {
      type: "chromeTabChanged";
      chromeTabId: number;
      windowId: number;
      url: string;
      title: string;
      favicon?: string;
      openerChromeTabId?: number;
      active?: boolean;
      /**
       * Opened by another app (no opener, not a New Tab page): a Deck tab of
       * the window's space with the same URL is used instead (story 6).
       */
      external?: boolean;
    }
  | { type: "chromeTabActivated"; chromeTabId: number; windowId: number }
  /**
   * `wasActive` defaults to whether the session had it on screen in its
   * window (Chrome's `onRemoved` does not say).
   */
  | { type: "chromeTabRemoved"; chromeTabId: number; windowClosing: boolean; wasActive?: boolean }
  /** `tabs.onAttached`: a tab landed in another window (a drag, or Deck's own move). */
  | { type: "chromeTabAttached"; chromeTabId: number; windowId: number }
  /** `tabs.onReplaced`: Chrome swapped a tab's id (prerender, instant pages). */
  | { type: "chromeTabReplaced"; addedChromeTabId: number; removedChromeTabId: number }
  /**
   * A Chrome tab found when the worker starts with no session (browser start,
   * extension reload). It links to an unloaded Deck tab with the same URL,
   * else it is adopted as a normal tab (plan story 2).
   */
  | {
      type: "chromeTabFound";
      chromeTabId: number;
      windowId: number;
      url: string;
      title: string;
      favicon?: string;
      active: boolean;
      /** Pinned on Chrome's strip: imported as a Deck pin (story 1). */
      pinned?: boolean;
    }
  /** The user pinned a tab on Chrome's strip: it becomes a Deck pin instead. */
  | { type: "chromeTabPinned"; chromeTabId: number }
  /** `windows.onFocusChanged`; `windowId` undefined when no Chrome window has focus. */
  | { type: "windowFocused"; windowId?: number }
  | { type: "windowOpened"; windowId: number }
  | { type: "windowClosed"; windowId: number };

export type DeckResult = { model: DeckModel; effects: DeckEffect[] };

const NAME_MAX = 80;
/** Essentials fill at most a 4 by 3 grid. */
export const MAX_ESSENTIALS = MAX_DECK_ESSENTIALS;

export function cleanName(name: string): string | undefined {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0 || cleaned.length > NAME_MAX) return undefined;
  return cleaned;
}

/** Until a page has loaded, Chrome gives its address, without the scheme, as the title. */
function isAddress(title: string, url: string): boolean {
  return url.includes(title.replace(/^https?:\/\//, "").replace(/\/$/, ""));
}

/** Written the same way, as `https://x.test` and `https://x.test/` are one address. */
function sameAddress(a: string, b: string): boolean {
  return a === b || (URL.canParse(a) && URL.canParse(b) && new URL(a).href === new URL(b).href);
}

/** Pages that are not a tab of their own: Deck's New Tab, placeholders, blanks. */
export function isPlaceholderUrl(url: string): boolean {
  if (url === "" || url === "about:blank") return true;
  if (url.startsWith("chrome://newtab")) return true;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "chrome-extension:" &&
      (parsed.pathname.endsWith("/newtab.html") || parsed.pathname.endsWith("/stale.html"))
    );
  } catch {
    return false;
  }
}

/** After Deck moves a tab between windows, focus is not acted on for this long. */
export const MOVE_SETTLE_MS = 500;

/** The space every window starts in, as in Zen. */
export const DEFAULT_SPACE_NAME = "Default";

/** First run or a corrupt store: one empty space. */
export function ensureSpace(state: DeckState, ctx: DeckContext): DeckState {
  if (state.spaces.length > 0) return state;
  const space: DeckSpace = { id: ctx.newId(), name: DEFAULT_SPACE_NAME };
  return { ...state, spaces: [space], lastSpaceId: space.id };
}

// ---------------------------------------------------------------- queries

export function findTab(state: DeckState, id: string): DeckTab | undefined {
  return state.tabs.find((tab) => tab.id === id);
}

export function findTabByChromeId(model: DeckModel, chromeTabId: number): DeckTab | undefined {
  for (const [deckTabId, link] of Object.entries(model.session.links)) {
    if (link.chromeTabId === chromeTabId) return findTab(model.state, deckTabId);
  }
  return undefined;
}

export function windowSpaceId(session: DeckSession, windowId: number): string | undefined {
  return session.windows[String(windowId)]?.spaceId;
}

/** Everything a space shows: the essentials, then its own tabs. */
export function spaceTabs(state: DeckState, spaceId: string | undefined): DeckTab[] {
  return state.tabs.filter((tab) => tab.kind === "essential" || tab.spaceId === spaceId);
}

function findTabIdByChromeId(session: DeckSession, chromeTabId: number): string | undefined {
  return Object.entries(session.links).find(([, link]) => link.chromeTabId === chromeTabId)?.[0];
}

function isKept(tab: DeckTab): boolean {
  return tab.kind !== "normal";
}

// ---------------------------------------------------------------- reducer

/** One event in, the next model and the Chrome effects out. Never mutates `model`. */
export function reduceDeck(model: DeckModel, event: DeckEvent, ctx: DeckContext): DeckResult {
  const draft = new Draft(structuredClone(model), ctx);
  draft.apply(event);
  settleSplits(draft.model.state);
  settleOrder(draft.model.state);
  draft.endSplits(model.state.splits ?? []);
  return { model: draft.model, effects: draft.effects };
}

class Draft {
  readonly effects: DeckEffect[] = [];

  constructor(
    readonly model: DeckModel,
    private readonly ctx: DeckContext,
  ) {}

  private get state(): DeckState {
    return this.model.state;
  }

  private get session(): DeckSession {
    return this.model.session;
  }

  apply(event: DeckEvent): void {
    switch (event.type) {
      case "open": {
        this.open(event.deckTabId, event.windowId);
        if (this.tab(event.deckTabId)) this.dropNewTab(event.replaceChromeTabId);
        return;
      }
      case "openAll": {
        const ids = event.deckTabIds.filter((id) => this.tab(id));
        const shown = ids.at(-1);
        if (!shown) return;
        // The one to look at first; the others load behind it.
        this.open(shown, event.windowId);
        this.dropNewTab(event.replaceChromeTabId);
        this.load(
          ids.filter((id) => id !== shown),
          event.windowId,
        );
        return;
      }
      case "load":
        return this.load(event.deckTabIds, event.windowId);
      case "closeOrUnload":
        return this.closeOrUnload(event);
      case "split":
        return this.split(event);
      case "unsplit":
        return this.unsplit(event.deckTabId);
      case "chromeSplits":
        return this.chromeSplits(event);
      case "pin":
        return this.pin(event.deckTabIds);
      case "unpin":
        return this.unpin(event.deckTabIds, event.spaceId);
      case "move":
        return this.move(event.deckTabIds, event.to);
      case "reorder":
        return this.reorder(event.deckTabIds);
      case "arrange":
        return this.arrange(event.spaceId, event.pinned, event.normal);
      case "unload":
        return this.unload(event.deckTabIds);
      case "resetPinnedUrl":
        return this.resetPinnedUrl(event.deckTabId);
      case "resetPinsForSession":
        return this.resetPinsForSession();
      case "setPinnedUrl":
        return this.setPinnedUrl(event.deckTabId, event.url);
      case "removeTabs":
        return this.removeTabs(event.deckTabIds.flatMap((id) => this.tab(id) ?? []));
      case "reopenClosedTab":
        return this.reopenClosedTab(event.windowId);
      case "newTab":
        return this.newTab(event);
      case "duplicate":
        return this.duplicate(event.deckTabIds, event.windowId, event.open);
      case "renameTab":
        return this.renameTab(event.deckTabId, event.name);
      case "createFolder":
        return this.createFolder(event.spaceId, event.name, event.pinned, event.parentId);
      case "renameFolder":
        return this.renameFolder(event.folderId, event.name);
      case "deleteFolder":
        return this.deleteFolder(event.folderId);
      case "placeFolder":
        return this.placeFolder(event.folderId, event.pinned, event.beforeFolderId, event.spaceId);
      case "place":
        return this.place(event);
      case "newTabInFolder":
        return this.newTabInFolder(event.folderId, event.windowId);
      case "newTabOpened":
        this.session.newTabFolders = {
          ...this.session.newTabFolders,
          [event.chromeTabId]: event.folderId,
        };
        return;
      case "toggleFolder":
        return this.toggleFolder(event.folderId);
      case "createSpace":
        return this.createSpace(event.name, event.icon, event.windowId);
      case "renameSpace":
        return this.renameSpace(event.spaceId, event.name);
      case "setSpaceIcon":
        return this.setSpaceIcon(event.spaceId, event.icon);
      case "setSpaceLook":
        return this.setSpaceLook(event.spaceId, event.look);
      case "stepSpace":
        return this.stepSpace(event.windowId, event.step);
      case "deleteSpace":
        return this.deleteSpace(event.spaceId);
      case "showDemoSpace":
        return this.showDemoSpace(event);
      case "dropDemoSpace":
        return this.dropDemoSpace(event);
      case "chromeNavigated":
        return this.chromeNavigated(event.chromeTabId, event.url, event.byItself);
      case "switchSpace":
        return this.switchSpace(event.windowId, event.spaceId);
      case "reuseTab":
        return this.reuseTab(event);
      case "linked":
        return this.linked(event.deckTabId, event.chromeTabId, event.windowId);
      case "placeholderLinked":
        return this.placeholderLinked(
          event.deckTabId,
          event.chromeTabId,
          event.windowId,
          event.active ?? true,
        );
      case "chromeTabChanged":
        return this.chromeTabChanged(event);
      case "chromeTabActivated":
        return this.chromeTabActivated(event.chromeTabId, event.windowId);
      case "chromeTabRemoved":
        return this.chromeTabRemoved(event);
      case "chromeTabAttached":
        return this.chromeTabAttached(event.chromeTabId, event.windowId);
      case "chromeTabReplaced":
        return this.chromeTabReplaced(event.addedChromeTabId, event.removedChromeTabId);
      case "chromeTabFound":
        return this.chromeTabFound(event);
      case "chromeTabPinned":
        return this.chromeTabPinned(event.chromeTabId);
      case "windowFocused":
        return this.windowFocused(event.windowId);
      case "windowOpened":
        return this.windowOpened(event.windowId);
      case "windowClosed":
        return this.windowClosed(event.windowId);
    }
  }

  // ------------------------------------------------------------ helpers

  private tab(id: string): DeckTab | undefined {
    return findTab(this.state, id);
  }

  private link(id: string) {
    return this.session.links[id];
  }

  private unlink(id: string): void {
    delete this.session.links[id];
    if (this.session.homes) delete this.session.homes[id];
  }

  private view(windowId: number) {
    const key = String(windowId);
    this.session.windows[key] ??= {};
    return this.session.windows[key];
  }

  private placeholder(chromeTabId: number) {
    return this.session.placeholders[String(chromeTabId)];
  }

  /** Removes the placeholders of `deckTabId`, all of them or only those in one window. */
  private dropPlaceholders(deckTabId: string, windowId?: number): void {
    for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
      if (placeholder.deckTabId !== deckTabId) continue;
      if (windowId != null && placeholder.windowId !== windowId) continue;
      delete this.session.placeholders[chromeTabId];
      this.effects.push({ kind: "removeTab", chromeTabId: Number(chromeTabId) });
    }
  }

  private removeTabRow(id: string): void {
    const gone = this.tab(id);
    if (gone) this.rememberClosed(gone);
    this.dropRow(id);
  }

  /** Takes the row away, without a way to reopen it. */
  private dropRow(id: string): void {
    this.state.tabs = this.state.tabs.filter((row) => row.id !== id);
    this.unlink(id);
    this.dropPlaceholders(id);
    this.effects.push({ kind: "forgetTab", deckTabId: id });
  }

  /** Deck's own reopen stack: every row that leaves for good is remembered, loaded or not. */
  private rememberClosed(tab: DeckTab): void {
    const stack = (this.state.closedTabs ??= []);
    const at = stack.findIndex((row) => row.id === tab.id);
    if (at >= 0) stack.splice(at, 1);
    stack.push({ ...tab });
    if (stack.length > MAX_CLOSED_TABS) stack.splice(0, stack.length - MAX_CLOSED_TABS);
  }

  /**
   * Bring the last closed tab back where it was, as far as it still exists:
   * its folder decides its section, a gone space falls back to the window's.
   */
  private reopenClosedTab(windowId: number): void {
    const stack = this.state.closedTabs ?? [];
    const closed = stack.pop();
    if (!closed) return;
    const tab: DeckTab = { ...closed };
    const folder = tab.folderId
      ? this.state.folders.find((row) => row.id === tab.folderId)
      : undefined;
    if (tab.folderId && !folder) delete tab.folderId;
    if (folder) {
      tab.kind = folder.pinned === false ? "normal" : "pinned";
      tab.spaceId = folder.spaceId;
    }
    if (tab.kind === "essential") delete tab.spaceId;
    else if (!tab.spaceId || !this.state.spaces.some((space) => space.id === tab.spaceId)) {
      tab.spaceId =
        windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId ?? this.state.spaces[0]?.id;
    }
    if (this.tab(tab.id)) tab.id = this.ctx.newId();
    this.state.tabs.push(tab);
    this.open(tab.id, windowId);
  }

  /**
   * A copy sits right after its original, in the same section and folder. An
   * essential's copy is a normal tab: the grid has a fixed size. Timers, todos,
   * tags and status stay with the original. Copies that do not open are loaded
   * in the background when their original is loaded, else they stay unloaded.
   */
  private duplicate(ids: string[], windowId: number, open: boolean): void {
    const spaceId =
      windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId ?? this.state.spaces[0]?.id;
    const fromEssentials: DeckTab[] = [];
    const copies: { copy: DeckTab; loaded: boolean }[] = [];
    for (const id of ids) {
      const tab = this.tab(id);
      if (!tab) continue;
      const row = { ...tab, id: this.ctx.newId(), lastUsed: 0 };
      let copy: DeckTab = row;
      if (tab.kind === "essential") {
        if (!spaceId) continue;
        copy = asKind(row, "normal", spaceId);
        fromEssentials.push(copy);
      } else {
        this.state.tabs.splice(this.state.tabs.indexOf(tab) + 1, 0, copy);
      }
      copies.push({ copy, loaded: this.link(id) !== undefined });
      this.effects.push({ kind: "copyTabRoutes", fromDeckTabId: id, toDeckTabId: copy.id });
    }
    this.insertAtTop(fromEssentials, (row) => row.kind === "normal" && row.spaceId === spaceId);
    const shown = open ? copies.at(-1) : undefined;
    for (const { copy, loaded } of copies) {
      if (copy === shown?.copy || !loaded) continue;
      this.effects.push({
        kind: "createTab",
        deckTabId: copy.id,
        windowId,
        url: copy.url,
        active: false,
      });
    }
    if (shown) this.open(shown.copy.id, windowId);
  }

  private newTab(event: Extract<DeckEvent, { type: "newTab" }>): void {
    const { deckTabId, url, windowId, active } = event;
    const spaceId = windowSpaceId(this.session, windowId) ?? this.ensureWindowSpace(windowId);
    if (!spaceId) return;
    const tab: DeckTab = { id: deckTabId, url, title: url, kind: "normal", spaceId, lastUsed: 0 };
    this.insertAtTop([tab], (row) => row.kind === "normal" && row.spaceId === spaceId);
    if (active) this.open(deckTabId, windowId);
    else this.effects.push({ kind: "createTab", deckTabId, windowId, url, active });
  }

  private showSpace(windowId: number, spaceId: string): void {
    this.view(windowId).spaceId = spaceId;
    this.state.lastSpaceId = spaceId;
  }

  /**
   * Remember the tab on screen for its space (an essential counts for the
   * window's current space), so switching away and back lands on it again
   * rather than on the space's most recent tab.
   */
  private rememberActive(windowId: number, tab: DeckTab): void {
    const spaceId = tab.spaceId ?? windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    if (!spaceId) return;
    const view = this.view(windowId);
    view.activeBySpace = { ...view.activeBySpace, [spaceId]: tab.id };
  }

  /** Insert `tabs` at the top of a list (before its first tab), or at the end when it is empty. */
  private insertAtTop(tabs: DeckTab[], inList: (tab: DeckTab) => boolean): void {
    const index = this.state.tabs.findIndex(inList);
    if (index === -1) this.state.tabs.push(...tabs);
    else this.state.tabs.splice(index, 0, ...tabs);
  }

  private insertBefore(tabs: DeckTab[], beforeId: string | undefined): void {
    const index = beforeId ? this.state.tabs.findIndex((tab) => tab.id === beforeId) : -1;
    if (index === -1) this.state.tabs.push(...tabs);
    else this.state.tabs.splice(index, 0, ...tabs);
  }

  private touch(tab: DeckTab): void {
    tab.lastUsed = Math.max(this.ctx.now, tab.lastUsed + 1);
  }

  // ------------------------------------------------------------ open

  private load(ids: readonly string[], windowId: number): void {
    for (const id of ids) {
      const tab = this.tab(id);
      if (!tab || this.link(id)) continue;
      this.effects.push({
        kind: "createTab",
        deckTabId: id,
        windowId,
        url: tab.url,
        active: false,
      });
    }
  }

  /** The New Tab page a tab was opened from, which makes way for it. */
  private dropNewTab(chromeTabId: number | undefined): void {
    if (chromeTabId == null || findTabByChromeId(this.model, chromeTabId)) return;
    if (this.placeholder(chromeTabId)) return;
    this.effects.push({ kind: "removeTab", chromeTabId });
  }

  /**
   * Put the tab on screen in `windowId`: focus it there, pull it over from
   * the window it is live in (leaving a placeholder if it was on screen
   * there), or load it.
   */
  private open(deckTabId: string, windowId: number, leaving?: ReadonlySet<string>): void {
    this.show(deckTabId, windowId);
    // Its other half comes along, except one that is on its way out.
    const split = splitOf(this.state, deckTabId);
    const partner = partnerOf(this.state, deckTabId);
    if (!split || !partner || leaving?.has(partner) || !this.tab(partner)) return;
    if (this.link(partner)) this.bring(partner, windowId);
    else this.load([partner], windowId);
    this.dropPlaceholders(partner, windowId);
    this.effects.push({ kind: "splitTabs", deckTabIds: [...split] });
  }

  private show(deckTabId: string, windowId: number): void {
    const tab = this.tab(deckTabId);
    if (!tab) return;
    this.touch(tab);
    if (tab.spaceId) this.showSpace(windowId, tab.spaceId);
    const link = this.link(tab.id);
    if (!link) {
      this.effects.push({
        kind: "createTab",
        deckTabId: tab.id,
        windowId,
        url: tab.url,
        active: true,
      });
      this.dropPlaceholders(tab.id, windowId);
      return;
    }
    const moved = this.bring(tab.id, windowId);
    this.effects.push({ kind: "activateTab", chromeTabId: link.chromeTabId, windowId });
    this.view(windowId).activeChromeTabId = link.chromeTabId;
    this.dropPlaceholders(tab.id, windowId);
    // Opening the placeholder in the other window can raise that window
    // (Windows does); focus stays where the user just clicked.
    if (moved) this.effects.push({ kind: "focusWindow", windowId });
  }

  /** Pulls a loaded tab over from another window, which keeps it stale. False: it is here. */
  private bring(id: string, windowId: number): boolean {
    const link = this.link(id);
    if (!link || link.windowId === windowId) return false;
    const from = link.windowId;
    // On screen there or not.
    this.effects.push({
      kind: "createPlaceholder",
      deckTabId: id,
      windowId: from,
      chromeTabId: link.chromeTabId,
      active: this.session.windows[String(from)]?.activeChromeTabId === link.chromeTabId,
    });
    this.effects.push({ kind: "moveTabs", chromeTabIds: [link.chromeTabId], windowId });
    link.windowId = windowId;
    this.session.movedAt = this.ctx.now;
    return true;
  }

  // ------------------------------------------------------------ split view

  private split({ deckTabId, withId, side, windowId }: Extract<DeckEvent, { type: "split" }>) {
    const target = this.tab(withId);
    if (deckTabId === withId || !this.tab(deckTabId) || !target?.spaceId) return;
    if (target.kind === "essential") return;
    if (splitOf(this.state, withId)) return;
    this.unsplit(deckTabId);
    this.move([deckTabId], {
      section: target.kind,
      spaceId: target.spaceId,
      ...(target.folderId ? { folderId: target.folderId } : {}),
    });
    const pair: Split = side === "left" ? [deckTabId, withId] : [withId, deckTabId];
    this.joinSplit(pair, withId);
    this.open(deckTabId, windowId);
  }

  /** `anchorId` keeps its place in the list; the other one comes beside it. */
  private joinSplit(pair: Split, anchorId: string): void {
    const other = this.tab(pair[0] === anchorId ? pair[1] : pair[0])!;
    this.state.tabs = this.state.tabs.filter((tab) => tab !== other);
    const at = this.state.tabs.findIndex((tab) => tab.id === anchorId);
    this.state.tabs.splice(pair[0] === anchorId ? at + 1 : at, 0, other);
    // In the list's own order too, or a folder could end up between the two.
    for (const [key, ids] of Object.entries(this.state.order ?? {})) {
      const rest = ids.filter((id) => id !== other.id);
      const place = rest.indexOf(anchorId);
      if (place !== -1) rest.splice(pair[0] === anchorId ? place + 1 : place, 0, other.id);
      this.state.order![key] = rest;
    }
    this.state.splits = [...(this.state.splits ?? []), pair];
  }

  private unsplit(id: string): void {
    this.state.splits = this.state.splits?.filter((split) => !split.includes(id));
  }

  private chromeSplits(event: Extract<DeckEvent, { type: "chromeSplits" }>): void {
    const deckId = (chromeTabId: number) => findTabIdByChromeId(this.session, chromeTabId);
    const pairs = event.pairs.flatMap(([left, right]): Split[] => {
      const [a, b] = [deckId(left), deckId(right)];
      return a && b ? [[a, b]] : [];
    });
    const ended = event.ended != null ? deckId(event.ended) : undefined;
    if (ended) {
      const here = new Set(event.tabIds.flatMap((id) => deckId(id) ?? []));
      this.state.splits = this.state.splits?.filter(
        ([left, right]) =>
          (left !== ended && right !== ended) ||
          !(here.has(left) && here.has(right)) ||
          pairs.some((pair) => pair.includes(left) && pair.includes(right)),
      );
    }
    for (const pair of pairs) {
      const [left, right] = pair.map((id) => this.tab(id));
      const known = pair.some((id) => splitOf(this.state, id));
      // An essential has a tile, not a row: such a split is only Chrome's.
      if (known || !left?.spaceId || !right || left.kind === "essential") continue;
      if (right.kind === "essential") continue;
      this.move([right.id], {
        section: left.kind,
        spaceId: left.spaceId,
        ...(left.folderId ? { folderId: left.folderId } : {}),
      });
      this.joinSplit(pair, left.id);
    }
  }

  /** Pairs that ended in this step end in Chrome too. */
  endSplits(before: readonly Split[]): void {
    for (const [left, right] of before) {
      if (splitOf(this.state, left)?.includes(right)) continue;
      const links = [this.link(left), this.link(right)];
      if (links[0] && links[1]) {
        this.effects.push({
          kind: "unsplitTabs",
          chromeTabIds: [links[0].chromeTabId, links[1].chromeTabId],
        });
      }
    }
  }

  // ------------------------------------------------------------ Ctrl+W

  private closeOrUnload(event: Extract<DeckEvent, { type: "closeOrUnload" }>): void {
    let tab: DeckTab | undefined;
    if (event.deckTabId) tab = this.tab(event.deckTabId);
    else if (event.chromeTabId != null) {
      const placeholder = this.placeholder(event.chromeTabId);
      tab = placeholder
        ? this.tab(placeholder.deckTabId)
        : findTabByChromeId(this.model, event.chromeTabId);
    }
    // Not a Deck tab: Deck's New Tab page. Ctrl+W does nothing there.
    if (!tab) return;
    const link = this.link(tab.id);
    // The key, on the pin itself: one that browsed away goes home first.
    if (link && link.chromeTabId === event.chromeTabId && !this.isHome(tab)) {
      this.resetPinnedUrl(tab.id);
      return;
    }
    if (event.active) this.land(tab, event.windowId);
    if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
    // This window is done with the tab; other windows keep a pin's placeholder.
    if (isKept(tab)) this.dropPlaceholders(tab.id, event.windowId);
    this.dropOrUnload(tab);
  }

  /**
   * At its pinned URL. Or where that led by itself when Deck just sent the tab there (a
   * redirect, a login), or a pin whose page always moves on could never be closed.
   */
  private isHome(tab: DeckTab): boolean {
    if (!isKept(tab) || !tab.pinnedUrl || sameAddress(tab.url, tab.pinnedUrl)) return true;
    return this.session.homes?.[tab.id] === tab.url;
  }

  /** The tab is on its way to its pinned URL. */
  private sentHome(id: string): void {
    this.session.homes = { ...this.session.homes, [id]: "" };
  }

  /** `byItself`: the page moved on, not the user. */
  private chromeNavigated(chromeTabId: number, url: string, byItself: boolean): void {
    const id = findTabIdByChromeId(this.session, chromeTabId);
    const { homes } = this.session;
    const home = id ? homes?.[id] : undefined;
    if (!id || !homes || home === undefined || home === url) return;
    // The first page is the pinned URL itself, or where its server sent it.
    if (home === "" || byItself) homes[id] = url;
    else delete homes[id];
  }

  /** Ctrl+W's landing spot, opened before the current tab goes (story 4). */
  private land(leaving: DeckTab, windowId: number, excludeIds?: ReadonlySet<string>): void {
    const spaceId = windowSpaceId(this.session, windowId) ?? leaving.spaceId;
    const gone = new Set([leaving.id, ...(excludeIds ?? [])]);
    // Half a split closed: the other half has the screen.
    const partner = partnerOf(this.state, leaving.id);
    if (partner && !gone.has(partner) && this.link(partner)?.windowId === windowId) {
      this.open(partner, windowId, gone);
      return;
    }
    const landing = ctrlWLanding({
      leaving,
      spaceTabs: spaceTabs(this.state, spaceId),
      isLoaded: (id) => this.link(id) != null,
      excludeIds,
    });
    if (landing) this.open(landing.id, windowId, gone);
    else this.effects.push({ kind: "openNewTab", windowId });
  }

  /** A normal tab closes everywhere; a pin unloads and keeps its placeholders. */
  private dropOrUnload(tab: DeckTab): void {
    if (isKept(tab)) {
      this.unlink(tab.id);
      backToPin(tab);
      return;
    } else this.removeTabRow(tab.id);
  }

  private unload(ids: string[]): void {
    // Landing must not reopen a tab that is itself being unloaded in this batch.
    const batch = new Set(ids);
    for (const id of ids) {
      const tab = this.tab(id);
      const link = tab ? this.link(tab.id) : undefined;
      if (!tab || !link) continue;
      const onScreen = this.view(link.windowId).activeChromeTabId === link.chromeTabId;
      this.unlink(tab.id);
      if (onScreen) this.land(tab, link.windowId, batch);
      this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
    }
  }

  private arrange(spaceId: string, pinned: string[], normal: string[]): void {
    // An essential, or a tab dragged over from another space (the sidebar
    // switches space while dragging), joins this space.
    const inSpace = (id: string) => this.tab(id) != null;
    const pins = pinned.filter(inSpace);
    const rest = normal.filter(inSpace);
    const elsewhere = (id: string) => this.tab(id)?.spaceId !== spaceId;
    const toPin = pins.filter(
      (id) => this.tab(id)?.kind !== "pinned" || this.tab(id)?.folderId || elsewhere(id),
    );
    const toUnpin = rest.filter(
      (id) => this.tab(id)?.kind !== "normal" || this.tab(id)?.folderId || elsewhere(id),
    );
    if (toPin.length > 0) this.move(toPin, { section: "pinned", spaceId });
    if (toUnpin.length > 0) this.move(toUnpin, { section: "normal", spaceId });
    if (pins.length > 0) this.reorder(pins);
    if (rest.length > 0) this.reorder(rest);
  }

  private reorder(ids: string[]): void {
    const wanted = new Set(ids);
    const moving = ids.flatMap((id) => {
      const tab = this.tab(id);
      return tab ? [tab] : [];
    });
    if (moving.length !== wanted.size) return;
    let next = 0;
    this.state.tabs = this.state.tabs.map((tab) => (wanted.has(tab.id) ? moving[next++]! : tab));
  }

  // ------------------------------------------------------------ pins

  private pin(ids: string[]): void {
    for (const id of ids) {
      const tab = this.tab(id);
      if (tab?.kind !== "normal" || !tab.spaceId) continue;
      this.move([tab.id], { section: "pinned", spaceId: tab.spaceId });
    }
  }

  private unpin(ids: string[], spaceId: string | undefined): void {
    for (const id of ids) {
      const tab = this.tab(id);
      if (!tab || tab.kind === "normal") continue;
      const target = tab.spaceId ?? spaceId ?? this.state.lastSpaceId ?? this.state.spaces[0]?.id;
      if (!target) continue;
      const list = (row: DeckTab) => row.kind === "normal" && row.spaceId === target;
      this.state.tabs = this.state.tabs.filter((row) => row.id !== id);
      this.insertAtTop([asKind(tab, "normal", target)], list);
    }
  }

  private move(ids: string[], to: MoveTarget): void {
    if (to.section === "essentials") {
      // Zen's grid: 4 columns by 3 rows. Essentials already there can reorder.
      let room = MAX_ESSENTIALS - this.state.tabs.filter((tab) => tab.kind === "essential").length;
      ids = ids.filter((id) => this.tab(id)?.kind === "essential" || room-- > 0);
      if (ids.length === 0) return;
    }
    const wanted = new Set(ids);
    if (to.beforeId && wanted.has(to.beforeId)) return;
    if (to.section !== "essentials" && !this.state.spaces.some((space) => space.id === to.spaceId))
      return;
    const folder =
      to.section !== "essentials" && to.folderId
        ? this.state.folders.find((row) => row.id === to.folderId && row.spaceId === to.spaceId)
        : undefined;
    if (to.section !== "essentials" && to.folderId && !folder) return;
    // A folder decides its tabs' kind, whatever section was asked for.
    const section = folder ? (folder.pinned === false ? "normal" : "pinned") : to.section;
    const moving = this.state.tabs.filter((tab) => wanted.has(tab.id));
    if (moving.length === 0) return;
    this.state.tabs = this.state.tabs.filter((tab) => !wanted.has(tab.id));
    const moved = moving.map((tab) => {
      if (to.section === "essentials") return asKind(tab, "essential", undefined);
      const kinded = asKind(tab, section === "normal" ? "normal" : "pinned", to.spaceId);
      return folder ? { ...kinded, folderId: folder.id } : kinded;
    });
    this.insertBefore(moved, to.beforeId);
  }

  private renameTab(id: string, name: string): void {
    const tab = this.tab(id);
    if (!tab) return;
    const cleaned = name.trim().replace(/\s+/g, " ");
    if (cleaned) tab.name = cleaned;
    else delete tab.name;
  }

  private resetPinnedUrl(id: string): void {
    const tab = this.tab(id);
    if (!tab?.pinnedUrl || tab.url === tab.pinnedUrl) return;
    tab.url = tab.pinnedUrl;
    const link = this.link(id);
    if (!link) return;
    this.sentHome(id);
    this.effects.push({ kind: "navigateTab", chromeTabId: link.chromeTabId, url: tab.url });
  }

  /** Pins and essentials return to the page they remember, as after closing one. */
  private resetPinsForSession(): void {
    for (const tab of this.state.tabs) {
      if (!isKept(tab) || !tab.pinnedUrl || tab.url === tab.pinnedUrl) continue;
      backToPin(tab);
      const link = this.link(tab.id);
      if (!link) continue;
      this.sentHome(tab.id);
      this.effects.push({ kind: "navigateTab", chromeTabId: link.chromeTabId, url: tab.url });
    }
  }

  private setPinnedUrl(id: string, url: string | undefined): void {
    const tab = this.tab(id);
    if (!tab || tab.kind === "normal") return;
    const next = (url ?? tab.url).trim();
    if (!next) return;
    tab.pinnedUrl = next;
    if (next === tab.url) {
      tab.pinnedTitle = tab.title;
      if (tab.favicon) tab.pinnedFavicon = tab.favicon;
      else delete tab.pinnedFavicon;
    } else {
      delete tab.pinnedTitle;
      delete tab.pinnedFavicon;
      // Not loaded: it already shows the new pinned page.
      if (!this.link(id)) backToPin(tab);
    }
  }

  // ------------------------------------------------------------ folders

  private createFolder(spaceId: string, name: string, pinned = true, parentId?: string): void {
    const cleaned = cleanName(name);
    if (!cleaned || !this.state.spaces.some((space) => space.id === spaceId)) return;
    const parent = parentId ? this.state.folders.find((row) => row.id === parentId) : undefined;
    const id = this.ctx.newId();
    if (parentId && (!parent || !fitsInFolder(this.state.folders, id, parentId))) return;
    const folder: DeckFolder = {
      id,
      spaceId: parent?.spaceId ?? spaceId,
      ...(parent ? { parentId: parent.id } : {}),
      name: cleaned,
      collapsed: false,
      pinned: parent ? parent.pinned !== false : pinned,
    };
    this.state.folders.push(folder);
  }

  private renameFolder(id: string, name: string): void {
    const folder = this.state.folders.find((row) => row.id === id);
    const cleaned = cleanName(name);
    if (folder && cleaned) folder.name = cleaned;
  }

  /** The folder, the folders in it and all their tabs go. A window showing one of them lands first. */
  private deleteFolder(id: string): void {
    const gone = new Set(folderBranch(this.state.folders, id).map((folder) => folder.id));
    if (gone.size === 0) return;
    this.state.folders = this.state.folders.filter((folder) => !gone.has(folder.id));
    this.removeTabs(this.state.tabs.filter((tab) => tab.folderId && gone.has(tab.folderId)));
  }

  /**
   * Deletes the rows and their Chrome tabs and placeholders. A window showing
   * one of them lands elsewhere first (story 4's rule).
   */
  private removeTabs(doomed: DeckTab[]): void {
    if (doomed.length === 0) return;
    // Remember before the rows go (removeTabRow below then finds nothing to remember).
    for (const tab of doomed) this.rememberClosed(tab);
    const doomedIds = new Set(doomed.map((tab) => tab.id));
    this.state.tabs = this.state.tabs.filter((tab) => !doomedIds.has(tab.id));
    for (const [key, view] of Object.entries(this.session.windows)) {
      const shown = view.activeChromeTabId;
      if (shown == null) continue;
      const deckTabId =
        this.placeholder(shown)?.deckTabId ?? findTabIdByChromeId(this.session, shown);
      const leaving = doomed.find((tab) => tab.id === deckTabId);
      if (leaving) this.land(leaving, Number(key));
    }
    for (const tab of doomed) {
      const link = this.link(tab.id);
      if (link) this.effects.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
      for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
        if (placeholder.deckTabId === tab.id) {
          this.effects.push({ kind: "removeTab", chromeTabId: Number(chromeTabId) });
        }
      }
      this.removeTabRow(tab.id);
    }
  }

  /** Beside `beforeFolderId`, in whatever list that is in; else last on that side of the divider. */
  private placeFolder(
    id: string,
    pinned: boolean,
    beforeFolderId: string | undefined,
    spaceId?: string,
  ): void {
    const folder = this.state.folders.find((row) => row.id === id);
    const before = this.state.folders.find((row) => row.id === beforeFolderId);
    if (!folder || (beforeFolderId && !before)) return;
    this.place({
      type: "place",
      item: { folderId: id },
      spaceId: before?.spaceId ?? spaceId ?? folder.spaceId,
      section: (before?.pinned ?? pinned) ? "pinned" : "normal",
      ...(before?.parentId ? { parentId: before.parentId } : {}),
      ...(before ? { beforeId: before.id } : {}),
    });
  }

  private place(event: Extract<DeckEvent, { type: "place" }>): void {
    const { item, parentId, beforeId } = event;
    const parent = parentId ? this.state.folders.find((row) => row.id === parentId) : undefined;
    if (parentId && !parent) return;
    const spaceId = parent?.spaceId ?? event.spaceId;
    if (!this.state.spaces.some((space) => space.id === spaceId)) return;
    // A folder decides the section of what is in it.
    const section: Section = parent
      ? parent.pinned === false
        ? "normal"
        : "pinned"
      : event.section;

    let ids: string[];
    if ("folderId" in item) {
      const folder = this.state.folders.find((row) => row.id === item.folderId);
      if (!folder || beforeId === folder.id) return;
      if (!fitsInFolder(this.state.folders, folder.id, parentId)) return;
      if (parentId) folder.parentId = parentId;
      else delete folder.parentId;
      this.moveBranch(folder.id, spaceId, section);
      ids = [folder.id];
    } else {
      ids = item.deckTabIds.filter((id) => this.tab(id));
      if (ids.length === 0 || (beforeId && ids.includes(beforeId))) return;
      // One half put somewhere by itself is taken out of its split, also in the same list.
      for (const id of ids) {
        const partner = partnerOf(this.state, id);
        if (partner && !ids.includes(partner)) this.unsplit(id);
      }
      this.move(ids, { section, spaceId, ...(parentId ? { folderId: parentId } : {}) });
    }

    const rest = listItems(this.state, spaceId, section, parentId)
      .map(deckItemId)
      .filter((id) => !ids.includes(id));
    const at = beforeId ? rest.indexOf(beforeId) : -1;
    rest.splice(at === -1 ? rest.length : at, 0, ...ids);
    this.reorder(rest.filter((id) => this.tab(id)));
    this.state.order = { ...this.state.order, [listKey(spaceId, section, parentId)]: rest };
  }

  /** The folder takes everything in it along to a space and a side of the divider. */
  private moveBranch(id: string, spaceId: string, section: Section): void {
    const branch = folderBranch(this.state.folders, id);
    for (const folder of branch) {
      folder.spaceId = spaceId;
      folder.pinned = section === "pinned";
    }
    const ids = new Set(branch.map((folder) => folder.id));
    this.state.tabs = this.state.tabs.map((tab) =>
      tab.folderId && ids.has(tab.folderId) && (tab.kind !== section || tab.spaceId !== spaceId)
        ? { ...asKind(tab, section, spaceId), folderId: tab.folderId }
        : tab,
    );
  }

  private toggleFolder(id: string): void {
    const folder = this.state.folders.find((row) => row.id === id);
    if (folder) folder.collapsed = !folder.collapsed;
  }

  private newTabInFolder(id: string, windowId: number): void {
    const folder = this.state.folders.find((row) => row.id === id);
    if (!folder) return;
    // In view, folder open, so it is clear where the page will go.
    for (const row of folderPath(this.state.folders, id)) row.collapsed = false;
    this.showSpace(windowId, folder.spaceId);
    this.effects.push({ kind: "openNewTab", windowId, folderId: id });
  }

  private forgetNewTab(chromeTabId: number): void {
    const { [String(chromeTabId)]: _gone, ...rest } = this.session.newTabFolders ?? {};
    if (Object.keys(rest).length > 0) this.session.newTabFolders = rest;
    else delete this.session.newTabFolders;
  }

  // ------------------------------------------------------------ spaces

  private createSpace(name: string, icon: string | undefined, windowId: number | undefined): void {
    const cleaned = cleanName(name);
    if (!cleaned) return;
    const space: DeckSpace = { id: this.ctx.newId(), name: cleaned };
    this.state.spaces.push(space);
    if (icon) this.setSpaceIcon(space.id, icon);
    if (windowId != null) this.switchSpace(windowId, space.id);
  }

  private renameSpace(id: string, name: string): void {
    const space = this.state.spaces.find((row) => row.id === id);
    const cleaned = cleanName(name);
    if (space && cleaned) space.name = cleaned;
  }

  private setSpaceIcon(id: string, icon: string): void {
    const space = this.state.spaces.find((row) => row.id === id);
    if (!space) return;
    const cleaned = icon.trim();
    if (cleaned && cleaned.length <= ICON_REF_MAX) space.icon = cleaned;
    else if (!cleaned) delete space.icon;
  }

  private setSpaceLook(id: string, look: SpaceLook | undefined): void {
    const space = this.state.spaces.find((row) => row.id === id);
    if (!space) return;
    if (look) space.look = look;
    else delete space.look;
  }

  private stepSpace(windowId: number, step: 1 | -1): void {
    const spaces = this.state.spaces;
    if (spaces.length < 2) return;
    const current = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    const at = Math.max(
      0,
      spaces.findIndex((space) => space.id === current),
    );
    const next = spaces[(at + step + spaces.length) % spaces.length];
    if (next) this.switchSpace(windowId, next.id);
  }

  /** Deletes the space with its tabs. The last space cannot be deleted. */
  private deleteSpace(id: string): void {
    if (this.state.spaces.length <= 1 || !this.state.spaces.some((space) => space.id === id))
      return;
    const closing: DeckEffect[] = [];
    for (const tab of this.state.tabs.filter((row) => row.spaceId === id)) {
      const link = this.link(tab.id);
      if (link) closing.push({ kind: "removeTab", chromeTabId: link.chromeTabId });
      this.removeTabRow(tab.id);
    }
    this.state.folders = this.state.folders.filter((folder) => folder.spaceId !== id);
    this.state.spaces = this.state.spaces.filter((space) => space.id !== id);
    if (this.state.lastSpaceId === id) this.state.lastSpaceId = this.state.spaces[0]?.id;
    const fallback = this.state.spaces[0]?.id;
    for (const [windowId, view] of Object.entries(this.session.windows)) {
      if (view.spaceId === id && fallback) this.switchSpace(Number(windowId), fallback, true);
    }
    // After the windows show something else, so none runs out of tabs.
    this.effects.push(...closing);
  }

  private isOnNewTab(windowId: number): boolean {
    const onScreen = this.view(windowId).activeChromeTabId;
    return (
      onScreen != null &&
      !findTabByChromeId(this.model, onScreen) &&
      !this.session.placeholders[String(onScreen)]
    );
  }

  private showDemoSpace(event: Extract<DeckEvent, { type: "showDemoSpace" }>): void {
    const { space, folders, tabs, windowId } = event;
    this.state.spaces.push(space);
    this.state.folders.push(...folders);
    this.state.tabs.push(...tabs);
    const view = this.view(windowId);
    const leaving = windowSpaceId(this.session, windowId);
    if (this.isOnNewTab(windowId)) {
      // The page that asked for it stays.
      if (leaving) view.newTabSpaces = [...new Set([...(view.newTabSpaces ?? []), leaving])];
      this.showSpace(windowId, space.id);
      return;
    }
    view.newTabSpaces = [...(view.newTabSpaces ?? []), space.id];
    this.switchSpace(windowId, space.id);
  }

  private dropDemoSpace(event: Extract<DeckEvent, { type: "dropDemoSpace" }>): void {
    const { spaceId, tabIds, backSpaceId } = event;
    if (!this.state.spaces.some((space) => space.id === spaceId)) return;
    const others = this.state.spaces.filter((space) => space.id !== spaceId);
    if (others.length === 0) {
      const space = { id: this.ctx.newId(), name: DEFAULT_SPACE_NAME };
      this.state.spaces.push(space);
      others.push(space);
    }
    const back = others.find((space) => space.id === backSpaceId) ?? others[0]!;
    const demo = new Set(tabIds);
    const own = this.state.tabs.filter((tab) => tab.spaceId === spaceId && !demo.has(tab.id));
    if (own.length > 0) {
      this.move(
        own.map((tab) => tab.id),
        { section: "normal", spaceId: back.id },
      );
    }
    for (const [windowId, view] of Object.entries(this.session.windows)) {
      if (view.spaceId === spaceId) this.switchSpace(Number(windowId), back.id, true);
    }
    // Also the ones made essential, which are in no space.
    this.removeTabs(this.state.tabs.filter((tab) => demo.has(tab.id)));
    this.deleteSpace(spaceId);
    this.state.closedTabs = (this.state.closedTabs ?? []).filter((tab) => !demo.has(tab.id));
  }

  /**
   * Show `spaceId` in the window with the tab that was on screen when it was left, pulled
   * from another window if needed, or Deck's New Tab when nothing is open there (story 9).
   */
  private switchSpace(windowId: number, spaceId: string, force = false): void {
    if (!this.state.spaces.some((space) => space.id === spaceId)) return;
    const leaving = windowSpaceId(this.session, windowId);
    if (!force && leaving === spaceId) return;
    // Left on a New Tab, a space comes back on a New Tab, not its last tab.
    const view = this.view(windowId);
    const onScreen = view.activeChromeTabId;
    const onNewTab = this.isOnNewTab(windowId);
    // Capture the tab on screen for the space being left, whatever path got
    // it there, so coming back lands on it again.
    if (leaving && leaving !== spaceId && !onNewTab && onScreen != null) {
      const onScreenTab = findTabByChromeId(this.model, onScreen);
      if (onScreenTab) this.rememberActive(windowId, onScreenTab);
    }
    const marked = new Set(view.newTabSpaces ?? []);
    if (leaving && leaving !== spaceId) {
      if (onNewTab) marked.add(leaving);
      else marked.delete(leaving);
    }
    const backToNewTab = marked.delete(spaceId);
    if (marked.size > 0) view.newTabSpaces = [...marked];
    else delete view.newTabSpaces;
    this.showSpace(windowId, spaceId);
    const landing = backToNewTab ? undefined : this.openTabOf(windowId, spaceId);
    if (landing) this.open(landing.id, windowId);
    // Already on one: it stays. A space being deleted took its tab off screen just now.
    else if (!onNewTab || force) this.effects.push({ kind: "openNewTab", windowId });
  }

  /**
   * The tab to show in a space: the one that was on screen when it was left (an essential
   * counts), else its most recent one. Only tabs that are open: going to a space loads none.
   */
  private openTabOf(windowId: number, spaceId: string): DeckTab | undefined {
    const rememberedId = this.view(windowId).activeBySpace?.[spaceId];
    const remembered = rememberedId ? this.tab(rememberedId) : undefined;
    const isHere = remembered?.kind === "essential" || remembered?.spaceId === spaceId;
    if (remembered && isHere && this.link(remembered.id)) return remembered;
    let best: DeckTab | undefined;
    for (const tab of this.state.tabs) {
      if (tab.spaceId !== spaceId || !this.link(tab.id)) continue;
      if (!best || tab.lastUsed > best.lastUsed) best = tab;
    }
    return best;
  }

  // ------------------------------------------------------------ Chrome events

  private linked(deckTabId: string, chromeTabId: number, windowId: number): void {
    if (!this.tab(deckTabId)) {
      // Closed while Chrome was still creating it.
      this.effects.push({ kind: "removeTab", chromeTabId });
      return;
    }
    this.session.links[deckTabId] = { chromeTabId, windowId };
  }

  private placeholderLinked(
    deckTabId: string,
    chromeTabId: number,
    windowId: number,
    active: boolean,
  ): void {
    if (!this.tab(deckTabId)) {
      this.effects.push({ kind: "removeTab", chromeTabId });
      return;
    }
    this.session.placeholders[String(chromeTabId)] = { deckTabId, windowId };
    if (active) this.view(windowId).activeChromeTabId = chromeTabId;
  }

  private chromeTabChanged(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): void {
    if (this.placeholder(event.chromeTabId)) return;
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (tab) {
      // Opened blank until its host overrides are in place: the page is still to come.
      if (event.url === "about:blank") return;
      if (event.url && !isPlaceholderUrl(event.url)) tab.url = event.url;
      if (this.session.newTabFolders?.[String(event.chromeTabId)]) {
        // Still its first page: a redirect is where the pin was meant to go.
        if (tab.pinnedUrl) tab.pinnedUrl = tab.url;
        if (event.title && !isAddress(event.title, tab.url)) this.forgetNewTab(event.chromeTabId);
      }
      if (event.title) tab.title = event.title;
      if (event.favicon) tab.favicon = event.favicon;
      // A pin on its pinned page keeps that page's title and icon for when it closes.
      if (tab.pinnedUrl && tab.url === tab.pinnedUrl) {
        if (event.title) tab.pinnedTitle = tab.title;
        if (event.favicon) tab.pinnedFavicon = event.favicon;
      }
      return;
    }
    if (isPlaceholderUrl(event.url)) return;
    if (event.external && this.reuseFor(event)) return;
    this.adopt(event);
  }

  /**
   * The tab that already shows a page: one of the window's own space (or an
   * essential) before any other, then the one used last.
   */
  private tabShowing(
    url: string,
    windowId: number,
    except: readonly string[],
  ): DeckTab | undefined {
    const target = normalizeComparableUrl(url);
    if (!target) return undefined;
    const spaceId = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    const here = new Set(spaceId ? spaceTabs(this.state, spaceId) : []);
    let match: DeckTab | undefined;
    for (const tab of this.state.tabs) {
      if (except.includes(tab.id) || normalizeComparableUrl(tab.url) !== target) continue;
      const better =
        !match ||
        (here.has(tab) === here.has(match) ? tab.lastUsed > match.lastUsed : here.has(tab));
      if (better) match = tab;
    }
    return match;
  }

  /** "Reuse tab": the new tab was already adopted as a row, which goes again. */
  private reuseTab(event: Extract<DeckEvent, { type: "reuseTab" }>): void {
    const opened = findTabByChromeId(this.model, event.chromeTabId);
    if (!opened) return;
    const source =
      event.sourceChromeTabId != null
        ? findTabByChromeId(this.model, event.sourceChromeTabId)
        : undefined;
    const match = this.tabShowing(event.url, event.windowId, [
      opened.id,
      ...(source ? [source.id] : []),
    ]);
    if (!match) return;
    // First, so the window never runs out of tabs. An unloaded tab loads anew
    // rather than taking this one over: it may have its own host overrides.
    this.open(match.id, event.windowId);
    this.dropRow(opened.id);
    this.effects.push({ kind: "removeTab", chromeTabId: event.chromeTabId });
  }

  /**
   * A tab without an opener (reopened, or from another extension) for a page
   * Deck already has: that tab shows it. A loaded one is brought here and the
   * new Chrome tab closes; an unloaded one takes the new Chrome tab as its own.
   */
  private reuseFor(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): boolean {
    const match = this.tabShowing(event.url, event.windowId, []);
    if (!match) return false;
    if (this.link(match.id)) {
      this.open(match.id, event.windowId);
      this.effects.push({ kind: "removeTab", chromeTabId: event.chromeTabId });
      return true;
    }
    this.session.links[match.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
    this.dropPlaceholders(match.id, event.windowId);
    // Chrome restores a whole window of them in the background; those were not used just now.
    if (event.active) {
      this.touch(match);
      if (match.spaceId) this.showSpace(event.windowId, match.spaceId);
    }
    match.url = event.url;
    if (event.title) match.title = event.title;
    return true;
  }

  /** A Chrome tab Deck did not create becomes a normal tab (story 6). */
  private adopt(event: Extract<DeckEvent, { type: "chromeTabChanged" }>): DeckTab | undefined {
    const spaceId =
      windowSpaceId(this.session, event.windowId) ?? this.ensureWindowSpace(event.windowId);
    if (!spaceId) return undefined;
    const tab: DeckTab = {
      id: this.ctx.newId(),
      url: event.url,
      title: event.title || event.url,
      kind: "normal",
      spaceId,
      lastUsed: event.active ? this.ctx.now : 0,
      ...(event.favicon ? { favicon: event.favicon } : {}),
    };
    const opener =
      event.openerChromeTabId != null
        ? findTabByChromeId(this.model, event.openerChromeTabId)
        : undefined;
    if (opener?.kind === "normal" && opener.spaceId === spaceId) {
      const index = this.state.tabs.indexOf(opener);
      this.state.tabs.splice(index + 1, 0, tab);
    } else {
      this.insertAtTop([tab], (row) => row.kind === "normal" && row.spaceId === spaceId);
    }
    this.session.links[tab.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
    const folderId = this.session.newTabFolders?.[String(event.chromeTabId)];
    const folder = this.state.folders.find((row) => row.id === folderId);
    if (!folder) return tab;
    const section = sectionOf(folder);
    const [first] = listItems(this.state, folder.spaceId, section, folder.id);
    this.place({
      type: "place",
      item: { deckTabIds: [tab.id] },
      spaceId: folder.spaceId,
      section,
      parentId: folder.id,
      ...(first ? { beforeId: deckItemId(first) } : {}),
    });
    return this.tab(tab.id);
  }

  private chromeTabActivated(chromeTabId: number, windowId: number): void {
    const view = this.view(windowId);
    const already = view.activeChromeTabId === chromeTabId;
    view.activeChromeTabId = chromeTabId;
    const placeholder = this.placeholder(chromeTabId);
    if (placeholder) {
      // Chrome echoing a placeholder Deck just opened (it is already the
      // window's active tab here): stay put. The user switching to it from
      // another tab: bring the live tab here.
      if (!already) this.open(placeholder.deckTabId, windowId);
      return;
    }
    const tab = findTabByChromeId(this.model, chromeTabId);
    if (!tab) return;
    this.touch(tab);
    if (tab.spaceId) this.showSpace(windowId, tab.spaceId);
    else this.state.lastSpaceId = windowSpaceId(this.session, windowId) ?? this.state.lastSpaceId;
    this.rememberActive(windowId, tab);
  }

  /** Chrome's ×, middle-click, "Close other tabs": the Ctrl+W rule, after the fact (story 5). */
  private chromeTabRemoved(event: Extract<DeckEvent, { type: "chromeTabRemoved" }>): void {
    const key = String(event.chromeTabId);
    this.forgetNewTab(event.chromeTabId);
    if (this.session.placeholders[key]) {
      delete this.session.placeholders[key];
      return;
    }
    const tab = findTabByChromeId(this.model, event.chromeTabId);
    if (!tab) return;
    const link = this.link(tab.id);
    this.unlink(tab.id);
    if (event.windowClosing) return;
    const wasActive =
      event.wasActive ??
      (link != null &&
        this.session.windows[String(link.windowId)]?.activeChromeTabId === event.chromeTabId);
    if (wasActive && link) this.land(tab, link.windowId);
    if (!isKept(tab)) this.removeTabRow(tab.id);
    // Closed by the user (not with its window): the pin goes back to its URL.
    else backToPin(tab);
  }

  private chromeTabAttached(chromeTabId: number, windowId: number): void {
    for (const link of Object.values(this.session.links)) {
      if (link.chromeTabId === chromeTabId) link.windowId = windowId;
    }
    const placeholder = this.placeholder(chromeTabId);
    if (placeholder) placeholder.windowId = windowId;
  }

  private chromeTabReplaced(added: number, removed: number): void {
    const folderId = this.session.newTabFolders?.[String(removed)];
    if (folderId) {
      this.forgetNewTab(removed);
      this.session.newTabFolders = { ...this.session.newTabFolders, [added]: folderId };
    }
    for (const link of Object.values(this.session.links)) {
      if (link.chromeTabId === removed) link.chromeTabId = added;
    }
    const placeholder = this.session.placeholders[String(removed)];
    if (placeholder) {
      delete this.session.placeholders[String(removed)];
      this.session.placeholders[String(added)] = placeholder;
    }
    for (const view of Object.values(this.session.windows)) {
      if (view.activeChromeTabId === removed) view.activeChromeTabId = added;
    }
  }

  private chromeTabFound(event: Extract<DeckEvent, { type: "chromeTabFound" }>): void {
    if (findTabByChromeId(this.model, event.chromeTabId) || this.placeholder(event.chromeTabId))
      return;
    if (event.active) this.view(event.windowId).activeChromeTabId = event.chromeTabId;
    if (isPlaceholderUrl(event.url)) return;
    const spaceId = windowSpaceId(this.session, event.windowId);
    const unloaded = (tab: DeckTab) => tab.url === event.url && this.link(tab.id) == null;
    const match =
      this.state.tabs.find(
        (tab) => unloaded(tab) && (tab.kind === "essential" || tab.spaceId === spaceId),
      ) ?? this.state.tabs.find(unloaded);
    if (event.pinned) this.effects.push({ kind: "unpinChromeTab", chromeTabId: event.chromeTabId });
    if (match) {
      this.session.links[match.id] = { chromeTabId: event.chromeTabId, windowId: event.windowId };
      if (event.title) match.title = event.title;
      return;
    }
    const { pinned, ...found } = event;
    const adopted = this.adopt({ ...found, type: "chromeTabChanged" });
    if (pinned && adopted?.spaceId)
      this.move([adopted.id], { section: "pinned", spaceId: adopted.spaceId });
  }

  private chromeTabPinned(chromeTabId: number): void {
    const tab = findTabByChromeId(this.model, chromeTabId);
    if (!tab) return;
    this.effects.push({ kind: "unpinChromeTab", chromeTabId });
    if (tab.kind === "normal" && tab.spaceId)
      this.move([tab.id], { section: "pinned", spaceId: tab.spaceId });
  }

  /** Focusing a window whose tab on screen is a placeholder pulls the live tab over. */
  private windowFocused(windowId: number | undefined): void {
    if (windowId == null) {
      delete this.session.focusedWindowId;
      return;
    }
    // The adapter reports the window that really has focus once Chrome's
    // events are quiet, and asks again while it shows a placeholder. Right
    // after Deck's own move that may be a window Chrome raised by itself, so
    // wait it out; the next report decides.
    this.session.focusedWindowId = windowId;
    if (this.ctx.now - (this.session.movedAt ?? 0) < MOVE_SETTLE_MS) return;
    const active = this.session.windows[String(windowId)]?.activeChromeTabId;
    const placeholder = active != null ? this.placeholder(active) : undefined;
    if (placeholder) this.open(placeholder.deckTabId, windowId);
  }

  private windowOpened(windowId: number): void {
    if (this.session.windows[String(windowId)]?.spaceId) return;
    this.ensureWindowSpace(windowId);
  }

  /** A new window shows the last space used (story 11). */
  private ensureWindowSpace(windowId: number): string | undefined {
    let spaceId = this.state.lastSpaceId ?? this.state.spaces[0]?.id;
    if (!spaceId) {
      const space: DeckSpace = { id: this.ctx.newId(), name: DEFAULT_SPACE_NAME };
      this.state.spaces.push(space);
      spaceId = space.id;
    }
    this.showSpace(windowId, spaceId);
    return spaceId;
  }

  /** Every tab in it unloads; nothing is removed from Deck (story 10). */
  private windowClosed(windowId: number): void {
    delete this.session.windows[String(windowId)];
    if (this.session.focusedWindowId === windowId) delete this.session.focusedWindowId;
    for (const [id, link] of Object.entries(this.session.links)) {
      if (link.windowId === windowId) this.unlink(id);
    }
    for (const [chromeTabId, placeholder] of Object.entries(this.session.placeholders)) {
      if (placeholder.windowId === windowId) delete this.session.placeholders[chromeTabId];
    }
    // Last window gone: the next start is a new session, so pins go home.
    // Another window still open keeps the pages they had browsed to.
    if (Object.keys(this.session.windows).length === 0) this.resetPinsForSession();
  }
}

/** The tab as another kind, with the fields that kind keeps (no folder on normal tabs, etc). */
/** A closed pin shows its pinned page again: URL, and its title and icon when known. */
function backToPin(tab: DeckTab): void {
  if (!tab.pinnedUrl || tab.url === tab.pinnedUrl) return;
  tab.url = tab.pinnedUrl;
  tab.title = tab.pinnedTitle ?? tab.pinnedUrl;
  if (tab.pinnedFavicon) tab.favicon = tab.pinnedFavicon;
  else delete tab.favicon;
}

function asKind(tab: DeckTab, kind: DeckTab["kind"], spaceId: string | undefined): DeckTab {
  const {
    folderId: _folder,
    pinnedUrl,
    pinnedTitle,
    pinnedFavicon,
    name,
    spaceId: _space,
    ...rest
  } = tab;
  const named = name ? { name } : {};
  if (kind === "normal") return { ...rest, ...named, kind, ...(spaceId ? { spaceId } : {}) };
  // Pinning remembers the page it is on now (Zen).
  const pin = pinnedUrl
    ? {
        pinnedUrl,
        ...(pinnedTitle ? { pinnedTitle } : {}),
        ...(pinnedFavicon ? { pinnedFavicon } : {}),
      }
    : {
        pinnedUrl: tab.url,
        pinnedTitle: tab.title,
        ...(tab.favicon ? { pinnedFavicon: tab.favicon } : {}),
      };
  const kept = { ...rest, kind, ...pin, ...named };
  return kind === "essential" ? kept : { ...kept, ...(spaceId ? { spaceId } : {}) };
}
