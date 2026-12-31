import { parseSavedIcons } from "@browser-deck/deck/features/icons/model/saved-icons";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  canonical,
  fitsInSync,
  iconsInUse,
  SETTINGS_SYNC_BASE_KEY,
  SETTINGS_SYNC_ENABLED_KEY,
  SETTINGS_SYNC_STATUS_KEY,
  SYNCED_ICONS_KEY,
  SYNCED_KEYS,
  SYNCED_SETTINGS,
  syncStep,
  type SyncStatus,
} from "../model/settings-sync";

type Values = Record<string, unknown>;
type Area = { get(keys: string[]): Promise<Values>; set(items: Values): Promise<void> };
export type SyncAreas = { local: Area; sync: Area };

/** Brings this browser and the account together. Safe to repeat: it stops once they agree. */
export async function reconcileSettings({ local, sync }: SyncAreas): Promise<void> {
  const [here, there] = await Promise.all([
    local.get([
      ...SYNCED_KEYS,
      "savedIcons",
      SETTINGS_SYNC_ENABLED_KEY,
      SETTINGS_SYNC_BASE_KEY,
      SETTINGS_SYNC_STATUS_KEY,
    ]),
    sync.get([...SYNCED_KEYS, SYNCED_ICONS_KEY]),
  ]);
  if (here[SETTINGS_SYNC_ENABLED_KEY] !== true) return;

  const base = { ...(here[SETTINGS_SYNC_BASE_KEY] as Record<string, string> | undefined) };
  const toLocal: Values = {};
  const toSync: Values = {};
  const tooBig: string[] = [];
  for (const key of SYNCED_KEYS) {
    const step = syncStep(key, here[key], there[key], base[key]);
    if (step.kind === "none") {
      if (here[key] !== undefined) base[key] = canonical(here[key]);
      continue;
    }
    if (step.kind !== "push") toLocal[key] = step.value;
    if (step.kind === "pull") base[key] = canonical(step.value);
    else if (fitsInSync(key, step.value)) toSync[key] = step.value;
    else tooBig.push(SYNCED_SETTINGS[key]);
  }

  const actions = toLocal.quickActions ?? here.quickActions;
  const known = parseSavedIcons(here.savedIcons);
  const used = iconsInUse(actions, there[SYNCED_ICONS_KEY], known);
  if (Object.keys(used).some((name) => !known[name])) toLocal.savedIcons = { ...used, ...known };
  // A drawing that does not fit only costs the other browser that key's picture.
  if (
    canonical(used) !== canonical(there[SYNCED_ICONS_KEY] ?? {}) &&
    fitsInSync(SYNCED_ICONS_KEY, used)
  ) {
    toSync[SYNCED_ICONS_KEY] = used;
  }

  const status: SyncStatus = {};
  if (tooBig.length > 0) {
    status.error = `Too much to sync: ${tooBig.join(" and ")}. Chrome allows 8 KB for each.`;
  }
  if (Object.keys(toSync).length > 0) {
    try {
      await sync.set(toSync);
      for (const key of SYNCED_KEYS) if (key in toSync) base[key] = canonical(toSync[key]);
    } catch (error) {
      // `base` stays, so the next change or start tries again.
      status.error = `Chrome could not sync: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  if (canonical(status) !== canonical(here[SETTINGS_SYNC_STATUS_KEY] ?? {})) {
    toLocal[SETTINGS_SYNC_STATUS_KEY] = status;
  }
  await local.set({ ...toLocal, [SETTINGS_SYNC_BASE_KEY]: base });
}

/** A slider saves many times a second; Chrome takes 120 writes a minute. */
const QUIET_MS = 1_500;

export function registerSettingsSync(): void {
  const areas = {
    local: browser.storage.local,
    sync: browser.storage.sync,
  } as unknown as SyncAreas;
  let chain = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    chain = chain
      .then(() => reconcileSettings(areas))
      .catch((error: unknown) =>
        console.warn("[chrome-deck] could not sync settings", formatError(error)),
      );
  };
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" || (area === "local" && SETTINGS_SYNC_ENABLED_KEY in changes)) {
      run();
    } else if (area === "local" && SYNCED_KEYS.some((key) => key in changes)) {
      clearTimeout(timer);
      timer = setTimeout(run, QUIET_MS);
    }
  });
  // What changed while this browser, or its worker, was not running.
  run();
}
