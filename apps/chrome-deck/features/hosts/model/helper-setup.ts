import { HOST_HELPER_PROTOCOL_VERSION } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostHelperSetup } from "@browser-deck/deck/shared/messaging/protocol";

/**
 * The helper as shipped in the extension. The version is in the name so an
 * update is not mistaken for the older file still in Downloads.
 */
export const HOST_HELPER_FILE = `tabdeck-host-helper-v${HOST_HELPER_PROTOCOL_VERSION}.mjs`;

/** `$HOME` rather than `~`, which PowerShell does not expand for a program's arguments. */
export function hostHelperSetup(
  { id, url }: { id: string; url: string },
  reason: "missing" | "outdated" | "restart",
): HostHelperSetup {
  return {
    outdated: reason === "outdated",
    needsRestart: reason === "restart",
    downloadUrl: url,
    fileName: HOST_HELPER_FILE,
    command: `node "$HOME/Downloads/${HOST_HELPER_FILE}" install ${id}`,
  };
}
