import * as v from "valibot";
import {
  HOST_HELPER_NAME,
  HOST_HELPER_PROTOCOL_VERSION,
  hostHelperReportSchema,
  type HostHelperMessage,
  type HostHelperReport,
  type HostHelperRoutes,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";

const REPORT_TIMEOUT_MS = 5_000;
/** Windows waits for the user to confirm a certificate. */
const CONFIRM_TIMEOUT_MS = 5 * 60_000;
/** Chrome stops an idle worker after 30 seconds, and its timers with it. An alarm wakes it. */
const LONGEST_TIMER_MS = 25_000;
const RETRY_ALARM = "host-helper-retry";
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

/** What the helper has to know: the enabled routes, and the names that need a certificate. */
export type HelperRoutes = Omit<HostHelperRoutes, "type" | "id">;

export interface HostHelper {
  /** Gives the routes to the helper, starting it when needed, or stops it without any. */
  sync(routes: HelperRoutes | undefined): Promise<HostHelperState>;
  /** Has the running helper add or remove certificates, which Windows asks the user about. */
  certificates(type: "trustCertificates" | "removeCertificates"): Promise<HostHelperState>;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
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

/** The retry an alarm will run, when the worker lived long enough to keep it. */
let alarmRetry: (() => void) | undefined;

function scheduleRetry(run: () => void, ms: number): void {
  if (ms <= LONGEST_TIMER_MS) {
    setTimeout(run, ms);
    return;
  }
  alarmRetry = run;
  void browser.alarms.create(RETRY_ALARM, { when: Date.now() + ms });
}

/** At worker start, so the alarm can wake it. A new worker applies the routes anyway. */
export function registerHostHelperRetry(): void {
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === RETRY_ALARM) {
      const run = alarmRetry;
      alarmRetry = undefined;
      run?.();
    }
  });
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
  schedule = scheduleRetry,
}: {
  /** The running helper went away, so its port no longer answers. */
  onLost: () => void;
  connect?: typeof connectToHelper;
  schedule?: typeof scheduleRetry;
}): HostHelper {
  let port: NativePort | undefined;
  let nextId = 0;
  let retryMs = RETRY_MIN_MS;
  let retrying = false;
  const waiting = new Map<number, (state: HostHelperState) => void>();

  /** Asks for a new start later, waiting longer each time. */
  function retryLater(): void {
    if (retrying) {
      return;
    }
    retrying = true;
    schedule(() => {
      retrying = false;
      onLost();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  }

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
        retryLater();
      }
    });
  }

  function close(): void {
    const closing = port;
    port = undefined;
    closing?.disconnect();
  }

  function send(
    message: DistributiveOmit<HostHelperMessage, "id">,
    timeoutMs: number,
  ): Promise<HostHelperState> {
    const id = ++nextId;
    return new Promise((resolve) => {
      const settle = (next: HostHelperState) => {
        clearTimeout(timer);
        waiting.delete(id);
        resolve(next);
      };
      const timer = setTimeout(
        () => settle({ kind: "failed", error: "It did not answer." }),
        timeoutMs,
      );
      waiting.set(id, settle);
      port?.postMessage({ ...message, id });
    });
  }

  return {
    async certificates(type) {
      return port ? send({ type }, CONFIRM_TIMEOUT_MS) : { kind: "missing" };
    },
    async sync(routes) {
      if (!routes) {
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
      const state = await send({ type: "routes", ...routes }, REPORT_TIMEOUT_MS);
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
      if (state.kind === "failed") {
        // Such as a slow first start right after logging in.
        retryLater();
      }
      return state;
    },
  };
}
