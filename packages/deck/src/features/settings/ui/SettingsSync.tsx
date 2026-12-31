import { useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";
import { FieldText } from "@browser-deck/ui/primitives/Module";
import { Switch } from "@browser-deck/ui/primitives/Switch";
import {
  SETTINGS_SYNC_BASE_KEY,
  SETTINGS_SYNC_ENABLED_KEY,
  SETTINGS_SYNC_STATUS_KEY,
  type SyncStatus,
} from "../model/settings-sync";

const parseStatus = (raw: unknown): SyncStatus => (raw as SyncStatus | undefined) ?? {};

/** The switch for settings sync, for the settings page's Data module. */
export function SettingsSync({ label, hint }: { label: string; hint: string }) {
  const enabled = useStoredValue(SETTINGS_SYNC_ENABLED_KEY, (raw) => raw === true);
  const status = useStoredValue(SETTINGS_SYNC_STATUS_KEY, parseStatus);
  return (
    <>
      <Switch
        checked={enabled.value}
        disabled={!enabled.loaded}
        data-testid="zen-settingsSync"
        showState
        onChange={(next) => {
          enabled.set(next);
          // Joining again later is a fresh start: the account wins then too.
          if (!next) {
            void browser.storage.local.remove([SETTINGS_SYNC_BASE_KEY, SETTINGS_SYNC_STATUS_KEY]);
          }
        }}
      >
        <FieldText label={label} hint={hint} />
      </Switch>
      {enabled.value && status.value.error && (
        <span
          class="text-zen-danger text-[length:var(--zen-text-sm)]"
          role="status"
          data-testid="zen-settingsSync-error"
        >
          {status.value.error}
        </span>
      )}
    </>
  );
}
