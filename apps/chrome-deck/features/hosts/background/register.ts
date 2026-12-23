import { formatError } from "@browser-deck/deck/shared/log";
import { SNAPSHOT_CHANGED_TYPE } from "@browser-deck/deck/shared/messaging/protocol";
import {
  isChromeBridgePaired,
  sendHostRoutes,
  syncBridgeState,
} from "@/features/bridge/background/chrome-bridge";
import { CHROME_BRIDGE_WELCOME_TYPE } from "@/features/bridge/model/chrome-bridge-messages";
import { createHostOverrideService } from "./host-override-service";

export const hostOverrides = createHostOverrideService({
  sendRoutes: sendHostRoutes,
  isPaired: isChromeBridgePaired,
  reconnect: () => void syncBridgeState(),
  onChanged: () =>
    void browser.runtime.sendMessage({ type: SNAPSHOT_CHANGED_TYPE }).catch(() => undefined),
});

/** Applies the saved routes at worker start and whenever the local server connects. */
export function registerHostOverrides(service = hostOverrides): void {
  const apply = () =>
    void service.apply().catch((error: unknown) => {
      console.error("[chrome-deck] Could not apply host overrides:", formatError(error));
    });
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if ((raw as { type?: unknown } | null)?.type === CHROME_BRIDGE_WELCOME_TYPE) {
      apply();
    }
  });
  apply();
}
