/**
 * The export file: what goes in, and what an import makes of it. Never in it: the
 * switch that lets AI agents in, trusted certificates and the routes of single tabs.
 * Those are given per browser, by hand.
 */
import * as v from "valibot";
import { parseQuickActions } from "@browser-deck/deck/features/actions/model/quick-actions";
import {
  parseCustomIcons,
  parseSavedIcons,
  parseZenIcons,
} from "@browser-deck/deck/features/icons/model/saved-icons";
import { parseTagDefinitions } from "@browser-deck/deck/features/tags/model/tags";
import { parseTablessTimers } from "@browser-deck/deck/features/timers/model/tabless-timer";
import { parseCustomTodos } from "@browser-deck/deck/features/todos/model/custom-todo";
import { hostOverrideListSchema } from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { parseDeckState, type DeckState } from "@/features/deck-state/model/schema";

type Stored = Record<string, unknown>;

/** How Deck looks and works. */
const SETTINGS_KEYS = [
  "displaySettings",
  "complexitySetupDone",
  "quickActions",
  "tagDefinitions",
  "forgeGroupByIssue",
  "savedIcons",
  "customIcons",
  "zenIcons",
  "globalHostOverrides",
] as const;

const TAB_TIMERS_KEY = "deckTabValues:timers";

/** What the user keeps in Deck. An import of everything replaces all of it. */
const CONTENT_KEYS = [
  "deckState",
  "deckTabValues:labels",
  "deckTabValues:statuses",
  "deckTabValues:tags",
  "deckTabValues:todos",
  TAB_TIMERS_KEY,
  "customTodos",
  "tablessTimers",
  "todoOrder",
  "tabFolderCollapsed",
] as const;

export const BACKUP_KEYS: readonly string[] = [...SETTINGS_KEYS, ...CONTENT_KEYS];

export type ImportMode = "settings" | "everything";

/** From the settings page to the background. */
export const IMPORT_BACKUP_TYPE = "importDeckBackup";

export type ImportBackupMessage = {
  type: typeof IMPORT_BACKUP_TYPE;
  /** The file as it was read; checked again here. */
  text: string;
  mode: ImportMode;
};

const BACKUP_FORMAT = "tabdeck-export";
const BACKUP_VERSION = 1;

const fileSchema = v.object({
  format: v.literal(BACKUP_FORMAT),
  version: v.number(),
  exportedAt: v.fallback(v.string(), ""),
  data: v.record(v.string(), v.unknown()),
});

const pick = (stored: Stored, keys: readonly string[]): Stored =>
  Object.fromEntries(
    keys.flatMap((key) => (stored[key] === undefined ? [] : [[key, stored[key]] as const])),
  );

/** Without the tabs that were closed: those are history, not something the user keeps. */
export function serializeBackup(stored: Stored, now: Date): string {
  const data = pick(stored, BACKUP_KEYS);
  if (data.deckState && typeof data.deckState === "object") {
    data.deckState = { ...data.deckState, closedTabs: [] };
  }
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data,
  });
}

export const backupFileName = (now: Date) =>
  `tabdeck-${[now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")}.json`;

export type Backup = { exportedAt: string; data: Stored };

/** Reads an export file. Throws with a message for the user when it is not one. */
export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  const file = v.safeParse(fileSchema, json);
  if (!file.success) throw new Error("This is not a TabDeck export file.");
  if (file.output.version > BACKUP_VERSION) {
    throw new Error("This file is from a newer TabDeck. Update TabDeck here first.");
  }
  return { exportedAt: file.output.exportedAt, data: pick(file.output.data, BACKUP_KEYS) };
}

export type BackupSummary = {
  /** Undefined for a file without spaces and tabs: only its settings can be imported. */
  deck?: { spaces: number; folders: number; tabs: number };
  todos: number;
  tags: number;
};

