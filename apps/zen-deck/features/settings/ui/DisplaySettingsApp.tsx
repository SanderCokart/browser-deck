import { zenTutorial } from "@/features/tutorial/app";
import { DisplaySettingsApp as SharedDisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import { DataSettings } from "@/features/settings/ui/DataSettings";
import { BridgeSettings } from "@/features/bridge/ui/BridgeSettings";

/** Zen's settings page: the shared modules plus the MCP bridge when that flag is on. */
export function DisplaySettingsApp() {
  return (
    <SharedDisplaySettingsApp
      tutorialApp={zenTutorial}
      wipeHint="Clears storage, the profile backup, and the synced settings in your Mozilla account while sync is on. Uninstalling the add-on does not, so onboarding would not run again."
      data={<DataSettings />}
      extra={(settings) => (settings.mcp ? <BridgeSettings /> : null)}
    />
  );
}
