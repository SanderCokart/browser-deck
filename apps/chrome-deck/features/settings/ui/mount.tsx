import { render } from "preact";
import { DisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import { CHROME_SETTINGS_CAPABILITIES } from "@browser-deck/deck/features/settings/model/complexity";
import { ChromeBridgeSettings } from "@/features/bridge/ui/ChromeBridgeSettings";
import { DataSettings } from "./DataSettings";
import { chromeTutorial } from "@/features/tutorial/app";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

export function ChromeSettings() {
  return (
    <DisplaySettingsApp
      productName="TabDeck"
      wipeHint="Clears this extension's storage, and the synced settings in your Google account while sync is on."
      data={<DataSettings />}
      capabilities={CHROME_SETTINGS_CAPABILITIES}
      tutorialApp={chromeTutorial()}
      extra={(settings) => (settings.mcp ? <ChromeBridgeSettings /> : null)}
    />
  );
}

/** Shared mount for the floating settings window and chrome://extensions Options. */
export function mountChromeSettings(root: HTMLElement): void {
  render(<ChromeSettings />, root);
}
