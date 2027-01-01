import type { TourKey, TourShortcuts } from "@browser-deck/deck/features/tutorial/model/keys";
import type { TutorialApp } from "@browser-deck/deck/features/tutorial/model/steps";
import { canSplitTabs } from "@/features/deck-state/split-view";
import { COMMAND, DECK_COMMANDS } from "@/features/shortcuts/commands";

const KEYS: readonly TourKey[] = [
  ...(["search", "sidePanel", "nextSpace", "previousSpace"] as const),
  ...(["rename", "timer", "duplicate"] as const),
];

const shortcuts: TourShortcuts = Object.fromEntries(
  KEYS.map((key) => {
    const command = COMMAND[key as keyof typeof COMMAND];
    const fallback = DECK_COMMANDS.find(({ id }) => id === command)?.key ?? "";
    return [key, { command, fallback }];
  }),
);

/** What Chrome Deck's tutorial has besides the steps of the settings. */
export const chromeTutorial = (): TutorialApp => ({
  app: "chrome",
  splitView: canSplitTabs(),
  shortcuts,
});
