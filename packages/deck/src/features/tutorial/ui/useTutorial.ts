import { useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";
import type { DisplaySettings } from "../../settings/model/display-settings";
import { fillKeys } from "../model/keys";
import {
  currentStep,
  isOpened,
  openedAt,
  parseTutorialStep,
  stepBeside,
  stepsFor,
  TUTORIAL_STEP_KEY,
} from "../model/progress";
import { parseDemoSpace, TUTORIAL_SPACE_KEY } from "../model/demo";
import { useTourKeys } from "./useTourKeys";
import { TUTORIAL, type TutorialApp, type TutorialStep } from "../model/steps";

export interface Tutorial {
  app: TutorialApp["app"];
  /** Puts the keys that are set in a text; undefined until they are known. */
  withShortcuts: ((text: string) => string) | undefined;
  /** Undefined while the tutorial is not running. */
  step: TutorialStep | undefined;
  previous: TutorialStep | undefined;
  /** 1 is the first step. */
  number: number;
  count: number;
  start: () => void;
  stop: () => void;
  /** They opened a tab during this step, which has its own text for that. */
  opened: boolean;
  /** Call when a tab opens from the search; only a step that says so takes notice. */
  tabOpened: () => void;
  /** The space the tour runs in; undefined while it is being made. "" is none. */
  space: string | undefined;
  /** When the tour started (`Date.now()`); what was typed since is shown in it. */
  since: number;
  /** False until storage was read. */
  loaded: boolean;
  /** Past the last step it ends. */
  next: () => void;
  back: () => void;
}

/**
 * The tutorial's progress, kept in storage: the search closes whenever a tab opens, and
 * in Chrome Deck the steps go on in the side panel.
 */
export function useTutorial(app: TutorialApp, settings: DisplaySettings): Tutorial {
  const { value, set, loaded } = useStoredValue(TUTORIAL_STEP_KEY, parseTutorialStep, undefined, {
    label: "tutorial",
    initial: null,
  });
  const { value: space } = useStoredValue(TUTORIAL_SPACE_KEY, parseDemoSpace, undefined, {
    label: "tutorial space",
    initial: null,
  });
  const keys = useTourKeys(app);
  const context = { ...app, settings };
  const steps = stepsFor(TUTORIAL, context);
  const step = currentStep(TUTORIAL, context, value);
  const opened = isOpened(value) && step?.opened !== undefined && value === openedAt(step.id);
  const previous = step && stepBeside(TUTORIAL, context, step, -1);
  return {
    app: app.app,
    withShortcuts: keys && ((text) => fillKeys(text, app.shortcuts, keys)),
    step,
    previous,
    number: step ? steps.indexOf(step) + 1 : 0,
    count: steps.length,
    opened,
    loaded,
    space: space?.id,
    since: space?.at ?? 0,
    tabOpened: () => step?.opened && set(openedAt(step.id)),
    start: () => {
      // Over again: ending it first gets it a new space.
      if (step) set(null);
      set(steps[0]?.id ?? null);
    },
    stop: () => set(null),
    next: () => set((step && stepBeside(TUTORIAL, context, step, 1)?.id) ?? null),
    back: () => previous && set(previous.id),
  };
}
