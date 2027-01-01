import type { DisplaySettings } from "./display-settings";

/** Set once the first-run setup was finished or left. */
export const COMPLEXITY_SETUP_DONE_KEY = "complexitySetupDone";

export const PRESET_IDS = ["simple", "enhanced", "pro", "dev"] as const;
/** Last stop on the complexity slider; Custom is not a position. */
export const PRESET_SLIDER_MAX = PRESET_IDS.length - 1;
export type ComplexityPresetId = (typeof PRESET_IDS)[number];
export type ComplexityMatch = ComplexityPresetId | "custom";

/**
 * Every flag the presets overwrite. Cosmetic sliders (font, theme, gaps) stay
 * put when the user moves the complexity slider.
 */
export const COMPLEXITY_FLAG_KEYS = [
  "fullscreen",
  "hideSpacesInOverlay",
  "hideEssentialsInOverlay",
  "timers",
  "reuseExternalTabs",
  "groupFolders",
  "contextMenu",
  "todos",
  "statusColors",
  "tags",
  "mcp",
  "forgeTree",
  "hosts",
  "statusBar",
  "forgeLabels",
] as const;

export type ComplexityFlagKey = (typeof COMPLEXITY_FLAG_KEYS)[number];
export type ComplexityFlags = Pick<DisplaySettings, ComplexityFlagKey>;

/** Features that need a second overlay column, so they cannot sit in Spotlight. */
export const FULLSCREEN_REQUIRED = [
  "todos",
  "forgeTree",
] as const satisfies readonly ComplexityFlagKey[];

const SIMPLE_FLAGS: ComplexityFlags = {
  fullscreen: false,
  hideSpacesInOverlay: true,
  hideEssentialsInOverlay: true,
  timers: false,
  reuseExternalTabs: false,
  groupFolders: false,
  contextMenu: false,
  todos: false,
  statusColors: false,
  tags: false,
  mcp: false,
  forgeTree: false,
  hosts: false,
  statusBar: false,
  forgeLabels: false,
};

const ENHANCED_FLAGS: ComplexityFlags = {
  ...SIMPLE_FLAGS,
  timers: true,
  reuseExternalTabs: true,
  groupFolders: true,
  contextMenu: true,
};

const PRO_FLAGS: ComplexityFlags = {
  ...ENHANCED_FLAGS,
  fullscreen: true,
  hideSpacesInOverlay: false,
  hideEssentialsInOverlay: false,
  todos: true,
  statusColors: true,
};

export const PRESETS: Record<ComplexityPresetId, ComplexityFlags> = {
  simple: SIMPLE_FLAGS,
  enhanced: ENHANCED_FLAGS,
  pro: PRO_FLAGS,
  dev: {
    ...PRO_FLAGS,
    mcp: true,
    forgeTree: true,
    // Tags only show on issue and request rows, which need the issue navigator.
    tags: true,
    hosts: true,
    statusBar: true,
    forgeLabels: true,
  },
};

/** Row actions that follow complexity flags. */
export type TabActionFlags = Pick<
  DisplaySettings,
  "todos" | "timers" | "statusColors" | "tags" | "hosts"
>;

export function tabActionFlags(settings: DisplaySettings): TabActionFlags {
  return {
    todos: settings.todos,
    timers: settings.timers,
    statusColors: settings.statusColors,
    tags: settings.tags,
    hosts: settings.hosts,
  };
}

export function pickComplexityFlags(settings: DisplaySettings): ComplexityFlags {
  return Object.fromEntries(
    COMPLEXITY_FLAG_KEYS.map((key) => [key, settings[key]]),
  ) as ComplexityFlags;
}

/**
 * Repair a flag set so blocking features always sit on fullscreen.
 * Turning fullscreen off is {@link toggleComplexityFlag}, not this — a stored
 * `todos: true` with `fullscreen: false` is treated as "enable the column".
 */
export function constrainComplexityFlags(flags: ComplexityFlags): ComplexityFlags {
  if (!flags.todos && !flags.forgeTree) {
    return flags;
  }
  return { ...flags, fullscreen: true };
}

export function applyPreset(id: ComplexityPresetId): ComplexityFlags {
  return { ...PRESETS[id] };
}

export function matchPreset(settings: DisplaySettings): ComplexityMatch {
  const flags = pickComplexityFlags(settings);
  for (const id of PRESET_IDS) {
    const preset = PRESETS[id];
    if (COMPLEXITY_FLAG_KEYS.every((key) => flags[key] === preset[key])) {
      return id;
    }
  }
  return "custom";
}

