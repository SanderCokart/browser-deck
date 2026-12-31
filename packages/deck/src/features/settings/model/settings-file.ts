/**
 * The export file of either app: one JSON file with some of its storage keys. What an
 * import makes of the settings both apps have is here too; the rest is the app's own.
 */
import * as v from "valibot";
import { hostOverrideListSchema } from "../../../shared/messaging/protocol";
import type { HostOverrideGroup } from "../../../shared/types";
import { parseQuickActions } from "../../actions/model/quick-actions";
import { parseCustomIcons, parseSavedIcons, parseZenIcons } from "../../icons/model/saved-icons";
import { parseTagDefinitions } from "../../tags/model/tags";
import { parseTablessTimers } from "../../timers/model/tabless-timer";
import { parseCustomTodos } from "../../todos/model/custom-todo";

export type Stored = Record<string, unknown>;
export type ImportMode = "settings" | "everything";

/** How Deck looks and works, in both apps. */
export const SETTINGS_FILE_KEYS = [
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

const FILE_VERSION = 1;

const fileSchema = v.object({
  format: v.string(),
  version: v.number(),
  exportedAt: v.fallback(v.string(), ""),
  data: v.record(v.string(), v.unknown()),
});

export type SettingsFile = { exportedAt: string; data: Stored };

export const pickStored = (stored: Stored, keys: readonly string[]): Stored =>
  Object.fromEntries(
    keys.flatMap((key) => (stored[key] === undefined ? [] : [[key, stored[key]] as const])),
  );

/** One app's file: only `keys` go in, and only they come out. */
export function settingsFileFormat({
  format,
  product,
  keys,
}: {
  format: string;
  /** The app's name, for the user. */
  product: string;
  keys: readonly string[];
}) {
  return {
    serialize: (stored: Stored, now: Date): string =>
      JSON.stringify({
        format,
        version: FILE_VERSION,
        exportedAt: now.toISOString(),
        data: pickStored(stored, keys),
      }),
    /** Throws with a message for the user when it is not such a file. */
    parse(text: string): SettingsFile {
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
      const file = v.safeParse(fileSchema, json);
      if (!file.success || file.output.format !== format) {
        throw new Error(`This is not a ${product} export file.`);
      }
      if (file.output.version > FILE_VERSION) {
        throw new Error(`This file is from a newer ${product}. Update ${product} here first.`);
      }
      return { exportedAt: file.output.exportedAt, data: pickStored(file.output.data, keys) };
    },
  };
}

export const exportFileName = (name: string, now: Date) =>
  `${name}-${[now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")}.json`;

export const countOf = (number: number, one: string) =>
  `${number} ${one}${number === 1 ? "" : "s"}`;

/** "Exported <when>: 2 todos, 1 tag." */
export function describeFile({ exportedAt }: SettingsFile, parts: string[]): string {
  const date = new Date(exportedAt);
  const from = Number.isNaN(date.getTime()) ? "This file" : `Exported ${date.toLocaleString()}`;
  return `${from}: ${parts.join(", ")}.`;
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
 * tabs here can use them; only "everything" replaces the tags. `routes` is apart, as Zen
 * Deck's background has to be told; undefined when there are none to add.
 */
export function importedSettings(
  current: Stored,
  data: Stored,
  mode: ImportMode,
): { set: Stored; routes?: HostOverrideGroup[] } {
  const set = pickStored(data, ["displaySettings", "complexitySetupDone", "forgeGroupByIssue"]);
  if (data.quickActions !== undefined) set.quickActions = parseQuickActions(data.quickActions);
  if (data.tagDefinitions !== undefined) {
    set.tagDefinitions = mergeTags(
      data.tagDefinitions,
      mode === "everything" ? [] : current.tagDefinitions,
    );
  }
  for (const [key, parse] of [
    ["savedIcons", parseSavedIcons],
    ["customIcons", parseCustomIcons],
    ["zenIcons", parseZenIcons],
  ] as const) {
    if (data[key] !== undefined) set[key] = { ...parse(current[key]), ...parse(data[key]) };
  }
  const routes = mergeRoutes(current.globalHostOverrides, data.globalHostOverrides);
  return { set, ...(routes ? { routes } : {}) };
}

/** Ended since the export: ringing now would help nobody. A repeating one goes on. */
export const hasEnded = (timer: { endAt?: number | undefined; repeat?: unknown }, now: number) =>
  timer.endAt !== undefined && timer.endAt <= now && timer.repeat === undefined;

/** The todos and timers that are not on a tab, without the timers that ended. */
export function importedTodos(data: Stored, now: number) {
  return {
    customTodos: parseCustomTodos(data.customTodos).map((todo) => {
      const { endAt: _ended, ...rest } = todo;
      return hasEnded(todo, now) ? rest : todo;
    }),
    tablessTimers: parseTablessTimers(data.tablessTimers).filter((timer) => !hasEnded(timer, now)),
  };
}
