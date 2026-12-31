import {
  SHARED_SYNCED_SETTINGS,
  type SyncedSetting,
} from "@browser-deck/deck/features/settings/model/settings-sync";
import { parseSpaceLooks, SPACE_LOOKS_STORAGE_KEY } from "@/features/zen/space-looks";

/** Space themes go along: with Zen's own space sync on, a space has the same id everywhere. */
export const ZEN_SYNCED_SETTINGS: readonly SyncedSetting[] = [
  ...SHARED_SYNCED_SETTINGS,
  {
    key: SPACE_LOOKS_STORAGE_KEY,
    label: "space themes",
    merge: (account, here) => ({ ...parseSpaceLooks(here), ...parseSpaceLooks(account) }),
  },
];
