/**
 * Chrome Deck's export file: the shared settings and everything the user keeps in Deck.
 * Never in it: the switch that lets AI agents in, trusted certificates and the routes of
 * single tabs. Those are given per browser, by hand.
 */
import {
  countOf,
  describeFile,
  hasEnded,
  importedTodos,
  pickStored,
  SETTINGS_FILE_KEYS,
  settingsFileFormat,
  type ImportMode,
  type SettingsFile,
  type Stored,
} from "@browser-deck/deck/features/settings/model/settings-file";
import { parseTagDefinitions } from "@browser-deck/deck/features/tags/model/tags";
import { parseCustomTodos } from "@browser-deck/deck/features/todos/model/custom-todo";
import { parseDeckState, type DeckState } from "@/features/deck-state/model/schema";

const TAB_TIMERS_KEY = "deckTabValues:timers";

/** What the user keeps in Deck. An import of everything replaces all of it. */
const CONTENT_KEYS = [
  "deckState",
  "deckTabValues:labels",
  "deckTabValues:searchEngines",
  "deckTabValues:statuses",
  "deckTabValues:tags",
  "deckTabValues:todos",
  TAB_TIMERS_KEY,
  "customTodos",
  "tablessTimers",
  "todoOrder",
  "tabFolderCollapsed",
] as const;

export const BACKUP_KEYS: readonly string[] = [...SETTINGS_FILE_KEYS, ...CONTENT_KEYS];

/** From the settings page to the background. */
export const IMPORT_BACKUP_TYPE = "importDeckBackup";

export type ImportBackupMessage = {
  type: typeof IMPORT_BACKUP_TYPE;
  /** The file as it was read; checked again in the background. */
  text: string;
  mode: ImportMode;
};

const file = settingsFileFormat({
  format: "tabdeck-export",
  product: "TabDeck",
  keys: BACKUP_KEYS,
});

export const parseBackup = file.parse;

/** Without the tabs that were closed: those are history, not something the user keeps. */
export function serializeBackup(stored: Stored, now: Date): string {
  const { deckState } = stored;
  return file.serialize(
    deckState && typeof deckState === "object"
      ? { ...stored, deckState: { ...deckState, closedTabs: [] } }
      : stored,
    now,
  );
}

export function backupDeckState(data: Stored): DeckState | undefined {
  const state = parseDeckState(data.deckState);
  return state && state.spaces.length > 0 ? state : undefined;
}

export function describeBackup(backup: SettingsFile): { about: string; hasEverything: boolean } {
  const { data } = backup;
  const deck = backupDeckState(data);
  const about = describeFile(backup, [
    ...(deck
      ? [
          countOf(deck.spaces.length, "space"),
          countOf(deck.folders.length, "folder"),
          countOf(deck.tabs.length, "tab"),
        ]
      : ["settings only"]),
    countOf(parseCustomTodos(data.customTodos).length, "todo"),
    countOf(parseTagDefinitions(data.tagDefinitions).length, "tag"),
  ]);
  return { about, hasEverything: deck !== undefined };
}

/** What the user keeps, to store beside the Deck state. */
export function importedContent(data: Stored, now: number): { set: Stored; remove: string[] } {
  const keys = CONTENT_KEYS.filter((key) => key !== "deckState");
  const set = pickStored(data, keys);
  Object.assign(set, pickStored(importedTodos(data, now), Object.keys(set)));
  const tabTimers = set[TAB_TIMERS_KEY];
  if (tabTimers && typeof tabTimers === "object") {
    set[TAB_TIMERS_KEY] = Object.fromEntries(
      Object.entries(tabTimers as Record<string, { value?: { endAt?: number } } | null>).filter(
        ([, entry]) => entry?.value && !hasEnded(entry.value, now),
      ),
    );
  }
  return { set, remove: keys.filter((key) => set[key] === undefined) };
}
