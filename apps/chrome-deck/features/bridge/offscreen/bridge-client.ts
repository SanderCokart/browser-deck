/**
 * The bridge WebSocket in the offscreen document. The MV3 worker sleeps
 * after ~30s idle and cannot hold a socket, so the offscreen document
 * (shared with the overlay whoosh speaker) owns the connection: it
 * authenticates with the settings token, forwards each command to the
 * worker over runtime messaging (which wakes it), and posts the reply
 * back. Reconnects with capped backoff until told to stop.
 */
import {
  CHROME_BRIDGE_PROTOCOL_VERSION,
  chromeHostProxyReportSchema,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import * as v from "valibot";
import {
  CHROME_BRIDGE_COMMAND_TYPE,
  CHROME_BRIDGE_DOWN_TYPE,
  CHROME_BRIDGE_READY_TYPE,
  CHROME_BRIDGE_WELCOME_TYPE,
  isChromeBridgeHostRoutesMessage,
  isChromeBridgePingMessage,
  isChromeBridgeStartMessage,
  isChromeBridgeStopMessage,
  type ChromeBridgeCommandResult,
  type HostRoutesResult,
} from "../model/chrome-bridge-messages";

const COMMAND_TIMEOUT_MS = 20_000;
const MAX_BACKOFF_MS = 30_000;
const HOST_ROUTES_TIMEOUT_MS = 5_000;

let socket: WebSocket | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let currentToken: string | undefined;
let currentPort = 0;
let stopped = true;
let failures = 0;
/** Whether the server accepted the token on the current socket. */
let welcomed = false;
/** Why the server last refused this extension, until it accepts it. */
let rejection: string | undefined;
const pendingHostRoutes = new Map<string, (result: HostRoutesResult) => void>();

function bridgeUrl(port: number): string {
  return `ws://127.0.0.1:${port}`;
}

function scheduleReconnect(): void {
  if (stopped || reconnectTimer) {
    return;
  }
  failures += 1;
  const delay = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** Math.min(failures, 5));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    connect();
  }, delay);
}

function connect(): void {
  if (stopped || !currentToken) {
    return;
  }
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const client = new WebSocket(bridgeUrl(currentPort));
  socket = client;
  welcomed = false;

  let wasOpen = false;
  client.onopen = () => {
    failures = 0;
    wasOpen = true;
    void browser.runtime
      .sendMessage({ type: CHROME_BRIDGE_READY_TYPE })
      .catch(() => undefined);
    client.send(
      JSON.stringify({
        type: "hello",
        token: currentToken,
        protocolVersion: CHROME_BRIDGE_PROTOCOL_VERSION,
      }),
    );
  };

  client.onmessage = (event) => {
    void (async () => {
      let parsed: { type?: unknown; reason?: unknown; id?: unknown; command?: unknown };
      try {
        parsed = JSON.parse(String(event.data)) as typeof parsed;
      } catch {
        return;
      }
      if (parsed.type === "welcome") {
        welcomed = true;
        rejection = undefined;
        void browser.runtime
          .sendMessage({ type: CHROME_BRIDGE_WELCOME_TYPE })
          .catch(() => undefined);
        return;
      }
      if (parsed.type === "rejected") {
        rejection =
          parsed.reason === "protocol"
            ? "The MCP server is from another TabDeck release. Download it again from the settings and restart it."
            : "The MCP server has another token. Copy the token from the settings into its CHROME_BRIDGE_TOKEN and restart it.";
        return;
      }
      if (parsed.type === "hostProxyReport") {
        settleHostRoutes(parsed);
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
      welcomed = false;
      failPendingHostRoutes();
    }
    if (wasOpen) {
      wasOpen = false;
      void browser.runtime
        .sendMessage({ type: CHROME_BRIDGE_DOWN_TYPE })
        .catch(() => undefined);
    }
    scheduleReconnect();
  };
  client.onerror = () => {
    client.close();
  };
}

function settleHostRoutes(message: unknown): void {
  const parsed = v.safeParse(chromeHostProxyReportSchema, message);
  if (!parsed.success) {
    return;
  }
  const { proxies, error } = parsed.output;
  pendingHostRoutes.get(parsed.output.id)?.({
    ok: true,
    report: { proxies, ...(error ? { error } : {}) },
  });
}

function failPendingHostRoutes(): void {
  for (const settle of [...pendingHostRoutes.values()]) {
    settle({ ok: false });
  }
}

function sendHostRoutes(groups: HostOverrideGroup[]): Promise<HostRoutesResult> {
  const client = socket;
  if (!client || !welcomed || client.readyState !== WebSocket.OPEN) {
    return Promise.resolve({ ok: false, ...(rejection ? { error: rejection } : {}) });
  }
  const id = crypto.randomUUID();
  return new Promise((resolve) => {
    const settle = (result: HostRoutesResult) => {
      clearTimeout(timer);
      pendingHostRoutes.delete(id);
      resolve(result);
    };
    const timer = setTimeout(() => settle({ ok: false }), HOST_ROUTES_TIMEOUT_MS);
    pendingHostRoutes.set(id, settle);
    client.send(JSON.stringify({ type: "hostRoutes", id, groups }));
  });
}

/**
 * Closes the socket because the user unpaired this server. It keeps its routes
 * over an ordinary disconnect, so it is told to drop them first.
 */
function closeUnpaired(): void {
  void sendHostRoutes([]);
  failPendingHostRoutes();
  socket?.close();
  socket = undefined;
  welcomed = false;
  rejection = undefined;
}

async function forwardToWorker(command: ChromeBridgeCommand): Promise<ChromeBridgeCommandResult> {
  try {
    const response = (await Promise.race([
      browser.runtime.sendMessage({ type: CHROME_BRIDGE_COMMAND_TYPE, command }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Chrome Deck worker did not answer in time.")), COMMAND_TIMEOUT_MS),
      ),
    ])) as ChromeBridgeCommandResult | undefined;
    if (response?.ok) {
      return { ok: true, result: response.result };
    }
    return { ok: false, error: response?.ok === false ? response.error : "Chrome Deck worker did not answer." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function start(token: string, port: number): void {
  const changed = token !== currentToken || port !== currentPort;
  currentToken = token;
  currentPort = port;
  stopped = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  failures = 0;
  if (changed) {
    closeUnpaired();
  }
  connect();
}

function stop(): void {
  stopped = true;
  currentToken = undefined;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  closeUnpaired();
}

/** Registers the start/stop/ping and host-routes listeners in the offscreen document. */
export function initChromeBridgeClient(): void {
  browser.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse) => {
    if (!isChromeBridgeHostRoutesMessage(raw)) {
      return false;
    }
    void sendHostRoutes(raw.groups).then(sendResponse);
    return true;
  });
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (isChromeBridgeStartMessage(raw)) {
      start(raw.token, raw.port);
      return;
    }
    if (isChromeBridgeStopMessage(raw)) {
      stop();
      return;
    }
    if (isChromeBridgePingMessage(raw)) {
      void browser.runtime
        .sendMessage({ type: CHROME_BRIDGE_READY_TYPE })
        .catch(() => undefined);
    }
  });
}
