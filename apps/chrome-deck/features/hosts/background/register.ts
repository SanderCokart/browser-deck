import { formatError } from "@browser-deck/deck/shared/log";
import { HOST_HELPER_REOPEN_KEY } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import { SNAPSHOT_CHANGED_TYPE } from "@browser-deck/deck/shared/messaging/protocol";
import { HOST_HELPER_FILE, hostHelperSetup } from "../model/helper-setup";
import { createHostHelper } from "./host-helper";
import { createHostOverrideService } from "./host-override-service";
import { openHostOverridesPopup } from "./popup";

export const hostOverrides = createHostOverrideService({
  helper: createHostHelper({ onLost: applyHostOverrides }),
  helperSetup: (reason) =>
    hostHelperSetup(
      {
        id: browser.runtime.id,
        // WXT's typed paths do not know files that a build hook adds.
        url: new URL(HOST_HELPER_FILE, browser.runtime.getURL("/")).href,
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

/** Applies the saved routes at worker start, and with Chrome so the helper starts along. */
export function registerHostOverrides(): void {
  browser.runtime.onStartup.addListener(() => undefined);
  void reopenEditor();
  applyHostOverrides();
}
