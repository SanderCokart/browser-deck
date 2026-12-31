/**
 * Zen Deck's export file: its settings, todos and timers. Spaces, folders and tabs are
 * Zen's own, which syncs them itself. Never in it: the switch that lets AI agents in,
 * and the routes of single tabs.
 */
import {
  countOf,
  describeFile,
  importedSettings,
  importedTodos,
  pickStored,
  SETTINGS_FILE_KEYS,
  settingsFileFormat,
  type ImportMode,
  type SettingsFile,
  type Stored,
} from "@browser-deck/deck/features/settings/model/settings-file";
import { parseTagDefinitions } from "@browser-deck/deck/features/tags/model/tags";
import { parseEssentialTabNames } from "@browser-deck/deck/features/search/model/essential-tab-names";
import { parseSpaceLooks } from "@/features/zen/space-looks";

/** By the ids of spaces and tabs, so an import adds them to the ones here. */
const BY_ID_KEYS = { spaceLooks: parseSpaceLooks, essentialTabNames: parseEssentialTabNames };
const CONTENT_KEYS = ["customTodos", "tablessTimers", "todoOrder"] as const;

export const EXPORT_KEYS: readonly string[] = [
  // Zen Deck reads Zen's icons from Zen at every start.
  ...SETTINGS_FILE_KEYS.filter((key) => key !== "zenIcons"),
  ...Object.keys(BY_ID_KEYS),
  ...CONTENT_KEYS,
];

export const exportFile = settingsFileFormat({
  format: "zendeck-export",
  product: "Zen Deck",
  keys: EXPORT_KEYS,
});

export function describeExport(file: SettingsFile): { about: string; hasEverything: boolean } {
  const { customTodos, tablessTimers } = importedTodos(file.data, 0);
  return {
    about: describeFile(file, [
      "your settings",
      countOf(parseTagDefinitions(file.data.tagDefinitions).length, "tag"),
      countOf(customTodos.length, "todo"),
      countOf(tablessTimers.length, "timer"),
    ]),
    hasEverything: customTodos.length > 0 || tablessTimers.length > 0,
  };
}

/** `routes` go through the background, which keeps the host overrides in memory. */
export function importChanges(current: Stored, data: Stored, mode: ImportMode, now: number) {
  const { set, routes } = importedSettings(current, data, mode);
  for (const [key, parse] of Object.entries(BY_ID_KEYS)) {
    if (data[key] !== undefined) set[key] = { ...parse(current[key]), ...parse(data[key]) };
  }
  if (mode === "everything") {
    Object.assign(set, importedTodos(data, now), pickStored(data, ["todoOrder"]));
  }
  return { set, routes };
}
