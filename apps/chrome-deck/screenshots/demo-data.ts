import { CUSTOM_TODOS_STORAGE_KEY } from "@browser-deck/deck/features/todos/model/custom-todo";
import { TABLESS_TIMERS_STORAGE_KEY } from "@browser-deck/deck/features/timers/model/tabless-timer";
import { TAG_DEFINITIONS_STORAGE_KEY } from "@browser-deck/deck/features/tags/model/tags";
import { COMPLEXITY_SETUP_DONE_KEY } from "@browser-deck/deck/features/settings/model/complexity";
import {
  DISPLAY_SETTINGS_STORAGE_KEY,
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
} from "@browser-deck/deck/features/settings/model/display-settings";
import {
  SAVED_ICONS_KEY,
  type IconNodes,
} from "@browser-deck/deck/features/icons/model/saved-icons";
import {
  DEFAULT_QUICK_ACTIONS,
  type QuickActionsConfig,
} from "@browser-deck/deck/features/actions/model/quick-actions";
import type {
  HostProxyReport,
  SearchSnapshot,
  SeenHost,
  TabTodo,
  TimerRepeat,
  TrafficLight,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup, TabInfo } from "@browser-deck/deck/shared/types";
import {
  mergeTabForgeLabels,
  type ForgeLabel,
} from "@browser-deck/deck/features/forge/model/forge-labels";
import { demoTabs, withDemoLabels } from "@browser-deck/deck/features/tutorial/model/demo";
import {
  DECK_STATE_VERSION,
  type DeckFolder,
  type DeckModel,
  type DeckSpace,
  type DeckTab,
} from "@/features/deck-state/model/schema";
import { hostHelperSetup } from "@/features/hosts/model/helper-setup";

const MINUTE = 60_000;
/** Fixed countdown lengths so screenshots do not depend on wall-clock time. */
const TIMER_LEAD_MS = 27 * MINUTE + 40_000;

const minutesAgo = (minutes: number) => Date.now() - minutes * MINUTE;

