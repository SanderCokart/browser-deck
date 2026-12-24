import { debugWarn } from "@browser-deck/core/debug";
import { OVERLAY_HOST_ID } from "./overlay-host";

type LeftoverDeps = {
  tabs?: () => Promise<{ id?: number; discarded?: boolean }[]>;
  execute?: (details: {
    target: { tabId: number };
    func: (hostId: string) => void;
    args: [string];
  }) => Promise<unknown>;
};

/**
 * Takes away searches that were open when the extension reloaded or updated.
 * Their frame still shows but no longer works and keeps the page's focus, and
 * the next Alt+F would only close it, as if the shortcut were lost.
 */
export async function removeLeftoverOverlays({
  tabs = () => browser.tabs.query({}),
  execute = (details) => browser.scripting.executeScript(details),
}: LeftoverDeps = {}): Promise<void> {
  await Promise.all(
    (await tabs()).map(async ({ id, discarded }) => {
      // A discarded tab has no page to clean.
      if (id == null || discarded) return;
      await execute({
        target: { tabId: id },
        func: (hostId) => document.getElementById(hostId)?.remove(),
        args: [OVERLAY_HOST_ID],
      }).catch(() => undefined); // Pages Chrome allows no scripts on never had one.
    }),
  );
}

/** Chrome reports a reload from its extensions page, and an update, as an install. */
export function registerLeftoverOverlayRemoval(): void {
  browser.runtime.onInstalled.addListener(() => {
    void removeLeftoverOverlays().catch((error: unknown) =>
      debugWarn("[chrome-deck] Could not remove leftover overlays:", error),
    );
  });
}
