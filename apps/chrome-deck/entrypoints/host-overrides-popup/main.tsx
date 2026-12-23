import { render } from "preact";
import { HostOverridesPopup } from "@browser-deck/deck/features/hosts/ui/HostOverridesPopup";
import { CHROME_SETTINGS_CAPABILITIES } from "@browser-deck/deck/features/settings/model/complexity";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing host overrides popup app mount.");
}

const tabId = Number(new URLSearchParams(window.location.search).get("tabId"));
render(
  <HostOverridesPopup
    {...(tabId ? { tabId } : {})}
    tabScope={CHROME_SETTINGS_CAPABILITIES.tabHostOverrides}
    onClose={() => window.close()}
  />,
  root,
);
