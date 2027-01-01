import type {
  Ring,
  TutorialApp,
  TutorialContext,
  TutorialPlace,
  TutorialStep,
  TutorialView,
} from "./steps";

/**
 * In `storage.local`: the id of the step someone is at, or null. With `OPENED` after it
 * once they opened a tab there.
 */
export const TUTORIAL_STEP_KEY = "tutorialStep";

const OPENED = "/opened";
export const openedAt = (stepId: string): string => stepId + OPENED;
export const isOpened = (stored: unknown): boolean =>
  typeof stored === "string" && stored.endsWith(OPENED);

export const parseTutorialStep = (raw: unknown): string | null =>
  typeof raw === "string" ? raw : null;

export const forApp = <T extends string>(
  value: T | { zen: T; chrome: T },
  app: TutorialApp["app"],
): T => (typeof value === "string" ? value : value[app]);

export const stepsFor = (all: readonly TutorialStep[], context: TutorialContext): TutorialStep[] =>
  all.filter((step) => step.when?.(context) ?? true);

/**
 * The step to show for a stored id. A step whose feature was turned off meanwhile
 * gives way to the next one; an id from another version starts over.
 */
export function currentStep(
  all: readonly TutorialStep[],
  context: TutorialContext,
  id: string | null,
): TutorialStep | undefined {
  if (id === null) return undefined;
  const from = Math.max(
    0,
    all.findIndex((step) => step.id === id.replace(OPENED, "")),
  );
  return stepsFor(all.slice(from), context)[0];
}

/** The step before (-1) or after (1) one; undefined past either end. */
export function stepBeside(
  all: readonly TutorialStep[],
  context: TutorialContext,
  step: TutorialStep,
  by: 1 | -1,
): TutorialStep | undefined {
  const steps = stepsFor(all, context);
  return steps[steps.indexOf(step) + by];
}

/**
 * How things were when the step started, following them down: after a timer ran out
 * meanwhile, a new one still counts.
 */
export function lowered(before: TutorialView, now: TutorialView): TutorialView {
  return {
    query: now.query === "" ? "" : before.query,
    tabMenuOpen: before.tabMenuOpen && now.tabMenuOpen,
    hostsOpen: before.hostsOpen && now.hostsOpen,
    pickedTabs: Math.min(before.pickedTabs, now.pickedTabs),
    timers: Math.min(before.timers, now.timers),
    todos: Math.min(before.todos, now.todos),
    coloured: Math.min(before.coloured, now.coloured),
    pins: Math.min(before.pins, now.pins),
    splits: Math.min(before.splits, now.splits),
  };
}

/** What the surface that does not have the step says instead. */
export const ELSEWHERE: Record<
  TutorialPlace,
  { title: string; text: string; rings?: readonly Ring[] }
> = {
  search: { title: "On to the search", text: "The tour goes on there. Press `{search}`." },
  panel: {
    title: "On to the side panel",
    text: "The tour goes on there. Press `{sidePanel}`, or right-click a page and choose Open TabDeck side panel.",
  },
  settings: {
    title: "Changed your mind?",
    text: "Do you want to change any of this later? You can, in Settings: press `⚙` in the search, or Deck's icon in the toolbar. Have a look there to finish the tour.",
    rings: [{ part: "[aria-label='Open display settings']" }],
  },
};
