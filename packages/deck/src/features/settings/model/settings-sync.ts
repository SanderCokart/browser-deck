/**
 * Which way each setting goes between this browser and the user's account, Google's or
 * Mozilla's (`storage.sync`). Only small settings: a browser takes 8 KB an item. Tabs,
 * todos and images stay here, and so do host overrides, which name private servers.
 */
import { parseQuickActions } from "../../actions/model/quick-actions";
import { parseIconRef } from "../../icons/model/icon-ref";
import { parseSavedIcons } from "../../icons/model/saved-icons";
import { mergeTags } from "./settings-file";

/** Local only: whether this browser takes part. */
export const SETTINGS_SYNC_ENABLED_KEY = "settingsSyncEnabled";
/** Local only: each setting as it was when this browser and the account last agreed. */
export const SETTINGS_SYNC_BASE_KEY = "settingsSyncBase";
/** Local only: what went wrong last, for the settings page. */
export const SETTINGS_SYNC_STATUS_KEY = "settingsSyncStatus";
/** In the account: the drawings of the icons that quick actions use. */
export const SYNCED_ICONS_KEY = "quickActionIcons";

export type SyncedSetting = {
  key: string;
  /** What it is, for the user. */
  label: string;
  /** Puts both sides together when a browser joins, or both changed. Default: the account wins. */
  merge?: (account: unknown, here: unknown) => unknown;
};

/** What both apps sync. Tags are put together, as tabs here may have them. */
export const SHARED_SYNCED_SETTINGS: readonly SyncedSetting[] = [
  { key: "displaySettings", label: "display settings" },
  { key: "quickActions", label: "quick actions" },
  { key: "tagDefinitions", label: "tags", merge: mergeTags },
];

export type SyncStatus = { error?: string };

/** `storage.sync.QUOTA_BYTES_PER_ITEM`: the key and the value as JSON. */
const ITEM_MAX_BYTES = 8192;

export const fitsInSync = (key: string, value: unknown) =>
  new TextEncoder().encode(key + JSON.stringify(value)).length <= ITEM_MAX_BYTES;

/** The same text for the same content: Chrome's storage does not keep the order of keys. */
export function canonical(value: unknown): string {
  return (
    JSON.stringify(value, (_key, part: unknown) =>
      part && typeof part === "object" && !Array.isArray(part)
        ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
        : part,
    ) ?? ""
  );
}

export type SyncStep = { kind: "none" } | { kind: "pull" | "push" | "both"; value: unknown };

/**
 * `base` tells which side changed since they agreed. When both did, or this browser just
 * joined, the account wins, or `merge` decides.
 */
export function syncStep(
  local: unknown,
  remote: unknown,
  base: string | undefined,
  merge?: SyncedSetting["merge"],
): SyncStep {
  const here = canonical(local);
  const there = canonical(remote);
  if (here === there) return { kind: "none" };
  if (local === undefined) return { kind: "pull", value: remote };
  if (remote === undefined || base === there) return { kind: "push", value: local };
  if (base !== here && merge) {
    return { kind: "both", value: merge(remote, local) };
  }
  return { kind: "pull", value: remote };
}

/** The drawings the account should have for these quick actions, from either side. */
export function iconsInUse(quickActions: unknown, ...sources: unknown[]) {
  const drawings = Object.assign({}, ...sources.map(parseSavedIcons)) as ReturnType<
    typeof parseSavedIcons
  >;
  return Object.fromEntries(
    parseQuickActions(quickActions).custom.flatMap(({ iconId }) => {
      const ref = parseIconRef(iconId);
      const drawing = ref.kind === "lucide" ? drawings[ref.name] : undefined;
      return ref.kind === "lucide" && drawing ? [[ref.name, drawing] as const] : [];
    }),
  );
}
