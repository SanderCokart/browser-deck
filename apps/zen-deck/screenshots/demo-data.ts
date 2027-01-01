import { CUSTOM_TODOS_STORAGE_KEY } from "@browser-deck/deck/features/todos/model/custom-todo";
import { TABLESS_TIMERS_STORAGE_KEY } from "@browser-deck/deck/features/timers/model/tabless-timer";
import { TAG_DEFINITIONS_STORAGE_KEY } from "@browser-deck/deck/features/tags/model/tags";
import { DEFAULT_DISPLAY_SETTINGS } from "@browser-deck/deck/features/settings/model/display-settings";
import type { DisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { ESSENTIAL_TAB_NAMES_KEY } from "@browser-deck/deck/features/search/ui/hooks/useEssentialTabNames";
import { DISPLAY_SETTINGS_STORAGE_KEY } from "@browser-deck/deck/features/settings/model/display-settings";
import { COMPLEXITY_SETUP_DONE_KEY } from "@browser-deck/deck/features/settings/model/complexity";
import {
  SAVED_ICONS_KEY,
  type IconNodes,
} from "@browser-deck/deck/features/icons/model/saved-icons";
import {
  DEFAULT_QUICK_ACTIONS,
  type QuickActionsConfig,
} from "@browser-deck/deck/features/actions/model/quick-actions";
import { mergeTabForgeLabels } from "@browser-deck/deck/features/forge/model/forge-labels";
import {
  DEMO_SPACE,
  demoTabs,
  TUTORIAL_SPACE_KEY,
  withDemoLabels,
} from "@browser-deck/deck/features/tutorial/model/demo";
import { TUTORIAL_STEP_KEY } from "@browser-deck/deck/features/tutorial/model/progress";
import type { SearchSnapshot, TabTodo } from "@browser-deck/deck/shared/messaging/protocol";
import type {
  HostOverrideGroup,
  HostProxyReport,
  SeenHost,
  TabHostOverrides,
  SpaceInfo,
  TabInfo,
} from "@browser-deck/deck/shared/types";

const MINUTE = 60_000;
/** Fixed countdown lengths so screenshots do not depend on wall-clock time. */
const TIMER_LEAD_MS = 27 * MINUTE + 40_000;

const minutesAgo = (minutes: number) => Date.now() - minutes * MINUTE;

function icon(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const WORK = "space-work";
const PERSONAL = "space-personal";
const RESEARCH = "space-research";

/** The spaces a scene can open in. Only Work keeps the default theme. */
export const DEMO_SPACE_IDS = { work: WORK, personal: PERSONAL, research: RESEARCH } as const;
export type DemoSpace = keyof typeof DEMO_SPACE_IDS;

const DEMO_SPACES: SpaceInfo[] = [
  { id: WORK, name: "Work", icon: "zen:briefcase", isActive: false },
  {
    id: PERSONAL,
    name: "Personal",
    icon: "zen:leaf",
    look: { color: "#4b3a66", texture: "grain", strength: 60, scale: 150 },
    isActive: false,
  },
  {
    id: RESEARCH,
    name: "Research",
    icon: "zen:book",
    look: { color: "#e3d3b4", texture: "dots", strength: 55, scale: 120 },
    isActive: false,
  },
];

/** Lucide's drawings of the icons the quick actions use. */
const DEMO_SAVED_ICONS: Record<string, IconNodes> = {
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

/** A tab outside folders. */
function looseTab(
  id: number,
  title: string,
  url: string,
  color: string,
  space: DemoSpace,
  extra: Partial<TabInfo> = {},
): TabInfo {
  const spaceId = DEMO_SPACE_IDS[space];
  return {
    id,
    domId: `tab-${id}`,
    title,
    url,
    favIconUrl: icon(color),
    windowId: 1,
    workspaceId: spaceId,
    workspaceName: DEMO_SPACES.find(({ id: candidate }) => candidate === spaceId)!.name,
    ...extra,
  };
}

/** Zen folders as the Move to folder menu lists them, nested Search inside Product. */
export const DEMO_FOLDERS = [
  { id: "folder-product", name: "Product", spaceId: WORK, spaceName: "Work", collapsed: false },
  {
    id: "folder-search",
    name: "Search",
    spaceId: WORK,
    spaceName: "Work",
    parentId: "folder-product",
    collapsed: false,
  },
  {
    id: "folder-infra",
    name: "Infra",
    spaceId: WORK,
    spaceName: "Work",
    parentId: "folder-product",
    collapsed: false,
  },
  { id: "folder-docs", name: "Docs", spaceId: WORK, spaceName: "Work", collapsed: false },
];

const DEMO_TABS: TabInfo[] = [
  {
    id: 1,
    domId: "tab-1",
    title: "Improve tab search",
    customLabel: "PR: #45 - Improve tab search",
    url: "https://github.com/example/zen-deck/pull/45",
    forgeTargetBranch: "main",
    forgeLabels: [
      { name: "area: roadmap", color: "rgb(247, 237, 146)" },
      { name: "bug", color: "rgb(215, 58, 74)" },
    ],
    favIconUrl: icon("#3b82f6"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-search",
    folderName: "Search",
    folderPath: [
      { id: "folder-product", name: "Product" },
      { id: "folder-search", name: "Search" },
    ],
    lastOpenedAt: minutesAgo(100),
    active: true,
    pinned: true,
  },
  {
    id: 2,
    domId: "tab-2",
    title: "Fix the search results",
    customLabel: "ISSUE: #123 - Fix the search results",
    url: "https://gitlab.com/example/zen-deck/-/issues/123",
    forgeLabels: [{ name: "Team::Development", color: "#428BCA" }],
    favIconUrl: icon("#fc6d26"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-search",
    folderName: "Search",
    folderPath: [
      { id: "folder-product", name: "Product" },
      { id: "folder-search", name: "Search" },
    ],
    lastOpenedAt: minutesAgo(200),
    pinned: true,
  },
  {
    id: 3,
    domId: "tab-3",
    title: "Host override proxy",
    customLabel: "MR: !88 - Host override proxy",
    url: "https://gitlab.com/example/zen-deck/-/merge_requests/88",
    forgeTargetBranch: "develop",
    forgeLabels: [
      { name: "SQL::Not Needed", color: "#5cb85c" },
      { name: "Scope::Maintenance", color: "#e6e6fa" },
    ],
    favIconUrl: icon("#fc6d26"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-infra",
    folderName: "Infra",
    folderPath: [
      { id: "folder-product", name: "Product" },
      { id: "folder-infra", name: "Infra" },
    ],
    lastOpenedAt: minutesAgo(300),
    pinned: true,
  },
  {
    id: 4,
    domId: "tab-4",
    title: "Architecture guide",
    url: "https://docs.example.com/zen-deck/architecture",
    favIconUrl: icon("#22c55e"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-docs",
    folderName: "Docs",
    folderPath: [{ id: "folder-docs", name: "Docs" }],
    lastOpenedAt: minutesAgo(400),
    pinned: true,
  },
  {
    id: 6,
    title: "Mail",
    url: "https://mail.example.com/",
    favIconUrl: icon("#ef4444"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    essential: true,
    domId: "essential-mail",
  },
  {
    id: 7,
    title: "Calendar",
    url: "https://calendar.example.com/",
    favIconUrl: icon("#eab308"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    essential: true,
    domId: "essential-calendar",
  },
  {
    id: 9,
    domId: "tab-9",
    title: "Staging dashboard",
    url: "https://app.staging.example.com/overview",
    favIconUrl: icon("#14b8a6"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-infra",
    folderName: "Infra",
    folderPath: [
      { id: "folder-product", name: "Product" },
      { id: "folder-infra", name: "Infra" },
    ],
    lastOpenedAt: minutesAgo(480),
    pinned: true,
  },
  {
    id: 10,
    domId: "tab-10",
    title: "Release checklist",
    url: "https://docs.example.com/release",
    favIconUrl: icon("#f97316"),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    folderId: "folder-docs",
    folderName: "Docs",
    folderPath: [{ id: "folder-docs", name: "Docs" }],
    lastOpenedAt: minutesAgo(470),
    pinned: true,
  },
  looseTab(15, "Team handbook", "https://handbook.example.com/", "#0ea5e9", "work", {
    pinned: true,
  }),
  looseTab(16, "Design system", "https://design.example.com/", "#ec4899", "work", { pinned: true }),
  looseTab(
    17,
    "Product roadmap — Q1 planning",
    "https://docs.example.com/roadmap",
    "#8b5cf6",
    "work",
  ),
  looseTab(18, "Weekly sync notes", "https://docs.example.com/weekly", "#84cc16", "work"),
  looseTab(
    5,
    "A very long design note title that wraps when truncation is off and otherwise sits on one line",
    "https://notes.example.com/inbox/very-long-title",
    "#a855f7",
    "work",
  ),
  looseTab(
    21,
    "Weekend hike: the coast path",
    "https://trails.example.com/coast-path",
    "#22c55e",
    "personal",
    {
      pinned: true,
      active: true,
    },
  ),
  looseTab(22, "Recipe box", "https://recipes.example.com/saved", "#f97316", "personal", {
    pinned: true,
  }),
  looseTab(23, "Household budget", "https://sheets.example.com/budget", "#14b8a6", "personal", {
    pinned: true,
  }),
  looseTab(
    24,
    "Train times to the coast",
    "https://trains.example.com/planner",
    "#eab308",
    "personal",
  ),
  looseTab(
    25,
    "Hiking boots compared",
    "https://reviews.example.com/hiking-boots",
    "#ef4444",
    "personal",
  ),
  looseTab(8, "Research paper", "https://arxiv.org/abs/2401.00001", "#64748b", "research", {
    active: true,
  }),
  looseTab(31, "Interview notes", "https://notes.example.org/interviews", "#f97316", "research"),
];

/** Extra forge tabs and todos for demos that need a longer list (`?busy=1` in the harness). */
function busyTab(
  id: number,
  customLabel: string,
  title: string,
  url: string,
  color: string,
  lastOpenedAt: number,
): TabInfo {
  return {
    id,
    domId: `tab-${id}`,
    title,
    customLabel,
    url,
    favIconUrl: icon(color),
    windowId: 1,
    workspaceId: WORK,
    workspaceName: "Work",
    lastOpenedAt,
  };
}

const BUSY_TABS: TabInfo[] = [
  busyTab(
    11,
    "ISSUE: #98 - Timers drift after sleep",
    "Timers drift after sleep",
    "https://gitlab.com/example/zen-deck/-/issues/98",
    "#fc6d26",
    minutesAgo(120),
  ),
  busyTab(
    12,
    "ISSUE: #131 - Dark theme contrast",
    "Dark theme contrast",
    "https://gitlab.com/example/zen-deck/-/issues/131",
    "#fc6d26",
    minutesAgo(140),
  ),
  busyTab(
    13,
    "PR: #52 - Todo drag handles",
    "Todo drag handles",
    "https://github.com/example/zen-deck/pull/52",
    "#3b82f6",
    minutesAgo(160),
  ),
  busyTab(
    14,
    "MR: !91 - Fix essential names",
    "Fix essential names",
    "https://gitlab.com/example/zen-deck/-/merge_requests/91",
    "#fc6d26",
    minutesAgo(180),
  ),
];

export function demoSnapshot(
  now = Date.now(),
  { busy = false, space = "work" }: { busy?: boolean; space?: DemoSpace } = {},
): SearchSnapshot {
  const spaceId = DEMO_SPACE_IDS[space];
  return {
    // Every space has a tab to come back to; only the one on screen is current.
    tabs: (busy ? [...DEMO_TABS, ...BUSY_TABS] : DEMO_TABS).map((tab) => ({
      ...tab,
      active: tab.active === true && tab.workspaceId === spaceId,
    })),
    spaces: DEMO_SPACES.map((item) => ({ ...item, isActive: item.id === spaceId })),
    timers: [
      {
        timerId: "demo-1",
        tabId: 1,
        endAt: now + TIMER_LEAD_MS,
        originalLabel: "PR: #45 - Improve tab search",
        title: "Improve tab search",
        url: "",
      },
      {
        timerId: "demo-4",
        tabId: 4,
        endAt: now + 8 * 60 * MINUTE,
        originalLabel: "",
        title: "Architecture guide",
        url: "",
      },
    ],
    statuses: [
      { tabId: 1, light: "green" },
      { tabId: 2, light: "orange" },
      { tabId: 10, light: "red" },
    ],
    tags: [
      { tabId: 1, tagIds: ["demo-review"] },
      { tabId: 2, tagIds: ["demo-review", "demo-bug"] },
    ],
  };
}

const TUTORIAL = "space-tutorial";

/** While the tour runs: its own space on screen, as `features/tutorial/demo-space.ts` makes it. */
export function tutorialSnapshot(): SearchSnapshot {
  const tabs = demoTabs({ forgeTree: true }).map(
    ({ url, title, folder, pinned }, index): TabInfo => {
      const inFolder = folder && { id: `folder-${folder}`, name: folder };
      return {
        id: 200 + index,
        domId: `tab-tutorial-${index}`,
        title,
        url,
        favIconUrl: icon(url.includes("github") ? "#8b949e" : "#cbd5e1"),
        windowId: 1,
        workspaceId: TUTORIAL,
        workspaceName: DEMO_SPACE.name,
        ...(folder || pinned ? { pinned: true } : {}),
        ...(inFolder
          ? { folderId: inFolder.id, folderName: inFolder.name, folderPath: [inFolder] }
          : {}),
      };
    },
  );
  return {
    tabs: mergeTabForgeLabels(tabs, withDemoLabels({}, 0)),
    spaces: [...DEMO_SPACES, { id: TUTORIAL, ...DEMO_SPACE, isActive: true }],
    timers: [],
    statuses: [],
    tags: [],
  };
}

export const tutorialStorage = (step: string) => ({
  [TUTORIAL_STEP_KEY]: step,
  // After the demo's own todos, which the tour hides.
  [TUTORIAL_SPACE_KEY]: { id: TUTORIAL, at: Date.now() + 60_000 },
});

/** The demo tag list, stored under `tagDefinitions`. */
export const DEMO_TAGS = [
  { id: "demo-review", name: "Review", color: "blue" },
  { id: "demo-bug", name: "Bug", color: "red" },
  { id: "demo-later", name: "Later", color: "gray" },
] as const;

/** The demo todo marks; `busy` adds two more so the todo column fills. */
export function demoTodos({ busy = false } = {}): TabTodo[] {
  return [
    { tabId: 2, status: "todo" },
    { tabId: 10, status: "todo" },
    ...(busy
      ? [
          { tabId: 12, status: "todo" as const },
          { tabId: 13, status: "todo" as const },
        ]
      : []),
  ];
}

export const DEMO_HOST_GROUPS: HostOverrideGroup[] = [
  {
    id: "staging",
    ip: "10.0.0.12",
    description: "Staging",
    hostnames: ["app.staging.example.com", "*.staging.example.com"],
    enabled: true,
  },
];

/** Routes of two tabs other than the demo's current one (tab 1). */
export const DEMO_OTHER_TAB_HOST_OVERRIDES: TabHostOverrides[] = [
  {
    tabId: 2,
    groups: [
      {
        id: "shop-staging",
        ip: "10.0.0.12",
        description: "Staging",
        hostnames: ["*.example.com"],
        enabled: true,
      },
    ],
  },
  {
    tabId: 3,
    groups: [
      {
        id: "qa-box",
        ip: "10.0.0.40",
        description: "QA box",
        hostnames: ["billing.example.com"],
        enabled: false,
      },
    ],
  },
];

export const DEMO_GLOBAL_HOST_GROUPS: HostOverrideGroup[] = [
  {
    id: "docs-cdn",
    ip: "10.0.0.40",
    description: "Docs CDN",
    hostnames: ["docs.example.com"],
    enabled: false,
  },
];

export const DEMO_PROXY_REPORT: HostProxyReport = {
  logPath: "C:\\Users\\demo\\zen-hosts.log",
  proxies: [
    {
      ip: "10.0.0.12",
      port: 51234,
      routed: 12,
      connected: 4,
      open: 2,
      lastError: "",
    },
  ],
};

export const DEMO_ESSENTIAL_NAMES: Record<string, string> = {
  "essential-mail": "Inbox",
  "essential-calendar": "Week",
};

export function demoStorage(displaySettings: DisplaySettings = DEFAULT_DISPLAY_SETTINGS) {
  const now = Date.now();
  return {
    [DISPLAY_SETTINGS_STORAGE_KEY]: displaySettings,
    [ESSENTIAL_TAB_NAMES_KEY]: DEMO_ESSENTIAL_NAMES,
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

export const DEMO_SEEN_HOSTS: SeenHost[] = [
  { hostname: "cdn.staging.example.com", count: 14, lastSeen: Date.now() },
  { hostname: "api.stripe.com", count: 3, lastSeen: Date.now() },
  { hostname: "fonts.gstatic.com", count: 2, lastSeen: Date.now() },
];