function icon(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const WORK = "deck-space-work";
const PERSONAL = "deck-space-personal";
const RESEARCH = "deck-space-research";

/** The spaces a scene can open in. Only Work keeps the default theme. */
export const DEMO_SPACE_IDS = { work: WORK, personal: PERSONAL, research: RESEARCH } as const;
export type DemoSpace = keyof typeof DEMO_SPACE_IDS;

const DEMO_SPACES: DeckSpace[] = [
  { id: WORK, name: "Work", icon: "lucide:briefcase" },
  {
    id: PERSONAL,
    name: "Personal",
    icon: "lucide:house",
    look: { color: "#4b3a66", texture: "grain", strength: 60, scale: 150 },
  },
  {
    id: RESEARCH,
    name: "Research",
    icon: "lucide:library",
    look: { color: "#e3d3b4", texture: "dots", strength: 55, scale: 120 },
  },
];

/** Lucide's drawings of the icons above; the extension keeps only the ones in use. */
const DEMO_SAVED_ICONS: Record<string, IconNodes> = {
  briefcase: [
    ["path", { d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" }],
    ["rect", { width: "20", height: "14", x: "2", y: "6", rx: "2" }],
  ],
  house: [
    ["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" }],
    [
      "path",
      {
        d: "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
      },
    ],
  ],
  library: [
    ["path", { d: "m16 6 4 14" }],
    ["path", { d: "M12 6v14" }],
    ["path", { d: "M8 8v12" }],
    ["path", { d: "M4 4v16" }],
  ],
  sunrise: [
    ["path", { d: "M12 3v6" }],
    ["path", { d: "M16 17a4 4 0 0 0-8 0" }],
    ["path", { d: "m19.07 9.93-1.41 1.41" }],
    ["path", { d: "M2 17h2" }],
    ["path", { d: "M20 17h2" }],
    ["path", { d: "M22 21H2" }],
    ["path", { d: "m4.93 9.93 1.41 1.41" }],
    ["path", { d: "m9 6 3-3 3 3" }],
  ],
  coffee: [
    ["path", { d: "M10 2v2" }],
    ["path", { d: "M14 2v2" }],
    [
      "path",
      {
        d: "M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1",
      },
    ],
    ["path", { d: "M6 2v2" }],
  ],
  "copy-plus": [
    ["line", { x1: "15", x2: "15", y1: "12", y2: "18" }],
    ["line", { x1: "12", x2: "18", y1: "15", y2: "15" }],
    ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" }],
    ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" }],
  ],
};

export const DEMO_QUICK_ACTIONS: QuickActionsConfig = {
  ...DEFAULT_QUICK_ACTIONS,
  custom: [
    {
      id: "demo-tomorrow",
      title: "Tomorrow",
      tooltip: "Back to this tomorrow morning",
      iconId: "lucide:sunrise",
      command: { type: "setTimer", when: "tomorrow at 9am" },
    },
    {
      id: "demo-break",
      title: "After the break",
      tooltip: "",
      iconId: "lucide:coffee",
      command: { type: "setTimer", when: "15 minutes" },
    },
    {
      id: "demo-duplicate",
      title: "Duplicate",
      tooltip: "",
      iconId: "lucide:copy-plus",
      command: { type: "duplicateTab" },
    },
    {
      id: "demo-shipped",
      title: "Shipped",
      tooltip: "Marks the tab green",
      iconId: "🚀",
      command: { type: "setStatus", light: "green" },
    },
  ],
};

/** The pinned ones sit above the side panel's divider, and folders go in folders. */
const DEMO_FOLDERS: DeckFolder[] = [
  { id: "folder-product", name: "Product", spaceId: WORK, pinned: true, collapsed: false },
  { id: "folder-infra", name: "Infra", spaceId: WORK, pinned: true, collapsed: false },
  {
    id: "folder-monitoring",
    name: "Monitoring",
    spaceId: WORK,
    parentId: "folder-infra",
    pinned: true,
    collapsed: false,
  },
  { id: "folder-reading", name: "Reading", spaceId: WORK, pinned: false, collapsed: false },
];

interface DemoTab {
  /** Its Chrome tab; none while it is unloaded. */
  id: number | null;
  domId: string;
  title: string;
  /** The user's own name for it. */
  customLabel?: string;
  url: string;
  favIconUrl: string;
  workspaceId: string;
  folderId?: string;
  essential?: true;
  pinned?: true;
  /** On screen in its space. */
  active?: true;
  lastOpenedAt?: number;
  forgeTargetBranch?: string;
  forgeLabels?: ForgeLabel[];
}

/** The current tab is the Architecture guide. */
const DEMO_TABS: DemoTab[] = [
  {
    id: 101,
    domId: "deck-tab-mail",
    title: "Mail",
    customLabel: "Inbox",
    url: "https://mail.example.com/inbox",
    favIconUrl: icon("#ef4444"),
    workspaceId: WORK,
    essential: true,
  },
  {
    id: null,
    domId: "deck-tab-calendar",
    title: "Calendar",
    url: "https://calendar.example.com/week",
    favIconUrl: icon("#eab308"),
    workspaceId: WORK,
    essential: true,
  },
  {
    id: 4,
    domId: "deck-tab-architecture",
    title: "Architecture guide",
    url: "https://docs.example.com/zen-deck/architecture",
    favIconUrl: icon("#22c55e"),
    workspaceId: WORK,
    pinned: true,
    active: true,
    lastOpenedAt: minutesAgo(0),
  },
  {
    id: null,
    domId: "deck-tab-release",
    title: "Release checklist",
    url: "https://docs.example.com/release",
    favIconUrl: icon("#f97316"),
    workspaceId: WORK,
    pinned: true,
    lastOpenedAt: minutesAgo(470),
  },
  {
    id: 1,
    domId: "deck-tab-pr45",
    title: "Improve tab search",
    customLabel: "PR: #45 - Improve tab search",
    url: "https://github.com/example/zen-deck/pull/45",
    forgeTargetBranch: "main",
    forgeLabels: [
      { name: "area: roadmap", color: "rgb(247, 237, 146)" },
      { name: "bug", color: "rgb(215, 58, 74)" },
    ],
    favIconUrl: icon("#3b82f6"),
    workspaceId: WORK,
    folderId: "folder-product",
    pinned: true,
    lastOpenedAt: minutesAgo(100),
  },
  {
    id: 2,
    domId: "deck-tab-issue123",
    title: "Fix the search results",
    customLabel: "ISSUE: #123 - Fix the search results",
    url: "https://gitlab.com/example/zen-deck/-/issues/123",
    forgeLabels: [{ name: "Team::Development", color: "#428BCA" }],
    favIconUrl: icon("#fc6d26"),
    workspaceId: WORK,
    folderId: "folder-product",
    pinned: true,
    lastOpenedAt: minutesAgo(200),
  },
  {
    id: 3,
    domId: "deck-tab-mr88",
    title: "Host override proxy",
    customLabel: "MR: #123 - !88 - Host override proxy",
    url: "https://gitlab.com/example/zen-deck/-/merge_requests/88",
    forgeTargetBranch: "develop",
    forgeLabels: [
      { name: "SQL::Not Needed", color: "#5cb85c" },
      { name: "Scope::Maintenance", color: "#e6e6fa" },
    ],
    favIconUrl: icon("#fc6d26"),
    workspaceId: WORK,
    // Not pinned: the navigator marks it and counts it for Pin unpinned.
    lastOpenedAt: minutesAgo(300),
  },
  {
    id: 9,
    domId: "deck-tab-staging",
    title: "Staging dashboard",
    url: "https://app.staging.example.com/overview",
    favIconUrl: icon("#14b8a6"),
    workspaceId: WORK,
    folderId: "folder-infra",
    pinned: true,
    lastOpenedAt: minutesAgo(480),
  },
  {
    id: null,
    domId: "deck-tab-errors",
    title: "Error reports",
    url: "https://errors.example.com/issues",
    favIconUrl: icon("#8b5cf6"),
    workspaceId: WORK,
    folderId: "folder-monitoring",
    pinned: true,
    lastOpenedAt: minutesAgo(600),
  },
  {
    id: 8,
    domId: "deck-tab-research",
    title: "Research paper",
    url: "https://arxiv.org/abs/2401.00001",
    favIconUrl: icon("#64748b"),
    workspaceId: WORK,
    folderId: "folder-reading",
    lastOpenedAt: minutesAgo(490),
  },
  {
    id: 5,
    domId: "deck-tab-design-note",
    title:
      "A very long design note title that wraps when truncation is off and otherwise sits on one line",
    url: "https://notes.example.com/inbox/very-long-title",
    favIconUrl: icon("#a855f7"),
    workspaceId: WORK,
    folderId: "folder-reading",
    lastOpenedAt: minutesAgo(450),
  },
  {
    id: 10,
    domId: "deck-tab-roadmap",
    title: "Product roadmap — Q1 planning",
    url: "https://docs.example.com/roadmap-q1",
    favIconUrl: icon("#0ea5e9"),
    workspaceId: WORK,
    lastOpenedAt: minutesAgo(460),
  },
  {
    id: 11,
    domId: "deck-tab-weekly",
    title: "Weekly sync notes — Dec 8",
    url: "https://docs.example.com/weekly/dec-8",
    favIconUrl: icon("#84cc16"),
    workspaceId: WORK,
    lastOpenedAt: minutesAgo(485),
  },
  {
    id: 21,
    domId: "deck-tab-hike",
    title: "Weekend hike: the coast path",
    url: "https://trails.example.com/coast-path",
    favIconUrl: icon("#22c55e"),
    workspaceId: PERSONAL,
    pinned: true,
    active: true,
  },
  {
    id: null,
    domId: "deck-tab-recipes",
    title: "Recipe box",
    url: "https://recipes.example.com/saved",
    favIconUrl: icon("#f97316"),
    workspaceId: PERSONAL,
    pinned: true,
  },
  {
    id: null,
    domId: "deck-tab-budget",
    title: "Household budget",
    url: "https://sheets.example.com/budget",
    favIconUrl: icon("#14b8a6"),
    workspaceId: PERSONAL,
    pinned: true,
  },
  {
    id: 22,
    domId: "deck-tab-trains",
    title: "Train times to the coast",
    url: "https://trains.example.com/planner",
    favIconUrl: icon("#eab308"),
    workspaceId: PERSONAL,
  },
  {
    id: 23,
    domId: "deck-tab-boots",
    title: "Hiking boots compared",
    url: "https://reviews.example.com/hiking-boots",
    favIconUrl: icon("#ef4444"),
    workspaceId: PERSONAL,
  },
  {
    id: 24,
    domId: "deck-tab-playlist",
    title: "Playlist for the road",
    url: "https://music.example.com/playlists/road",
    favIconUrl: icon("#a855f7"),
    workspaceId: PERSONAL,
  },
  {
    id: 31,
    domId: "deck-tab-survey",
    title: "How people keep their tabs: a survey",
    url: "https://papers.example.org/tab-survey",
    favIconUrl: icon("#3b82f6"),
    workspaceId: RESEARCH,
    pinned: true,
    active: true,
  },
  {
    id: null,
    domId: "deck-tab-reading-list",
    title: "Reading list",
    url: "https://library.example.org/lists/reading",
    favIconUrl: icon("#22c55e"),
    workspaceId: RESEARCH,
    pinned: true,
  },
  {
    id: 32,
    domId: "deck-tab-attention",
    title: "Attention and task switching",
    url: "https://papers.example.org/task-switching",
    favIconUrl: icon("#64748b"),
    workspaceId: RESEARCH,
  },
  {
    id: 33,
    domId: "deck-tab-interviews",
    title: "Interview notes",
    url: "https://notes.example.org/interviews",
    favIconUrl: icon("#f97316"),
    workspaceId: RESEARCH,
  },
  {
    id: 34,
    domId: "deck-tab-citations",
    title: "Citation manager",
    url: "https://citations.example.org/library",
    favIconUrl: icon("#ef4444"),
    workspaceId: RESEARCH,
  },
];

/** The demo as Deck keeps it, in one Chrome window (1). */
export function demoModel(space: DemoSpace = "work"): DeckModel {
  const spaceId = DEMO_SPACE_IDS[space];
  const tabs = DEMO_TABS.map(
    (tab): DeckTab => ({
      id: tab.domId,
      url: tab.url,
      title: tab.title,
      favicon: tab.favIconUrl,
      kind: tab.essential ? "essential" : tab.pinned ? "pinned" : "normal",
      ...(tab.essential ? {} : { spaceId: tab.workspaceId }),
      ...(tab.folderId ? { folderId: tab.folderId } : {}),
      ...(tab.essential || tab.pinned ? { pinnedUrl: tab.url, pinnedTitle: tab.title } : {}),
      ...(tab.customLabel ? { name: tab.customLabel } : {}),
      lastUsed: tab.lastOpenedAt ?? 0,
    }),
  );
  const loaded = DEMO_TABS.flatMap(({ id, domId }) =>
    id === null ? [] : [[domId, { chromeTabId: id, windowId: 1 }] as const],
  );
  const active = DEMO_TABS.find((tab) => tab.active && tab.workspaceId === spaceId);
  return {
    state: {
      version: DECK_STATE_VERSION,
      spaces: DEMO_SPACES,
      folders: DEMO_FOLDERS,
      tabs,
      lastSpaceId: spaceId,
    },
    session: {
      links: Object.fromEntries(loaded),
      windows: { 1: { spaceId, ...(active?.id ? { activeChromeTabId: active.id } : {}) } },
      placeholders: {},
      focusedWindowId: 1,
    },
  };
}

/** What a page is called and looks like, which the fake Chrome does not know. */
export const demoPage = (url: string): { title: string; icon: string } => {
  const tab = DEMO_TABS.find((candidate) => candidate.url === url);
  if (tab) return { title: tab.title, icon: tab.favIconUrl };
  const page = demoTabs({ forgeTree: true }).find((candidate) => candidate.url === url);
  return { title: page?.title ?? url, icon: icon(url.includes("github") ? "#8b949e" : "#cbd5e1") };
};

/** What the user put on tabs, by Deck id. */
export interface DemoMarks {
  timers: Record<string, { endAt: number; repeat?: TimerRepeat }>;
  statuses: Record<string, TrafficLight>;
  tags: Record<string, string[]>;
  todos: Record<string, TabTodo["status"]>;
}

export const demoMarks = (now: number): DemoMarks => ({
  timers: {
    "deck-tab-pr45": { endAt: now + TIMER_LEAD_MS },
    "deck-tab-architecture": { endAt: now + 8 * 60 * MINUTE },
    "deck-tab-release": { endAt: now + 2 * 60 * MINUTE + 15 * MINUTE },
  },
  statuses: {
    "deck-tab-pr45": "green",
    "deck-tab-issue123": "orange",
    "deck-tab-release": "red",
  },
  tags: {
    "deck-tab-pr45": ["demo-review"],
    "deck-tab-issue123": ["demo-review", "demo-bug"],
  },
  // The #123 issue is deliberately not a todo: with Leave Issues on, a
  // todo issue leaves the navigator, hiding its by-issue group in shots.
  todos: { "deck-tab-release": "todo", "deck-tab-research": "todo" },
});

/** The rows with their marks, named by Chrome id where loaded, by Deck id where not. */
export function demoSnapshot(rows: readonly TabInfo[], marks: DemoMarks): SearchSnapshot {
  const tabs = rows.map((row) => {
    const { title, icon } = demoPage(row.url);
    const { forgeLabels, forgeTargetBranch } =
      DEMO_TABS.find((candidate) => candidate.url === row.url) ?? {};
    return {
      ...row,
      title,
      favIconUrl: icon,
      ...(forgeLabels ? { forgeLabels } : {}),
      ...(forgeTargetBranch ? { forgeTargetBranch } : {}),
    };
  });
  const marked = <Value, Row>(
    values: Record<string, Value>,
    toRow: (key: { tabId: number; domId?: string }, value: Value, tab: TabInfo) => Row,
  ): Row[] =>
    tabs.flatMap((tab) => {
      const value = tab.domId === undefined ? undefined : values[tab.domId];
      if (value === undefined) return [];
      const key = tab.id === null ? { tabId: 0, domId: tab.domId } : { tabId: tab.id };
      return [toRow(key, value, tab)];
    });
  return {
    tabs: mergeTabForgeLabels(tabs, withDemoLabels({}, 0)),
    spaces: [],
    timers: marked(marks.timers, (key, timer, { domId, title, customLabel = "" }) => ({
      timerId: `demo-${domId}`,
      ...key,
      ...timer,
      originalLabel: customLabel,
      title,
      url: "",
    })),
    statuses: marked(marks.statuses, (key, light) => ({ ...key, light })),
    tags: marked(marks.tags, (key, tagIds) => ({ ...key, tagIds })),
  };
}

/** The demo tag list, stored under `tagDefinitions`. */
export const DEMO_TAGS = [
  { id: "demo-review", name: "Review", color: "blue" },
  { id: "demo-bug", name: "Bug", color: "red" },
  { id: "demo-later", name: "Later", color: "gray" },
] as const;

/** The current tab, whose site the host override scenes send to another server. */
export const DEMO_HOST_TAB = 4;

const NEW_SERVER: HostOverrideGroup = {
  id: "demo-new-server",
  ip: "203.0.113.10",
  description: "New server",
  hostnames: ["docs.example.com", "*.docs.example.com"],
  enabled: true,
};
const OLD_SERVER: HostOverrideGroup = {
  id: "demo-old-server",
  ip: "198.51.100.24",
  description: "Old server",
  hostnames: ["shop.example.com"],
  enabled: false,
};
const HELPER_RUNNING = {
  ip: NEW_SERVER.ip,
  port: 51234,
  routed: 12,
  connected: 4,
  open: 2,
  lastError: "",
};

export interface DemoHosts {
  tab: HostOverrideGroup[];
  global: HostOverrideGroup[];
  report: HostProxyReport;
  seen: SeenHost[];
}

/** Host overrides at the three points the docs explain. */
export const DEMO_HOSTS = {
  /** A route for every tab, and the helper runs. */
  allTabs: {
    tab: [],
    global: [NEW_SERVER, OLD_SERVER],
    report: { logPath: "", proxies: [HELPER_RUNNING], decryptsTabRoutes: true },
    seen: [
      { hostname: "assets.example.com", count: 14, lastSeen: 0 },
      { hostname: "fonts.example.net", count: 2, lastSeen: 0 },
    ],
  },
  /** The first route is on, the helper is not installed yet. */
  helperSetup: {
    tab: [],
    global: [NEW_SERVER],
    report: {
      logPath: "",
      proxies: [],
      decryptsTabRoutes: true,
      helperSetup: hostHelperSetup(
        // Extension ids are 32 letters; this one is nobody's.
        { id: "abcdefghijklmnopabcdefghijklmnop", url: "about:blank", windows: true },
        "missing",
      ),
    },
    seen: [],
  },
  /** A route for one tab, whose certificate Windows does not trust yet. */
  singleTab: {
    tab: [NEW_SERVER],
    global: [],
    report: {
      logPath: "",
      proxies: [HELPER_RUNNING],
      decryptsTabRoutes: true,
      certificates: {
        supported: true,
        installed: [],
        missing: ["docs.example.com", "*.docs.example.com"],
        unused: [],
      },
    },
    seen: [],
  },
} satisfies Record<string, DemoHosts>;

export function demoStorage(displaySettings: DisplaySettings = DEFAULT_DISPLAY_SETTINGS) {
  const now = Date.now();
  return {
    [DISPLAY_SETTINGS_STORAGE_KEY]: displaySettings,
    [COMPLEXITY_SETUP_DONE_KEY]: true,
    [TAG_DEFINITIONS_STORAGE_KEY]: DEMO_TAGS,
    [SAVED_ICONS_KEY]: DEMO_SAVED_ICONS,
    [CUSTOM_TODOS_STORAGE_KEY]: [
      {
        id: "demo-custom-1",
        title: "Call Sam",
        createdAt: now,
        endAt: now + TIMER_LEAD_MS,
      },
      { id: "demo-custom-2", title: "Ship the notes", createdAt: now },
    ],
    [TABLESS_TIMERS_STORAGE_KEY]: [
      {
        id: "demo-alarm-1",
        title: "Stretch",
        createdAt: now,
        endAt: now + 30 * MINUTE,
      },
    ],
  };
}
