import { ExportImport } from "@browser-deck/deck/features/settings/ui/ExportImport";
import { SettingsSync } from "@browser-deck/deck/features/settings/ui/SettingsSync";
import { sendExtensionMessage } from "@browser-deck/deck/shared/messaging/client";
import {
  describeExport,
  EXPORT_KEYS,
  exportFile,
  importChanges,
} from "@/features/settings/model/export-file";

const readAll = () => browser.storage.local.get([...EXPORT_KEYS]);

/** Zen Deck's own part of the settings page's Data module. */
export function DataSettings() {
  return (
    <>
      <ExportImport
        hint="One file with your settings, tags, todos, timers, icons and space themes, for another account or as a backup. Zen can sync spaces and tabs itself."
        fileName="zen-deck"
        exportText={async (now) => exportFile.serialize(await readAll(), now)}
        open={(text) => describeExport(exportFile.parse(text))}
        settingsHint='"Settings only" replaces your settings here and adds the file&apos;s tags, icons and space themes. Host overrides from the file are added turned off.'
        everythingWarning="This replaces your settings, tags, and all todos and timers that are not on a tab. It cannot be undone, so export first if you want to keep what is here."
        run={async (text, mode) => {
          const { data } = exportFile.parse(text);
          const { set, routes } = importChanges(await readAll(), data, mode, Date.now());
          if (routes)
            await sendExtensionMessage({ type: "setGlobalHostOverrides", groups: routes });
          await browser.storage.local.set(set);
        }}
      />
      <SettingsSync
        label="Sync settings with your Mozilla account"
        hint="Keeps display settings, quick actions, tags and space themes the same in every Zen that uses this account and has this on. Settings already in the account replace the ones here. Todos, images and host overrides are not synced. Needs Add-ons ticked in Zen's own sync settings."
      />
    </>
  );
}
