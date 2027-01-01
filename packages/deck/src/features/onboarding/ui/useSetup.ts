import { useStoredValue, type StoredStateCache } from "@browser-deck/ui/hooks/useStoredValue";
import {
  applyPreset,
  COMPLEXITY_FLAG_KEYS,
  COMPLEXITY_SETUP_DONE_KEY,
} from "../../settings/model/complexity";
import {
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
} from "../../settings/model/display-settings";
import {
  parseSetupStep,
  SETUP_STEP_KEY,
  SETUP_STEPS,
  setupStepBeside,
  type SetupStepId,
} from "../model/steps";

export interface Setup {
  /** False until storage answered, and then whether there is no setup to do. */
  loaded: boolean;
  /** Undefined while the setup does not have the search to itself. */
  step: SetupStepId | undefined;
  /** What the steps show and change: a new user starts from Simple. */
  settings: DisplaySettings;
  change: (changes: Partial<DisplaySettings>) => void;
  go: (by: 1 | -1) => void;
  /** Whichever step it is at: what is set by now stays, and it does not come back. */
  finish: () => void;
}

const FIRST = SETUP_STEPS[0].id;

/**
 * Where the first-run setup is. It counts as done until storage answers (or if it cannot
 * be read), so it never flashes over a returning user's search.
 *
 * Changes are saved right away, as on the settings page, so leaving halfway keeps what was
 * set. But nothing is saved before the user does something: this also runs in a page that is
 * loaded ahead and hidden, while a backup of their settings may still be on its way.
 */
export function useSetup(
  enabled: boolean,
  settings: { value: DisplaySettings; loaded: boolean },
  update: (changes: Partial<DisplaySettings>) => void,
  cache?: StoredStateCache,
): Setup {
  const done = useStoredValue(COMPLEXITY_SETUP_DONE_KEY, (raw) => raw === true, cache, {
    label: "setup",
    initial: true,
  });
  const at = useStoredValue(SETUP_STEP_KEY, parseSetupStep, cache, {
    label: "setup step",
    initial: null,
  });
  const loaded = done.loaded && at.loaded && settings.loaded;
  const step = at.value ?? FIRST;
  const untouched = COMPLEXITY_FLAG_KEYS.every(
    (key) => settings.value[key] === DEFAULT_DISPLAY_SETTINGS[key],
  );
  const start = at.value === null && untouched ? applyPreset("simple") : {};
  const moveTo = (next: SetupStepId | null) => {
    if (at.value === null) update(start);
    at.set(next);
  };
  return {
    loaded,
    step: enabled && loaded && !done.value ? step : undefined,
    settings: { ...settings.value, ...start },
    change: (changes) => {
      update({ ...start, ...changes });
      at.set(step);
    },
    go: (by) => moveTo(setupStepBeside(step, by) ?? step),
    finish: () => {
      done.set(true);
      moveTo(null);
    },
  };
}
