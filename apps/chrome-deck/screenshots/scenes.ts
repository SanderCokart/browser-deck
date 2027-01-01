import {
  clampOpenTransitionMs,
  DEFAULT_DISPLAY_SETTINGS,
  OPEN_TRANSITIONS,
  type DisplaySettings,
  type OpenTransition,
} from "@browser-deck/deck/features/settings/model/display-settings";
import { applyPreset } from "@browser-deck/deck/features/settings/model/complexity";
import { SETUP_STEPS, type SetupStepId } from "@browser-deck/deck/features/onboarding/model/steps";
import type { OmnibarView } from "@browser-deck/deck/shared/messaging/protocol";
import type { SearchLayout } from "@browser-deck/deck/features/search/ui/types";
import { DEMO_HOST_TAB, type DEMO_HOSTS, type DemoSpace } from "@/screenshots/demo-data";

export type HarnessSurface = "search" | "settings" | "timer" | "sidebar" | "hosts";

export interface HarnessScene {
  id: string;
  surface: HarnessSurface;
  layout?: SearchLayout;
  displaySettings?: Partial<DisplaySettings>;
  initialView?: OmnibarView;
  /** Leave the required shortcuts unbound, so the notice bar shows. */
  missingShortcuts?: boolean;
  /** The space on screen; Work, with the default theme, unless set. */
  space?: DemoSpace;
  /** Which host override situation the mock answers with. */
  hosts?: keyof typeof DEMO_HOSTS;
  /** Rows have the user's own keys too. */
  quickActions?: boolean;
  /** The tour is at this step, in its own space. */
  tutorialStep?: string;
  /** A new user, at this step of the setup. */
  setupStep?: SetupStepId;
  /** Two tabs side by side: Deck ids, left then right. */
  split?: [left: string, right: string];
  /** A page to paste into, instead of the article. */
  notes?: boolean;
}

/**
 * Host overrides (for HTTPS) and MCP need a local program, so the harness
 * keeps those flags off even on the Dev preset: the shots show Chrome Deck
 * as it works on its own. Only the host override scenes turn `hosts` on.
 */
const CHROME_BASE = {
  ...applyPreset("dev"),
  hosts: false,
  mcp: false,
};

const SCENES: Record<string, HarnessScene> = {
  "search-omnibar": { id: "search-omnibar", surface: "search", layout: "overlay" },
  "concept-simple": {
    id: "concept-simple",
    surface: "search",
    layout: "overlay",
    displaySettings: applyPreset("simple"),
  },
  "search-popup": { id: "search-popup", surface: "search", layout: "popup" },
  newtab: { id: "newtab", surface: "search", layout: "newtab" },
  sidebar: { id: "sidebar", surface: "sidebar" },
  "sidebar-notes": { id: "sidebar-notes", surface: "sidebar", notes: true },
  "sidebar-split": {
    id: "sidebar-split",
    surface: "sidebar",
    split: ["deck-tab-weekly", "deck-tab-roadmap"],
  },
  ...Object.fromEntries(
    SETUP_STEPS.map(({ id }) => [
      `setup-${id}`,
      { id: `setup-${id}`, surface: "search", layout: "overlay", setupStep: id } as const,
    ]),
  ),
  // What a new user starts from.
  "setup-complexity": {
    id: "setup-complexity",
    surface: "search",
    layout: "overlay",
    setupStep: "complexity",
    displaySettings: applyPreset("simple"),
  },
  tutorial: { id: "tutorial", surface: "search", layout: "newtab", tutorialStep: "menu" },
  "sidebar-personal": { id: "sidebar-personal", surface: "sidebar", space: "personal" },
  "sidebar-research": { id: "sidebar-research", surface: "sidebar", space: "research" },
  "search-personal": {
    id: "search-personal",
    surface: "search",
    layout: "overlay",
    space: "personal",
  },
  "newtab-research": {
    id: "newtab-research",
    surface: "search",
    layout: "newtab",
    space: "research",
  },
  "quick-action-icons": { id: "quick-action-icons", surface: "settings", quickActions: true },
  "host-overrides": {
    id: "host-overrides",
    surface: "search",
    layout: "overlay",
    displaySettings: { hosts: true },
    initialView: { kind: "hosts", tabId: DEMO_HOST_TAB },
    hosts: "allTabs",
  },
  "host-helper-setup": {
    id: "host-helper-setup",
    surface: "hosts",
    displaySettings: { hosts: true },
    hosts: "helperSetup",
  },
  "host-single-tab": {
    id: "host-single-tab",
    surface: "hosts",
    displaySettings: { hosts: true },
    hosts: "singleTab",
  },
  "shortcut-notice": {
    id: "shortcut-notice",
    surface: "search",
    layout: "overlay",
    missingShortcuts: true,
  },
  "timers-from-search": {
    id: "timers-from-search",
    surface: "search",
    layout: "overlay",
    initialView: { kind: "timers" },
  },
  "timer-form": {
    id: "timer-form",
    surface: "search",
    layout: "overlay",
    initialView: { kind: "timer", tabId: 1 },
  },
  // Detection off, so forge tabs stay in the tab list and the collapse
  // controls sit on the folder sections.
  "collapsed-folders": {
    id: "collapsed-folders",
    surface: "search",
    layout: "overlay",
    displaySettings: { detectForgeIssues: false },
  },
  "display-colors": {
    id: "display-colors",
    surface: "search",
    layout: "overlay",
    displaySettings: {
      theme: "dark",
      accentColor: "#e0943a",
      chassisColor: "#161311",
      panelColor: "#221c19",
    },
  },
  "spacing-size-and-zoom": {
    id: "spacing-size-and-zoom",
    surface: "search",
    layout: "overlay",
    displaySettings: {
      fontSize: 16,
      uiScale: 1.2,
      folderGap: 20,
      sectionGap: 12,
    },
  },
  "display-settings": { id: "display-settings", surface: "settings" },
  "custom-colors-settings": {
    id: "custom-colors-settings",
    surface: "settings",
    displaySettings: {
      theme: "dark",
      accentColor: "#e0943a",
      chassisColor: "#161311",
      panelColor: "#221c19",
    },
  },
  "timer-popup": { id: "timer-popup", surface: "timer" },
};

export function sceneFromSearch(search: string): HarnessScene {
  const id = new URLSearchParams(search).get("scene") ?? "search-omnibar";
  return SCENES[id] ?? SCENES["search-omnibar"]!;
}

function isOpenTransition(value: string | null): value is OpenTransition {
  return value !== null && (OPEN_TRANSITIONS as readonly string[]).includes(value);
}

/** `?transition=zoom&ms=500` overrides the scene so GIF flows can pick a motion. */
export function displaySettingsFor(scene: HarnessScene, search = ""): DisplaySettings {
  const params = new URLSearchParams(search);
  const transition = params.get("transition");
  const msRaw = params.get("ms");
  return {
    ...DEFAULT_DISPLAY_SETTINGS,
    ...CHROME_BASE,
    ...scene.displaySettings,
    ...(isOpenTransition(transition) ? { openTransition: transition } : {}),
    ...(msRaw !== null && msRaw !== ""
      ? { openTransitionMs: clampOpenTransitionMs(Number(msRaw)) }
      : {}),
  };
}
