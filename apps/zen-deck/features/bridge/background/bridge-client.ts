import { debugLog, debugWarn } from "@browser-deck/core/debug";
import { LOG_PREFIX } from "@browser-deck/deck/shared/log";
import {
  serverIsListening,
  serverRetryDelay,
} from "@browser-deck/deck/shared/messaging/find-server";
import {
  BRIDGE_ENABLED_STORAGE_KEY,
  BRIDGE_PORT,
  BRIDGE_PROTOCOL_VERSION,
  ZEN_DECK_EXTENSION_ID,
  parseBridgeRequest,
  type BridgeCommand,
  type BridgeResponse,
} from "@browser-deck/deck/shared/messaging/bridge-protocol";

/** A test build looks on its own port, so tests never reach the Zen in daily use. */
const PORT = Number(import.meta.env.WXT_BRIDGE_PORT) || BRIDGE_PORT;
// WebSocket.OPEN; spelled out so tests can pass a plain fake socket.
const SOCKET_OPEN = 1;

export interface BridgeClientOptions {
  handle(command: BridgeCommand): Promise<unknown>;
  port?: number;
  isEnabled?: () => Promise<boolean>;
  isListening?: (port: number) => Promise<boolean>;
  createSocket?: (url: string) => WebSocket;
  onConnectedChange?(connected: boolean): void;
}

async function readSwitch(): Promise<boolean> {
  const stored = await browser.storage.local.get(BRIDGE_ENABLED_STORAGE_KEY);
  return stored[BRIDGE_ENABLED_STORAGE_KEY] === true;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Keeps one outbound connection to the MCP server and answers its commands.
 * The server cannot be reached from the page side, so this is the only path
 * from an agent into Zen. It stays idle until the user turns it on.
 */
export function startBridgeClient(options: BridgeClientOptions): {
  reconnect(): void;
  stop(): void;
  connected(): boolean;
} {
  const port = options.port ?? PORT;
  const isEnabled = options.isEnabled ?? readSwitch;
  const isListening = options.isListening ?? serverIsListening;
  const createSocket = options.createSocket ?? ((target: string) => new WebSocket(target));

  let socket: WebSocket | undefined;
  let connecting = false;
  // Bumped by reconnect() so a connect() still reading the old switch retries.
  let generation = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  /** Connections in a row that ended without a welcome. */
  let refusals = 0;
  let stopped = false;
  let connected = false;

  function setConnected(next: boolean): void {
    if (connected === next) {
      return;
    }
    connected = next;
    options.onConnectedChange?.(next);
  }

  function scheduleReconnect(): void {
    if (stopped || reconnectTimer !== undefined) {
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      void connect();
    }, serverRetryDelay(refusals));
  }

  function send(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === SOCKET_OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  async function answer(ws: WebSocket, data: unknown): Promise<void> {
    let message: unknown;
    try {
      message = JSON.parse(String(data));
    } catch {
      return;
    }

    if (typeof message === "object" && message !== null && "type" in message) {
      if (message.type === "welcome") {
        refusals = 0;
        setConnected(true);
        debugLog(`${LOG_PREFIX} MCP bridge connected`);
      } else if (message.type === "rejected") {
        setConnected(false);
        const protocol = "reason" in message && message.reason === "protocol";
        debugWarn(
          `${LOG_PREFIX} MCP bridge rejected the connection:`,
          protocol
            ? "the MCP server is from a different release; update both."
            : "another Zen is connected already.",
        );
      }
      return;
    }

    const request = parseBridgeRequest(message);
    if (!request) {
      const id = (message as { id?: unknown } | null)?.id;
      if (typeof id === "string" && id) {
        send(ws, { id, ok: false, error: "Invalid bridge command." });
      }
      return;
    }

    let response: BridgeResponse;
    try {
      const result = await options.handle(request.command);
      response = { id: request.id, ok: true, result: result ?? null };
    } catch (error) {
      response = { id: request.id, ok: false, error: errorMessage(error) };
    }
    send(ws, response);
  }

  async function connect(): Promise<void> {
    if (stopped || socket || connecting) {
      return;
    }
    connecting = true;
    const startedAt = generation;
    let retry = false;
    try {
      const enabled = await isEnabled().catch(() => false);
      const listening = enabled && (await isListening(port));
      if (startedAt !== generation) {
        retry = true;
        return;
      }
      if (!enabled) {
        // Stay idle; turning it on calls reconnect().
        return;
      }
      if (!listening) {
        refusals = 0;
        scheduleReconnect();
        return;
      }

      const ws = createSocket(`ws://127.0.0.1:${port}`);
      socket = ws;
      // Taken back by a welcome.
      refusals += 1;
      ws.onopen = () => {
        send(ws, {
          type: "hello",
          extensionId: ZEN_DECK_EXTENSION_ID,
          protocolVersion: BRIDGE_PROTOCOL_VERSION,
        });
      };
      ws.onmessage = (event: MessageEvent) => {
        void answer(ws, event.data);
      };
      ws.onclose = () => {
        // A socket replaced by reconnect() must not schedule another attempt.
        if (socket === ws) {
          socket = undefined;
          setConnected(false);
          scheduleReconnect();
        }
      };
      ws.onerror = () => {
        // The close event that follows handles reconnecting.
      };
    } catch (error) {
      debugWarn(`${LOG_PREFIX} Could not open MCP bridge socket:`, errorMessage(error));
      scheduleReconnect();
    } finally {
      connecting = false;
      if (retry) {
        void connect();
      }
    }
  }

  function reconnect(): void {
    if (reconnectTimer !== undefined) {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
    refusals = 0;
    generation++;
    const current = socket;
    socket = undefined;
    setConnected(false);
    current?.close();
    void connect();
  }

  function stop(): void {
    stopped = true;
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
    const current = socket;
    socket = undefined;
    setConnected(false);
    current?.close();
  }

  void connect();
  return { reconnect, stop, connected: () => connected };
}
