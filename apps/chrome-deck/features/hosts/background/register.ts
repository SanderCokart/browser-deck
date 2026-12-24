import { readDisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { formatError } from "@browser-deck/deck/shared/log";
import { HOST_HELPER_REOPEN_KEY } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import {
  hostOverrideListSchema,
  SNAPSHOT_CHANGED_TYPE,
} from "@browser-deck/deck/shared/messaging/protocol";
import { tabValueHub } from "@/features/deck/background/tab-values";
import {
  deckRead,
  onDeckChanged,
  setDeckTabHooks,
} from "@/features/deck-state/background/register";
import { HOST_HELPER_FILE, hostHelperSetup } from "../model/helper-setup";
import { createHostHelper, registerHostHelperRetry } from "./host-helper";
import { createHostOverrideService } from "./host-override-service";
import { openHostOverridesPopup } from "./popup";

export const hostOverrides = createHostOverrideService({
  helper: createHostHelper({ onLost: applyHostOverrides }),
  isEnabled: async () => (await readDisplaySettings()).hosts,
  tabValues: tabValueHub.of("hostOverrides", hostOverrideListSchema),
  helperSetup: (reason) =>
    hostHelperSetup(
      {
        id: browser.runtime.id,
        // WXT's typed paths do not know files that a build hook adds.
        url: new URL(HOST_HELPER_FILE, browser.runtime.getURL("/")).href,
        windows: navigator.userAgent.includes("Windows"),
      },
      reason,
    ),
  onChanged: () =>
    void browser.runtime.sendMessage({ type: SNAPSHOT_CHANGED_TYPE }).catch(() => undefined),
});

function applyHostOverrides(): void {
  void hostOverrides.apply().catch((error: unknown) => {
    console.error("[chrome-deck] Could not apply host overrides:", formatError(error));
  });
}

/** Back to the editor after it restarted the extension to connect the helper. */
async function reopenEditor(): Promise<void> {
  const stored = await browser.storage.local.get(HOST_HELPER_REOPEN_KEY);
  if (stored[HOST_HELPER_REOPEN_KEY]) {
    await browser.storage.local.remove(HOST_HELPER_REOPEN_KEY);
    await openHostOverridesPopup();
  }
}

/**
 * Chrome restores its tabs before Deck knows which of its own they are, so their
 * pages loaded without their routes. Loads those again, now that they have them.
 */
async function reloadRestoredTabs(): Promise<void> {
  await deckRead();
  await hostOverrides.apply();
  const pages = await hostOverrides.routedPages(async (tabId) => {
    const tab = await browser.tabs.get(tabId).catch(() => undefined);
    // A discarded tab loads its page later anyway.
    return tab && !tab.discarded ? tab.pendingUrl || tab.url || "" : "";
  });
  await Promise.all(pages.map((tabId) => browser.tabs.reload(tabId).catch(() => undefined)));
}

let tabCheckPending = false;

/** Deck reports every title change, so several in a row are one check. */
function checkRoutedTabs(): void {
  if (tabCheckPending) {
    return;
  }
  tabCheckPending = true;
  setTimeout(() => {
    tabCheckPending = false;
    void hostOverrides.applyTabChanges().catch((error: unknown) => {
      console.error("[chrome-deck] Could not apply a tab's host overrides:", formatError(error));
    });
  }, 50);
}

/** Applies the saved routes at worker start, and with Chrome so the helper starts along. */
export function registerHostOverrides(): void {
  registerHostHelperRetry();
  browser.storage.onChanged.addListener((changes, area) => {
    const change = area === "local" ? changes.displaySettings : undefined;
    const isOn = (value: unknown) => (value as { hosts?: unknown } | undefined)?.hosts === true;
    if (change && isOn(change.oldValue) !== isOn(change.newValue)) {
      applyHostOverrides();
    }
  });
  browser.runtime.onStartup.addListener(() => {
    void reloadRestoredTabs().catch((error: unknown) => {
      console.error("[chrome-deck] Could not reload routed tabs:", formatError(error));
    });
  });
  setDeckTabHooks({
    beforeLoad: (deckTabId) => hostOverrides.beforeTabLoads(deckTabId),
    beforeForget: (deckTabId) => hostOverrides.keepForReopen(deckTabId),
    duplicated: (from, to) => hostOverrides.copyTabOverrides(from, to),
  });
  onDeckChanged(checkRoutedTabs);
  void reopenEditor();
  applyHostOverrides();
}
