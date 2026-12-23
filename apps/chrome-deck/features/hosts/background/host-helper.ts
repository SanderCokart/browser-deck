import * as v from "valibot";
import {
  HOST_HELPER_NAME,
  HOST_HELPER_PROTOCOL_VERSION,
  hostHelperReportSchema,
  type HostHelperReport,
  type HostHelperRoutes,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";

const REPORT_TIMEOUT_MS = 5_000;
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 60_000;
/** A helper that ran this long did not crash on start, so its next loss is retried at once. */
const STABLE_MS = 60_000;

export type HostHelperState =
  | { kind: "running"; report: HostHelperReport }
  /** Not installed, not allowed yet, or installed for another copy of the extension. */
  | { kind: "missing" }
  /** Just allowed: a worker that was already running cannot use the permission until it restarts. */
  | { kind: "restart" }
  /** Installed by a release that speaks an older protocol. */
  | { kind: "outdated" }
  | { kind: "failed"; error: string };

export interface HostHelper {
  /** Gives the enabled groups to the helper, starting it when needed, or stops it without any. */
  sync(groups: HostOverrideGroup[]): Promise<HostHelperState>;
}

type NativePort = ReturnType<typeof browser.runtime.connectNative>;

/** Opens the connection, or says what the user has to do before that is possible. */
async function connectToHelper(): Promise<NativePort | "missing" | "restart"> {
  if (!(await browser.permissions.contains({ permissions: ["nativeMessaging"] }))) {
    return "missing";
  }
  if (typeof browser.runtime.connectNative !== "function") {
    return "restart";
  }
  return browser.runtime.connectNative(HOST_HELPER_NAME);
}

/** Chrome's reasons for a helper that is not set up, as opposed to one that broke. */
function isNotInstalled(error: string): boolean {
  return /not found|is forbidden/i.test(error);
}

/**
 * The connection to the host helper. Chrome starts the program when the port
 * opens and stops it when the port closes; the open port also keeps this worker
 * alive, so the proxy lasts as long as the routes do.
 */
export function createHostHelper({
  onLost,
  connect = connectToHelper,
}: {
  /** The running helper went away, so its port no longer answers. */
  onLost: () => void;
  connect?: typeof connectToHelper;
}): HostHelper {
  let port: NativePort | undefined;
  let nextId = 0;
  let retryMs = RETRY_MIN_MS;
  const waiting = new Map<number, (state: HostHelperState) => void>();

  function settleAll(state: HostHelperState): void {
    for (const settle of [...waiting.values()]) {
      settle(state);
    }
  }

  function open(opened: NativePort): void {
    port = opened;
    const openedAt = Date.now();
    let reported = false;
    opened.onMessage.addListener((raw: unknown) => {
      const parsed = v.safeParse(hostHelperReportSchema, raw);
      if (parsed.success) {
        reported = true;
        waiting.get(parsed.output.id)?.({ kind: "running", report: parsed.output });
      } else if ((raw as { type?: unknown } | null)?.type === "report") {
        settleAll({ kind: "outdated" });
      }
    });
    opened.onDisconnect.addListener(() => {
      const error = browser.runtime.lastError?.message ?? "";
      if (port !== opened) {
        return;
      }
      port = undefined;
      settleAll(isNotInstalled(error) ? { kind: "missing" } : { kind: "failed", error });
      if (reported) {
        retryMs = Date.now() - openedAt > STABLE_MS ? RETRY_MIN_MS : retryMs;
        setTimeout(onLost, retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
      }
    });
  }

  function close(): void {
    const closing = port;
    port = undefined;
    closing?.disconnect();
  }

  return {
    async sync(groups) {
      if (groups.length === 0) {
        close();
        return { kind: "missing" };
      }
      if (!port) {
        const opened = await connect();
        if (opened === "missing" || opened === "restart") {
          return { kind: opened };
        }
        open(opened);
      }
      const id = ++nextId;
      const state = await new Promise<HostHelperState>((resolve) => {
        const settle = (next: HostHelperState) => {
          clearTimeout(timer);
          waiting.delete(id);
          resolve(next);
        };
        const timer = setTimeout(
          () => settle({ kind: "failed", error: "It did not answer." }),
          REPORT_TIMEOUT_MS,
        );
        waiting.set(id, settle);
        const message: HostHelperRoutes = { type: "routes", id, groups };
        port?.postMessage(message);
      });
      if (
        state.kind === "running" &&
        state.report.protocolVersion !== HOST_HELPER_PROTOCOL_VERSION
      ) {
        close();
        return { kind: "outdated" };
      }
      if (state.kind !== "running") {
        // The next sync starts a fresh one, which may be newly installed.
        close();
      }
      return state;
    },
  };
}