export function summarizeBackup({ data }: Backup): BackupSummary {
  const deck = backupDeckState(data);
  return {
    ...(deck
      ? {
          deck: {
            spaces: deck.spaces.length,
            folders: deck.folders.length,
            tabs: deck.tabs.length,
          },
        }
      : {}),
    todos: parseCustomTodos(data.customTodos).length,
    tags: parseTagDefinitions(data.tagDefinitions).length,
  };
}

export function backupDeckState(data: Stored): DeckState | undefined {
  const state = parseDeckState(data.deckState);
  return state && state.spaces.length > 0 ? state : undefined;
}

/** Both lists; `first` wins where a tag is in both, by id or by name. */
export const mergeTags = (first: unknown, second: unknown) =>
  parseTagDefinitions([...parseTagDefinitions(first), ...parseTagDefinitions(second)]);

/** Routes a file brings in stay off until the user turns them on, and never replace one. */
function mergeRoutes(current: unknown, imported: unknown): HostOverrideGroup[] | undefined {
  const added = v.safeParse(hostOverrideListSchema, imported);
  const own = v.safeParse(hostOverrideListSchema, current ?? []);
  if (!added.success || !own.success) return undefined;
  const known = new Set(own.output.map((group) => group.ip));
  const ids = new Set(own.output.map((group) => group.id));
  const fresh = added.output.filter((group) => !known.has(group.ip) && !ids.has(group.id));
  const merged = [...own.output, ...fresh.map((group) => ({ ...group, enabled: false }))];
  return fresh.length > 0 && v.is(hostOverrideListSchema, merged) ? merged : undefined;
}

/**
 * The settings to store. Images, icons, tags and routes already here stay, as spaces and
 * tabs here can use them; only "everything" replaces the tags.
 */
export function importedSettings(current: Stored, data: Stored, mode: ImportMode): Stored {
  const next = pick(data, ["displaySettings", "complexitySetupDone", "forgeGroupByIssue"]);
  if (data.quickActions !== undefined) next.quickActions = parseQuickActions(data.quickActions);
  if (data.tagDefinitions !== undefined) {
    next.tagDefinitions = mergeTags(
      data.tagDefinitions,
      mode === "everything" ? [] : current.tagDefinitions,
    );
  }
  for (const [key, parse] of [
    ["savedIcons", parseSavedIcons],
    ["customIcons", parseCustomIcons],
    ["zenIcons", parseZenIcons],
  ] as const) {
    if (data[key] !== undefined) next[key] = { ...parse(current[key]), ...parse(data[key]) };
  }
  const routes = mergeRoutes(current.globalHostOverrides, data.globalHostOverrides);
  if (routes) next.globalHostOverrides = routes;
  return next;
}

/**
 * What the user keeps, to store beside the Deck state. Timers that ended since the
 * export go, or all of them would ring at once.
 */
export function importedContent(data: Stored, now: number): { set: Stored; remove: string[] } {
  const over = (timer: { endAt?: number | undefined; repeat?: unknown }) =>
    timer.endAt !== undefined && timer.endAt <= now && timer.repeat === undefined;
  const set = pick(
    data,
    CONTENT_KEYS.filter((key) => key !== "deckState"),
  );
  if (set.customTodos !== undefined) {
    set.customTodos = parseCustomTodos(set.customTodos).map((todo) => {
      const { endAt: _ended, ...rest } = todo;
      return over(todo) ? rest : todo;
    });
  }
  if (set.tablessTimers !== undefined) {
    set.tablessTimers = parseTablessTimers(set.tablessTimers).filter((timer) => !over(timer));
  }
  const tabTimers = set[TAB_TIMERS_KEY];
  if (tabTimers && typeof tabTimers === "object") {
    set[TAB_TIMERS_KEY] = Object.fromEntries(
      Object.entries(tabTimers as Record<string, { value?: { endAt?: number } } | null>).filter(
        ([, entry]) => entry?.value && !over(entry.value),
      ),
    );
  }
  return {
    set,
    remove: CONTENT_KEYS.filter((key) => key !== "deckState" && set[key] === undefined),
  };
}