/** Named stop the slider sits on when the checkboxes have left the presets. */
export function nearestPreset(settings: DisplaySettings): ComplexityPresetId {
  const flags = pickComplexityFlags(settings);
  let best: ComplexityPresetId = "simple";
  let bestScore = Number.POSITIVE_INFINITY;
  for (const id of PRESET_IDS) {
    const preset = PRESETS[id];
    let score = 0;
    for (const key of COMPLEXITY_FLAG_KEYS) {
      if (flags[key] !== preset[key]) score += 1;
    }
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

export function toggleComplexityFlag(
  settings: DisplaySettings,
  key: ComplexityFlagKey,
  value: boolean,
): ComplexityFlags {
  const next = { ...pickComplexityFlags(settings), [key]: value };
  if (key === "fullscreen" && !value) {
    next.todos = false;
    next.forgeTree = false;
    return next;
  }
  return constrainComplexityFlags(next);
}

/** Spaces and essentials grids are one checkbox in the complexity UI. */
export function toggleGrids(settings: DisplaySettings, visible: boolean): ComplexityFlags {
  return constrainComplexityFlags({
    ...pickComplexityFlags(settings),
    hideSpacesInOverlay: !visible,
    hideEssentialsInOverlay: !visible,
  });
}

export function gridsVisible(
  settings: Pick<ComplexityFlags, "hideSpacesInOverlay" | "hideEssentialsInOverlay">,
): boolean {
  return !settings.hideSpacesInOverlay && !settings.hideEssentialsInOverlay;
}

/**
 * Settings and first-run complexity UI. Flags stay in storage so presets
 * still match; the app only hides controls it cannot honour.
 */
export type SettingsCapabilityId =
  | "grids"
  | "hosts"
  | "mcp"
  | "nestedFolders"
  /** Issue tabs can be put in folders by project: only Zen has the button for it. */
  | "organizeIssues"
  | "overlayPinnedSources";

export type SettingsCapabilities = Record<SettingsCapabilityId, boolean>;

export const ZEN_SETTINGS_CAPABILITIES: SettingsCapabilities = {
  grids: true,
  hosts: true,
  mcp: true,
  nestedFolders: true,
  organizeIssues: true,
  overlayPinnedSources: true,
};

/**
 * Chrome has Deck's own spaces and essentials and its own MCP bridge. Folders in
 * folders are always listed as such, so there is no switch for that.
 */
export const CHROME_SETTINGS_CAPABILITIES: SettingsCapabilities = {
  grids: true,
  hosts: true,
  mcp: true,
  nestedFolders: false,
  organizeIssues: false,
  overlayPinnedSources: false,
};

/** How a click or drag in the tab list talks to the browser. */
export type SearchInteraction = {
  clickOpensTab: boolean;
  reorderTabs: boolean;
  openTabAction: boolean;
  preserveTabOrder: boolean;
  /** Rows are Deck's own tabs: closing, forge grouping and `>` commands go by Deck id. */
  deckBulkTabActions: boolean;
  /** A picked set shares the tab menu: copy links, close, pin, reload, duplicate, folders. */
  bulkTabActions: boolean;
  /**
   * A Shift-click also opens the clicked tab under the search. Off in Zen,
   * where a tab switch hides the search and the pick with it.
   */
  pickOpensTab: boolean;
  manageDeckFolders: boolean;
  /** Context-menu rename. Chrome keeps the name in Deck's own state, not the strip. */
  renameTabs: boolean;
  /**
   * The tab list looks and works like the side panel: essentials as tiles, the
   * space's pins, a divider, normal tabs, and the spaces as icons at the foot.
   */
  sidebarLayout?: boolean;
  /**
   * With nothing typed, `sidebarLayout` leaves out tabs of other spaces (Zen).
   * Chrome Deck Alt+F lists every space and names it on the row instead.
   */
  browseActiveSpace?: boolean;
  /**
   * Spaces as a switcher in the overlay (Zen's icon bar). Off in Chrome Deck:
   * Alt+F lists every space's tabs; the side panel is where you switch.
   */
  spaceSwitcher?: boolean;
  /** Essentials cannot be put in order: a dropped tab always goes last (Zen). */
  essentialsLast?: boolean;
  /** The space bar has a button for a new space, with or without a space menu. */
  addSpaces?: boolean;
  /** Right-clicking the tab list's empty space opens the list background menu. */
  listBackgroundMenu?: boolean;
  /** Shown above the first step of the first-run setup. */
  setupIntro?: string;
};

export const ZEN_SEARCH_INTERACTION: SearchInteraction = {
  clickOpensTab: true,
  reorderTabs: true,
  openTabAction: false,
  preserveTabOrder: false,
  deckBulkTabActions: false,
  bulkTabActions: true,
  pickOpensTab: false,
  manageDeckFolders: false,
  renameTabs: true,
  sidebarLayout: true,
  browseActiveSpace: true,
  spaceSwitcher: true,
  essentialsLast: true,
  addSpaces: true,
};

/**
 * Chrome Deck: the list is Deck's own tabs (deck-state plan phase 3) with
 * Deck order, drag reorder, pin/unpin and folders. Rows carry Deck ids in
 * `domId`, which these actions send.
 */
export const CHROME_SEARCH_INTERACTION: SearchInteraction = {
  clickOpensTab: true,
  reorderTabs: true,
  openTabAction: false,
  preserveTabOrder: true,
  deckBulkTabActions: true,
  bulkTabActions: true,
  pickOpensTab: true,
  manageDeckFolders: true,
  renameTabs: true,
  sidebarLayout: true,
  browseActiveSpace: false,
  spaceSwitcher: false,
  listBackgroundMenu: true,
  setupIntro:
    "Your open tabs are in TabDeck now: tabs you had pinned are pins, the rest are normal tabs. They are listed in the side panel (Alt+S), where Deck's tabs live from now on.",
};
