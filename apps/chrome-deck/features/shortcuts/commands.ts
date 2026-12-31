/**
 * Chrome Deck's keyboard commands, in the order chrome://extensions/shortcuts
 * shows them. `wxt.config.ts` builds the manifest `commands` from this list,
 * the background dispatches on `COMMAND`, and the search's reminder bar
 * (`required-shortcuts.ts`) names the same keys.
 *
 * Chrome ignores the manifest order and sorts commands by id, so each id
 * starts with its position. Renaming an id drops the key bound to the old
 * one, suggested keys included: Chrome stores bindings by id and only
 * applies `suggested_key` on install, and the stale binding still holds the
 * key. The user rebinds (the reminder bar asks); 1.0.1 renamed them all once,
 * on purpose (2026-12-16). Do not rename ids again without a reason as good.
 *
 * Every description ends with the key Deck expects. Chrome takes four
 * suggested keys at most and refuses some outright (Alt+F is Chrome's menu
 * on Windows, Ctrl+W cannot be suggested, Ctrl+Alt clashes with AltGr), so
 * the others are bound by hand.
 */

export const COMMAND = {
  search: "1-show-omnibar",
  sidePanel: "2-open-side-panel",
  close: "3-close-or-unload",
  nextSpace: "4-next-space",
  previousSpace: "5-previous-space",
  rename: "6-rename-tab",
  timer: "7-set-tab-timer",
  duplicate: "8-duplicate-tab",
} as const;

export type DeckCommandId = (typeof COMMAND)[keyof typeof COMMAND];

export interface DeckCommand {
  id: DeckCommandId;
  /** The key as the user types it on Chrome's shortcuts page. */
  key: string;
  /** Chrome's own key name, when the manifest suggests it. */
  suggestedKey?: string;
  /** Shown on Chrome's shortcuts page; the key is appended. */
  description: string;
  /** What the key does, for the reminder bar ("Alt+F opens the search"). */
  purpose: string;
}

export const DECK_COMMANDS: readonly DeckCommand[] = [
  {
    id: COMMAND.search,
    key: "Alt+F",
    // Chrome drops it on Windows (its menu key); suggested for other systems.
    suggestedKey: "Alt+F",
    description: "Open the tab search",
    purpose: "opens the search",
  },
  {
    id: COMMAND.sidePanel,
    key: "Alt+S",
    suggestedKey: "Alt+S",
    description: "Open or close the side panel",
    purpose: "opens the side panel",
  },
  {
    id: COMMAND.close,
    key: "Ctrl+W",
    description: "Close the tab, or unload a pin",
    purpose: "closes tabs the Deck way",
  },
  {
    id: COMMAND.nextSpace,
    key: "Alt+Shift+→",
    suggestedKey: "Alt+Shift+Right",
    description: "Switch to the next space",
    purpose: "switches to the next space",
  },
  {
    id: COMMAND.previousSpace,
    key: "Alt+Shift+←",
    suggestedKey: "Alt+Shift+Left",
    description: "Switch to the previous space",
    purpose: "switches to the previous space",
  },
  {
    id: COMMAND.rename,
    key: "Alt+R",
    description: "Rename the current tab",
    purpose: "renames the tab",
  },
  {
    id: COMMAND.timer,
    key: "Alt+T",
    description: "Set a timer on the current tab",
    purpose: "sets a timer on the tab",
  },
  {
    id: COMMAND.duplicate,
    // Not Alt+D: that is Chrome's key for the address bar.
    key: "Alt+Shift+D",
    description: "Duplicate the current tab",
    purpose: "duplicates the tab",
  },
];

/** The manifest's `commands` block. */
export function manifestCommands(
  commands: readonly DeckCommand[] = DECK_COMMANDS,
): Record<string, { description: string; suggested_key?: { default: string } }> {
  return Object.fromEntries(
    commands.map((command) => [
      command.id,
      {
        description: `${command.description} (${command.key})`,
        ...(command.suggestedKey ? { suggested_key: { default: command.suggestedKey } } : {}),
      },
    ]),
  );
}
