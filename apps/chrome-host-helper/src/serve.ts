import type { Readable, Writable } from "node:stream";
import * as v from "valibot";
import {
  HOST_HELPER_PROTOCOL_VERSION,
  hostHelperRoutesSchema,
  type HostHelperReport,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import { HostProxy } from "./host-proxy";
import { readMessages, writeMessage } from "./native-messages";

/**
 * Runs the proxy for one browser profile. Chrome starts a helper per connection
 * and closes its stdin when the extension disconnects or the browser quits, so
 * nothing is left running afterwards.
 */
export function serve(input: Readable, output: Writable, onEnd: () => void): HostProxy {
  // Only stdout belongs to Chrome; stderr ends up in the browser's own log.
  const proxy = new HostProxy({ log: (message) => console.error(`[tabdeck] ${message}`) });
  readMessages(
    input,
    (raw) => {
      const parsed = v.safeParse(hostHelperRoutesSchema, raw);
      if (!parsed.success) {
        return;
      }
      const { id, groups } = parsed.output;
      void proxy.setGroups(groups).then((state) => {
        const report: HostHelperReport = {
          type: "report",
          id,
          protocolVersion: HOST_HELPER_PROTOCOL_VERSION,
          ...state,
        };
        writeMessage(output, report);
      });
    },
    () => {
      proxy.close();
      onEnd();
    },
  );
  return proxy;
}
