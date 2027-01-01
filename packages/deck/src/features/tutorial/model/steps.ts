import type { DisplaySettings } from "../../settings/model/display-settings";
import { gridsVisible } from "../../settings/model/complexity";
import { DEMO_LINK, DEMO_TODO } from "./demo";
import type { PopupSide } from "./place-card";
import type { SetKeys, TourShortcuts } from "./keys";

/** What decides which steps someone gets. */
export interface TutorialContext {
  app: "zen" | "chrome";
  settings: DisplaySettings;
  /** Chrome 155 and newer can show two tabs side by side. */
  splitView: boolean;
}

/** What the app passes in; the settings are read where the tutorial runs. */
export interface TutorialApp extends Omit<TutorialContext, "settings"> {
  /** What the texts call `{search}`, `{rename}` and so on. */
  shortcuts: TourShortcuts;
  /** The keys among those that are the browser's own. */
  readOwnKeys?: () => Promise<SetKeys>;
}

export const ZEN_TUTORIAL: TutorialApp = {
  app: "zen",
  splitView: false,
  shortcuts: {
    search: { command: "show-omnibar", fallback: "Alt+F" },
    rename: { command: "change-tab-label", fallback: "Alt+R" },
    timer: { command: "set-tab-timer", fallback: "Alt+T" },
    nextSpace: { fallback: "Ctrl+Alt+→" },
    previousSpace: { fallback: "Ctrl+Alt+←" },
  },
};

/** What a surface shows right now, for a step the user does themself. */
export interface TutorialView {
  query: string;
  tabMenuOpen: boolean;
  hostsOpen: boolean;
  /** Besides the tab on screen, which is always picked. */
  pickedTabs: number;
  timers: number;
  todos: number;
  coloured: number;
  pins: number;
  splits: number;
}

export const EMPTY_VIEW: TutorialView = {
  query: "",
  tabMenuOpen: false,
  hostsOpen: false,
  pickedTabs: 0,
  timers: 0,
  todos: 0,
  coloured: 0,
  pins: 0,
  splits: 0,
};

/** The search (Alt+F and New Tab), Chrome Deck's side panel, or the settings page. */
export type TutorialPlace = "search" | "panel" | "settings";

/**
 * Something on screen: a part of a tab's row, that row itself, a folder with its tabs, or
 * any element. The buttons of a row only show while it is selected, so a step with a `part` of
 * one keeps it selected.
 */
export interface Ring {
  /** A page of the tour's own space (`demo.ts`), by its title without "- Wikipedia". */
  row?: string;
  folder?: string;
  /** CSS selector, in the row when there is one. */
  part?: string;
  /** What it opens in that same row, which gets the ring for as long as it is there. */
  opens?: string;
}

/**
 * A text both apps show, or one for each. `backticks` show as keys, and a key the user can
 * change is named by what it does: `{search}` (`keys.ts`).
 */
type PerApp<T> = T | { zen: T; chrome: T };

export interface TutorialStep {
  id: string;
  place: PerApp<TutorialPlace>;
  title: string;
  text: PerApp<string>;
  /** Left out: everyone gets it. */
  when?: (context: TutorialContext) => boolean;
  /** What gets a ring. The popup stays clear of all of them. */
  rings?: readonly Ring[];
  /** Where the popup goes when what matters would otherwise be under it (`place-card.ts`). */
  popup?: PopupSide;
  /**
   * Open while the step is up: the list behind the `?` in the search field, which the popup
   * then stays clear of, or the host overrides.
   */
  shows?: "help" | "hosts";
  /** Filled in for the user when the step comes up. */
  prefill?: string;
  /** The user does this themself. Without one the popup only has Next. */
  task?: {
    text: string;
    /** `before` is how things were when the step started. */
    done: (now: TutorialView, before: TutorialView) => boolean;
  };
  /**
   * What it says once the user opened a tab during this step, which takes the search
   * away: Chrome Deck in a popup under its toolbar button, Zen Deck in the search, which
   * comes back over that tab.
   */
  opened?: { title: string; text: PerApp<string>; rings?: readonly Ring[] };
  /**
   * A chat message with a link, to try what Deck does with one. Clicking it opens the
   * link as another app would (`background/tab-opened.ts`), and then `opened` is shown.
   */
  message?: { from: string; text: string; url: string };
}

