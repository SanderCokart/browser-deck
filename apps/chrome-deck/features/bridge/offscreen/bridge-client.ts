/**
 * The bridge WebSocket in the offscreen document. The MV3 worker sleeps
 * after ~30s idle and cannot hold a socket, so the offscreen document
 * (shared with the overlay whoosh speaker) owns the connection: it
 * forwards each command to the
 * worker over runtime messaging (which wakes it), and posts the reply
 * back. Reconnects until told to stop: an MCP client waits for this
 * connection, so while no server runs it looks for one every second.
 */
import {
  CHROME_BRIDGE_PROTOCOL_VERSION,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import {
  CHROME_BRIDGE_COMMAND_TYPE,
  CHROME_BRIDGE_DOWN_TYPE,
  CHROME_BRIDGE_READY_TYPE,
  isChromeBridgePingMessage,
  isChromeBridgeStartMessage,
  isChromeBridgeStopMessage,
  type ChromeBridgeCommandResult,
} from "../model/chrome-bridge-messages";
// `?worker`, not `new Worker(new URL(…))`: the build leaves that one unbundled.
import RetryTimerWorker from "./retry-timer.worker?worker";

const COMMAND_TIMEOUT_MS = 20_000;
/** Between looks for a server while nothing listens on the port. */
const IDLE_RETRY_MS = 1_000;
/** Backoff cap for a server that is there but refuses us (version, a second profile, another program). */
const MAX_BACKOFF_MS = 30_000;
const PROBE_TIMEOUT_MS = 3_000;

let socket: WebSocket | undefined;
/** Keeps time while this page is hidden, which it always is. */
let retryTimer: Worker | undefined;
let retryPending = false;
let currentPort = 0;
let stopped = true;
/** Refused connections in a row, from something that does listen. */
let failures = 0;
/** Bumped by every start and stop, so a look for a server from before it is ignored. */
let generation = 0;
let looking = false;

function bridgeUrl(port: number): string {
  return `ws://127.0.0.1:${port}`;
}

function startRetryTimer(delay: number): void {
  if (!retryTimer) {
    retryTimer = new RetryTimerWorker();
    retryTimer.onmessage = () => {
      // A tick already on its way when the timer was cleared.
      if (!retryPending) {
        return;
      }
      retryPending = false;
      void connect();
    };
  }
  retryPending = true;
  retryTimer.postMessage(delay);
}

function clearRetryTimer(): void {
  if (retryPending) {
    retryPending = false;
    retryTimer?.postMessage(null);
  }
}

function scheduleReconnect(): void {
  if (stopped || retryPending) {
    return;
  }
  const delay = Math.min(MAX_BACKOFF_MS, IDLE_RETRY_MS * 2 ** Math.min(failures, 5));
  startRetryTimer(delay);
}

/**
 * Whether anything listens on the port. Chrome delays new WebSockets by
 * seconds after repeated failed ones, so a plain request does the looking. Any
 * answer counts; the MCP server's is 426 Upgrade Required.
 */
async function serverIsListening(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/`, {
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

function hasLiveSocket(): boolean {
  return socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING;
}

async function connect(): Promise<void> {
  if (stopped || looking || hasLiveSocket()) {
    return;
  }
  const started = generation;
  looking = true;
  const listening = await serverIsListening(currentPort);
  if (started !== generation) {
    return;
  }
  looking = false;
  if (!listening) {
    failures = 0;
    scheduleReconnect();
    return;
  }
  openSocket();
}

function openSocket(): void {
  const client = new WebSocket(bridgeUrl(currentPort));
  socket = client;

  let wasOpen = false;
  let welcomed = false;
  client.onopen = () => {
    wasOpen = true;
    void browser.runtime.sendMessage({ type: CHROME_BRIDGE_READY_TYPE }).catch(() => undefined);
    client.send(
      JSON.stringify({
        type: "hello",
        protocolVersion: CHROME_BRIDGE_PROTOCOL_VERSION,
      }),
    );
  };

  client.onmessage = (event) => {
    void (async () => {
      let parsed: { type?: unknown; id?: unknown; command?: unknown };
      try {
        parsed = JSON.parse(String(event.data)) as typeof parsed;
      } catch {
        return;
      }
      if (parsed.type === "welcome") {
        welcomed = true;
        failures = 0;
        return;
      }
      if (typeof parsed.id !== "string" || !parsed.command) {
        return;
      }
      const result = await forwardToWorker(parsed.command as ChromeBridgeCommand);
      if (socket === client && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ id: parsed.id, ...result }));
      }
    })();
  };

  client.onclose = () => {
    if (socket === client) {
      socket = undefined;
    }
    if (wasOpen) {
      wasOpen = false;
      void browser.runtime.sendMessage({ type: CHROME_BRIDGE_DOWN_TYPE }).catch(() => undefined);
    }
    if (!welcomed) {
      failures += 1;
    }
    scheduleReconnect();
  };
  client.onerror = () => {
    client.close();
  };
}

async function forwardToWorker(command: ChromeBridgeCommand): Promise<ChromeBridgeCommandResult> {
  try {
    const response = (await Promise.race([
      browser.runtime.sendMessage({ type: CHROME_BRIDGE_COMMAND_TYPE, command }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Chrome Deck worker did not answer in time.")),
          COMMAND_TIMEOUT_MS,
        ),
      ),
    ])) as ChromeBridgeCommandResult | undefined;
    if (response?.ok) {
      return { ok: true, result: response.result };
    }
    return {
      ok: false,
      error: response?.ok === false ? response.error : "Chrome Deck worker did not answer.",
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function start(port: number): void {
  const changed = port !== currentPort;
  currentPort = port;
  stopped = false;
  generation += 1;
  looking = false;
  clearRetryTimer();
  failures = 0;
  if (changed && socket) {
    socket.close();
    socket = undefined;
  }
  void connect();
}

function stop(): void {
  stopped = true;
  generation += 1;
  looking = false;
  clearRetryTimer();
  socket?.close();
  socket = undefined;
}

/** Registers the start/stop/ping listener in the offscreen document. */
export function initChromeBridgeClient(): void {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (isChromeBridgeStartMessage(raw)) {
      start(raw.port);
      return;
    }
    if (isChromeBridgeStopMessage(raw)) {
      stop();
      return;
    }
    if (isChromeBridgePingMessage(raw)) {
      void browser.runtime.sendMessage({ type: CHROME_BRIDGE_READY_TYPE }).catch(() => undefined);
    }
  });
}
