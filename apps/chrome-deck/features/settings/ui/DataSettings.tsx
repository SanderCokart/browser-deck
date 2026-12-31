import { ExportImport } from "@browser-deck/deck/features/settings/ui/ExportImport";
import { SettingsSync } from "@browser-deck/deck/features/settings/ui/SettingsSync";
import {
  BACKUP_KEYS,
  describeBackup,
  IMPORT_BACKUP_TYPE,
  parseBackup,
  serializeBackup,
  type ImportBackupMessage,
} from "../model/backup";

/** Chrome Deck's own part of the settings page's Data module. */
export function DataSettings() {
  return (
    <>
      <ExportImport
        hint="One file with your settings, tags, todos, icons, spaces, folders and tabs, for another account or as a backup. It holds the addresses of your tabs, so keep it private."
        fileName="tabdeck"
        exportText={async (now) =>
          serializeBackup(await browser.storage.local.get([...BACKUP_KEYS]), now)
        }
        open={(text) => describeBackup(parseBackup(text))}
        settingsHint='"Settings only" replaces your settings here and adds the file&apos;s tags and icons. Host overrides from the file are added turned off.'
        everythingWarning="This replaces all spaces, folders, saved tabs, todos and timers in this browser. Pages you have open stay open. It cannot be undone, so export first if you want to keep what is here."
        run={async (text, mode) => {
          const message: ImportBackupMessage = { type: IMPORT_BACKUP_TYPE, text, mode };
          const reply = (await browser.runtime.sendMessage(message)) as
            | { error?: string }
            | undefined;
          if (!reply || reply.error) throw new Error(reply?.error ?? "TabDeck did not answer.");
        }}
      />
      <SettingsSync
        label="Sync settings with your Google account"
        hint="Keeps display settings, quick actions and tags the same in every Chrome that uses this account and has this on. Settings already in the account replace the ones here. Tabs, spaces, todos, images and host overrides are not synced. Chrome's own sync has to be on."
      />
    </>
  );
}