const testId = (id: string) => `[data-testid='${id}']`;
const SEARCH_FIELD: Ring = { part: testId("zen-search-input") };
const inChrome = ({ app }: TutorialContext) => app === "chrome";

/**
 * The tutorial, in order. Move a step by moving its entry; nothing else knows the
 * order. Steps whose `when` says no are skipped. What is on screen is fixed: the pages in
 * `demo.ts`, and what a step fills in.
 */
export const TUTORIAL: readonly TutorialStep[] = [
  {
    id: "welcome",
    place: "search",
    title: "Welcome to Deck",
    text: "A short tour of what you have turned on. It has a space of its own, with a few Wikipedia pages to play with. Your own tabs are safe, and this space goes away when you are done.",
  },
  {
    id: "find",
    place: "search",
    title: "Find any tab",
    text: "Type a part of its title or address. `octo` is enough for Octopus, even inside a folder. Normally this searches all your spaces.",
    prefill: "octo",
    rings: [{ row: "Octopus" }, SEARCH_FIELD],
  },
  {
    id: "open",
    place: "search",
    title: "Open it",
    text: "`Enter` opens the selected tab, `↑` and `↓` choose another one. The tour comes with you.",
    prefill: "rabbit",
    rings: [{ row: "Rabbit" }],
    // Opening it takes this popup away, so it is never seen as done.
    task: { text: "Press `Enter`, or click the tab “Rabbit”.", done: () => false },
    opened: {
      title: "There is your rabbit",
      text: {
        zen: "The search closes when you open a tab. `{search}` brings it back over any page, as it is now.",
        chrome:
          "The search works on top of any page too: press `{search}`. The tour goes on there.",
      },
    },
  },
  {
    id: "web",
    place: "search",
    title: "Search the web too",
    text: "No tab about this? `Shift+Enter` searches the web for it, or opens it when it is an address. You choose the search engine here.",
    prefill: "how fast is a rabbit",
    rings: [{ part: testId("zen-search-engine") }],
  },
  {
    // Not Rabbit: the tab on screen has its buttons at the top of the search instead.
    id: "rows",
    place: "search",
    title: "Buttons on a tab",
    text: "Point at a tab and its buttons appear, as here on “Pizza”: Copy link, for example. Choose which ones under Quick actions in Settings, or make your own.",
    rings: [{ row: "Pizza", part: testId("zen-tab-actions") }],
  },
  {
    id: "menu",
    place: "search",
    title: "The tab menu",
    text: "Everything you can do with a tab: rename, move to a folder, close and more.",
    when: ({ settings }) => settings.contextMenu,
    rings: [{ row: "Internal combustion engine" }],
    task: {
      text: "Right-click the tab “Internal combustion engine”.",
      done: (now, before) => now.tabMenuOpen && !before.tabMenuOpen,
    },
  },
  {
    id: "pick",
    place: "search",
    title: "Several tabs at once",
    text: "Right-click one of the picked tabs to copy their links, close them or move them together. The tab you are on is always picked too.",
    when: ({ settings }) => settings.contextMenu,
    rings: [{ row: "Pizza" }, { row: "Volcano" }],
    task: {
      text: "Hold `Ctrl` and click the tab “Pizza”, then the tab “Volcano”.",
      done: (now) => now.pickedTabs >= 2,
    },
  },
  {
    id: "folders",
    place: "search",
    title: "Folders",
    text: "Tabs in a folder are listed together, here Capybara and Octopus. Click “Animals” to fold it, and `in:Animals` searches only there.",
    when: ({ settings }) => settings.groupFolders,
    rings: [{ folder: "Animals" }],
  },
  {
    id: "spaces",
    place: "search",
    title: "Spaces and essentials",
    text: {
      zen: "These are your spaces. Click one to go there, or press `{nextSpace}` for the next and `{previousSpace}` for the previous one. Your essentials show as tiles on top of the list.",
      chrome:
        "Normally this lists the tabs of every space, with your essentials as tiles on top. `{nextSpace}` takes you to the next space and `{previousSpace}` to the previous one, or click one in the side panel.",
    },
    when: ({ settings }) => gridsVisible(settings),
    rings: [{ part: testId("zen-space-bar") }],
  },
  {
    id: "timers",
    place: "search",
    title: "Timers",
    text: "Pizza in the oven? Get a notification that brings you back to it. You can write `20m` or `friday at 5pm`. `{timer}` sets one on the tab you are on.",
    when: ({ settings }) => settings.timers,
    rings: [{ row: "Pizza", part: testId("zen-timer-button"), opens: testId("zen-timer-when") }],
    task: {
      text: "On the tab “Pizza”, press the clock and set `20m`.",
      done: (now, before) => now.timers > before.timers,
    },
  },
  {
    id: "colours",
    place: "search",
    title: "Colours",
    text: "What a status colour means is up to you: red can be urgent, or on hold. To see only the red tabs, search for `status:red`. It works for every colour.",
    when: ({ settings }) => settings.statusColors,
    rings: [{ row: "Volcano", part: testId("zen-status-button") }],
    task: {
      text: "On the tab “Volcano”, press the traffic light and choose red.",
      done: (now, before) => now.coloured > before.coloured,
    },
  },
  {
    id: "todos",
    place: "search",
    title: "Todos",
    text: "Time for an oil change. A todo gets a place in its own list until you mark it as done. `is:todo` finds them too.",
    when: ({ settings }) => settings.todos,
    rings: [{ row: "Internal combustion engine", part: testId("zen-todo-button") }],
    task: {
      text: "On the tab “Internal combustion engine”, press the checkbox.",
      done: (now, before) => now.todos > before.todos,
    },
  },
  {
    id: "typed-todos",
    place: "search",
    title: "Todos without a tab",
    text: "Start with `@` and write what you have to do. Add a time and you get a notification.",
    when: ({ settings }) => settings.todos,
    prefill: DEMO_TODO,
    rings: [SEARCH_FIELD],
    popup: "under-left",
    task: {
      text: "Press `Shift+Enter` to add it, and see it in the list.",
      done: (now, before) => now.todos > before.todos,
    },
  },
  {
    id: "filters",
    place: "search",
    title: "Narrow it down",
    text: "This one shows only pins. Filters go together with normal words: `space:Work`, `in:Animals`, or `-word` to leave something out. Forgot one? Point at the `?` and this list opens.",
    shows: "help",
    prefill: "is:pinned",
    rings: [SEARCH_FIELD, { part: testId("zen-search-help") }],
    popup: "under-left",
  },
  {
    id: "commands",
    place: "search",
    title: "Commands",
    text: "This would close every tab in the folder “Planets”. The list shows which ones, and nothing happens until you press `Shift+Enter`. Type only `>` to see all commands.",
    prefill: ">close * in:Planets",
    // Under the lower one, whichever of the two that is.
    rings: [{ row: "Saturn" }, { row: "Mars" }, SEARCH_FIELD],
    popup: "under-left",
  },
  {
    id: "reuse",
    place: "search",
    title: "No more double tabs",
    text: "A link from your mail, a chat or another page opens the tab you already have, instead of a copy. Pizza is already in your list.",
    when: ({ settings }) => settings.reuseExternalTabs,
    rings: [{ row: "Pizza" }],
    message: { from: "Sam", text: "Lunch?", url: DEMO_LINK },
    // Clicking it takes this popup away, so it is never seen as done.
    task: { text: "Click the link in Sam's message.", done: () => false },
    opened: {
      title: "Still one Pizza",
      text: {
        zen: "The link took you to the tab you already had. Want a second one anyway? `Ctrl`-click a link.",
        chrome:
          "The link took you to the tab you already had. Want a second one anyway? `Ctrl`-click a link. Press `{search}` to go on.",
      },
      rings: [{ row: "Pizza" }],
    },
  },
  {
    id: "names",
    place: "search",
    title: "Your own names",
    text: {
      zen: "`{rename}` renames the tab you are on. An issue or request gets its number for you.",
      chrome:
        "`{rename}` renames the tab you are on, `{duplicate}` duplicates it. Chrome leaves some keys for you to set, at `chrome://extensions/shortcuts`.",
    },
  },
  {
    id: "issues",
    place: "search",
    title: "Issues and requests",
    text: "GitHub and GitLab tabs get a list of their own, by project. `#` searches issues and `!` requests.",
    when: ({ settings }) => settings.forgeTree,
    popup: "left",
    rings: [{ part: testId("zen-issue-entry") }],
  },
  {
    id: "labels",
    place: "search",
    title: "Labels",
    text: "The labels an issue or request has on GitHub or GitLab show on its row too. Deck reads them when you open the page.",
    when: ({ settings }) => settings.forgeLabels && settings.forgeTree,
    popup: "left",
    rings: [{ part: `${testId("zen-issue-entry")}:has(${testId("zen-forge-label")})` }],
  },
  {
    id: "tags",
    place: "search",
    title: "Tags",
    text: "You can also add coloured tags of your own. Press the tag button, type a name such as Bug and press `Enter`. The right-click menu has a field for it too. To see everything with that tag, search for `tag:Bug`.",
    when: ({ settings }) => settings.tags && settings.forgeTree,
    rings: [{ part: `${testId("zen-issue-entry")} ${testId("zen-tag-button")}` }],
  },
  {
    id: "hosts",
    place: "search",
    title: "Host overrides",
    text: "Send a hostname to another server, for one tab or for all, as in a hosts file. Nothing changes until you add one.",
    when: ({ settings }) => settings.hosts,
    rings: [{ part: "[aria-label='Host overrides for this tab']" }],
    task: {
      text: "Press `⇄` to have a look.",
      done: (now, before) => now.hostsOpen && !before.hostsOpen,
    },
  },
  {
    id: "hosts-file",
    place: "search",
    title: "Paste a hosts file",
    text: "Do you already have a hosts file? Press “Paste hosts file” and paste its lines, instead of adding them one by one. You see what each line does before you add them.",
    when: ({ settings }) => settings.hosts,
    shows: "hosts",
    rings: [{ part: testId("zen-hosts-paste") }],
  },
  {
    id: "agents",
    place: "search",
    title: "AI agents",
    text: "Let Claude, Cursor and others work with your tabs. You connect them in Settings; it stays off until then.",
    when: ({ settings }) => settings.mcp,
    rings: [{ part: testId("zen-mcp-status") }],
  },
  {
    id: "panel",
    place: "panel",
    title: "Your side panel",
    text: "This is where your tabs live. `{sidePanel}` opens and closes it. Closing a pin only unloads it, so it stays in the list.",
    when: inChrome,
  },
  {
    id: "panel-pins",
    place: "panel",
    title: "Pin what you keep",
    text: "Tabs above the line are pins. Drag one to the very top to make it an essential, which every space shares.",
    when: inChrome,
    rings: [{ row: "Pizza" }, { part: testId("cd-divider") }],
    task: {
      text: "Drag the tab “Pizza” above the line.",
      done: (now, before) => now.pins > before.pins,
    },
  },
  {
    id: "panel-split",
    place: "panel",
    title: "Two tabs side by side",
    text: "Drag one half out again, or press the button at the end of the pair, to separate them.",
    when: (context) => inChrome(context) && context.splitView,
    rings: [{ row: "Volcano" }, { row: "Rabbit" }],
    task: {
      text: "Drag the tab “Volcano” onto the middle of the tab “Rabbit”.",
      done: (now, before) => now.splits > before.splits,
    },
  },
  {
    id: "panel-folders",
    place: "panel",
    title: "Folders",
    text: "Drag tabs into a folder, or a folder into a folder. Right-click an empty spot for a new one.",
    when: inChrome,
    rings: [{ folder: "Animals" }],
  },
  {
    id: "panel-spaces",
    place: "panel",
    title: "Spaces",
    text: "Each space has its own tabs. Click one to go there, or press `{nextSpace}` and `{previousSpace}`. `+` makes a new one; right-click a space for its icon and colours.",
    when: inChrome,
    rings: [{ part: ".cd-spaces" }],
  },
  {
    // The search and the panel say how to get there (`ELSEWHERE`), and the tour ends there.
    id: "finish",
    place: "settings",
    title: "That is all",
    text: "Here you change what you have turned on, and everything else, any time you like. You can take the tour again too. Finish closes the tour's space; this page stays open.",
    rings: [{ part: testId("zen-complexity-preset") }],
  },
];
