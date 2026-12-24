import type { Readable, Writable } from "node:stream";
import * as v from "valibot";
import {
  HOST_HELPER_PROTOCOL_VERSION,
  HOST_HELPER_RELEASE,
  hostHelperMessageSchema,
  type HostHelperMessage,
  type HostHelperReport,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { CertificateStore } from "./certificate-store";
import { HostProxy, type HostRoutes } from "./host-proxy";
import { readMessages, writeMessage } from "./native-messages";

/** How long to believe what the system said about a certificate. */
const TRUST_CHECK_MS = 10_000;

/**
 * Runs the proxy for one browser profile. Chrome starts a helper per connection
 * and closes its stdin when the extension disconnects or the browser quits, so
 * nothing is left running afterwards.
 */
export function serve(
  input: Readable,
  output: Writable,
  certificates: CertificateStore,
  onEnd: () => void,
): HostProxy {
  // Only stdout belongs to Chrome; stderr ends up in the browser's own log.
  const proxy = new HostProxy({
    certificates,
    log: (message) => console.error(`[tabdeck] ${message}`),
  });
  let routes: HostRoutes = { groups: [], tabs: [] };
  let names: string[] = [];
  let checkedAt = 0;

  /** Resolves to what went wrong with the certificates, for the user. */
  async function handle(message: HostHelperMessage): Promise<string | undefined> {
    if (message.type === "routes") {
      routes = message;
      names = message.certificateNames;
      // The editor sends the routes every two seconds, and each check starts a program.
      if (Date.now() - checkedAt > TRUST_CHECK_MS) {
        checkedAt = Date.now();
        await certificates.refresh();
      }
      return undefined;
    }
    try {
      // Waits for the user to answer Windows, while routes keep being handled.
      await (message.type === "trustCertificates"
        ? certificates.trust(names)
        : certificates.removeUnused(names));
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  readMessages(
    input,
    (raw) => {
      const parsed = v.safeParse(hostHelperMessageSchema, raw);
      if (!parsed.success) {
        return;
      }
      const message = parsed.output;
      void handle(message).then(async (problem) => {
        const { error = problem, ...state } = await proxy.setRoutes(routes);
        const report: HostHelperReport = {
          type: "report",
          id: message.id,
          protocolVersion: HOST_HELPER_PROTOCOL_VERSION,
          ...state,
          ...(error ? { error } : {}),
          release: HOST_HELPER_RELEASE,
          certificates: certificates.status(names),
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
