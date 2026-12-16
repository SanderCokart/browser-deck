import type { RequiredShortcut } from "@browser-deck/deck/features/shortcuts/model/missing-shortcuts";
import { DECK_COMMANDS } from "@/features/shortcuts/commands";

/**
 * Every Deck command, in the shortcuts page's order. Chrome leaves several
 * unbound (Alt+F is its menu on Windows, Ctrl+W cannot be suggested, only
 * four keys can be suggested at all), so the search shows a bar naming each
 * key still unset at chrome://extensions/shortcuts.
 */
export const CHROME_REQUIRED_SHORTCUTS: readonly RequiredShortcut[] = DECK_COMMANDS.map(
  ({ id, key, purpose }) => ({ name: id, key, purpose }),
);
