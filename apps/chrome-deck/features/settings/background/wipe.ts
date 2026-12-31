import { SETTINGS_SYNC_ENABLED_KEY } from "@browser-deck/deck/features/settings/model/settings-sync";

/**
 * Empties storage.local, then reloads. Chrome has no profile backup file.
 * `clear()` drops every key, including tab values and Zen pins. While settings sync,
 * their copy in the user's Google account goes too.
 */
export async function wipeExtensionData({
  isSynced = async () =>
    (await browser.storage.local.get(SETTINGS_SYNC_ENABLED_KEY))[SETTINGS_SYNC_ENABLED_KEY] ===
    true,
  clearStorage = () => browser.storage.local.clear(),
  clearSynced = () => browser.storage.sync.clear(),
  reload = () => browser.runtime.reload(),
}: {
  isSynced?: () => Promise<boolean>;
  clearStorage?: () => Promise<void>;
  clearSynced?: () => Promise<void>;
  reload?: () => void;
} = {}): Promise<void> {
  const synced = await isSynced();
  // First, so that sync is off by the time the account's copy goes.
  await clearStorage();
  if (synced) {
    await clearSynced().catch((error: unknown) =>
      console.warn("[chrome-deck] could not clear the synced settings", error),
    );
  }
  reload();
}
