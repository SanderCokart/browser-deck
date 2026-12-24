import { helperCommand } from "@browser-deck/deck/features/hosts/model/helper-command";
import {
  HOST_HELPER_PROTOCOL_VERSION,
  HOST_HELPER_RELEASE,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostHelperSetup } from "@browser-deck/deck/shared/messaging/protocol";

/**
 * The helper as shipped in the extension. The version is in the name so an
 * update is not mistaken for the older file still in Downloads.
 */
export const HOST_HELPER_FILE = `tabdeck-host-helper-v${HOST_HELPER_PROTOCOL_VERSION}.${HOST_HELPER_RELEASE}.mjs`;

/** Why the user has something to do. `update`: the installed one works, but is not the newest. */
export type HelperSetupReason = "missing" | "outdated" | "restart" | "update";

export function hostHelperSetup(
  { id, url, windows }: { id: string; url: string; windows: boolean },
  reason: HelperSetupReason,
): HostHelperSetup {
  return {
    outdated: reason === "outdated" || reason === "update",
    ...(reason === "update" ? { stillWorks: true } : {}),
    needsRestart: reason === "restart",
    downloadUrl: url,
    fileName: HOST_HELPER_FILE,
    command: helperCommand(HOST_HELPER_FILE, id, windows),
    extensionId: id,
  };
}
