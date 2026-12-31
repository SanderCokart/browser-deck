import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { WebSocket, WebSocketServer } from "ws";
import {
  CHROME_BRIDGE_PORT,
  CHROME_BRIDGE_PROTOCOL_VERSION,
  CHROME_DECK_ORIGIN,
  isChromeBridgeHello,
  type ChromeBridgeCommand,
  type ChromeBridgeResponse,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { isJoinMessage, SharedLink, type SharedAnswer, type SharedRequest } from "./shared-link";

const AUTH_TIMEOUT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 15_000;
const PROBE_TIMEOUT_MS = 1_500;
/** How long the first calls wait for Chrome Deck, which looks for a server every second. */
const CONNECT_WAIT_MS = 8_000;
/** Retry delays while the port cannot be bound, by cause. */
const DEFAULT_RETRY_MS = { held: 5_000, transient: 1_000, other: 5_000 };

const ENABLE_HINT =
  'Check that Chrome is open, that the installed Chrome Deck build includes the MCP bridge, and that "AI agents (MCP)" is turned on in its settings.';

export interface BridgeHolder {
  pid: number;
  version: string;
  startedAt: string;
  chromeConnected: boolean;
}

export type PortProbe =
  | { kind: "chrome-server"; holder: BridgeHolder }
  | { kind: "free" }
  | { kind: "other-program" };

type ListenState =
  | { kind: "starting" }
  | { kind: "listening" }
  /** Another server owns the port and passes this one's calls on. */
  | { kind: "shared"; holder: BridgeHolder; link: SharedLink }
  /** Another server owns the port but does not share: it is from another release. */
  | { kind: "held"; holder: BridgeHolder }
  | { kind: "transient" }
  | { kind: "other-program" }
  | { kind: "failed"; message: string }
  | { kind: "closed" };

export interface ChromeBridgeOptions {
  port?: number;
  version?: string;
  requestTimeoutMs?: number;
  connectWaitMs?: number;
  retryMs?: Partial<typeof DEFAULT_RETRY_MS>;
  log?: (message: string) => void;
}

interface PendingRequest {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Asks whatever holds `port` who it is. Another chrome-deck server answers
 * the probe; a refused connection means nothing is listening (the bind failure
 * was transient, such as a closing socket in TIME_WAIT); anything else is some
 * other program.
 */
export function probePort(port: number, timeoutMs = PROBE_TIMEOUT_MS): Promise<PortProbe> {
  return new Promise((resolve) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`);
    let settled = false;
    const finish = (result: PortProbe) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.removeAllListeners();
      // terminate() on a connecting socket emits an error nobody else listens for.
      socket.on("error", () => {});
      socket.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ kind: "other-program" }), timeoutMs);

    socket.on("open", () => socket.send(JSON.stringify({ type: "probe" })));
    socket.on("message", (data) => {
      try {
        const reply = JSON.parse(data.toString()) as { type?: unknown } & Partial<BridgeHolder>;
        if (reply.type === "probe-reply" && typeof reply.pid === "number") {
          finish({
            kind: "chrome-server",
            holder: {
              pid: reply.pid,
              version: String(reply.version ?? "unknown"),
              startedAt: String(reply.startedAt ?? "unknown"),
              chromeConnected: reply.chromeConnected === true,
            },
          });
          return;
        }
      } catch {
        // Not ours.
      }
      finish({ kind: "other-program" });
    });
    socket.on("unexpected-response", () => finish({ kind: "other-program" }));
    socket.on("error", (error: NodeJS.ErrnoException) =>
      finish(error.code === "ECONNREFUSED" ? { kind: "free" } : { kind: "other-program" }),
    );
  });
}

/**
 * Loopback WebSocket server that the Chrome Deck extension dials into.
 *
 * Only one process can own the port. A server that finds another chrome-deck
 * server there (started by another Claude or Cursor window) joins it and passes
 * its calls through it. When the owner exits, the joined servers race for the port:
 * one becomes the owner, the others join that one.
 * Only one Chrome Deck is connected at a time. A second one, from another Chrome
 * profile, is told to wait: both have the same id, and if the newest won they
 * would keep taking the connection from each other.
 */
export class ChromeBridge {
  readonly #requestedPort: number;
  readonly #version: string;
  readonly #requestTimeoutMs: number;
  readonly #connectWaitMs: number;
  readonly #retryMs: typeof DEFAULT_RETRY_MS;
  readonly #log: (message: string) => void;
  readonly #pending = new Map<string, PendingRequest>();
  readonly #startedAt = new Date();
  /** Calls held until Chrome Deck connects or cannot. */
  readonly #connectWaiters = new Set<() => void>();
  /** A wait ran out, so later calls fail at once until Chrome Deck connects. */
  #waitedInVain = false;
  /** Servers of other MCP clients that joined this one. */
  readonly #joined = new Set<WebSocket>();
  /** The attempt to own or join in progress; calls wait for it. */
  #settling: Promise<void> = Promise.resolve();
  #server?: WebSocketServer;
  #client?: WebSocket;
  #state: ListenState = { kind: "starting" };
  #retryTimer?: ReturnType<typeof setTimeout>;
  #lastConnectedAt?: Date;
  #lastDisconnectedAt?: Date;
  /** Chrome Deck was refused for good: its protocol differs from this server's. */
  #lastRejection?: string;
  /** Another extension that tried, such as a Deck built without the manifest key. */
  #otherExtension?: string;

  constructor(options: ChromeBridgeOptions) {
    this.#requestedPort = options.port ?? CHROME_BRIDGE_PORT;
    this.#version = options.version ?? "dev";
    this.#requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
    this.#connectWaitMs = options.connectWaitMs ?? CONNECT_WAIT_MS;
    this.#retryMs = { ...DEFAULT_RETRY_MS, ...options.retryMs };
    this.#log = options.log ?? (() => {});
  }

  /** The bound port once listening (port 0 picks a free one), else the requested port. */
  get port(): number {
    const address = this.#server?.address();
    return typeof address === "object" && address
      ? (address as AddressInfo).port
      : this.#requestedPort;
  }

  get connected(): boolean {
    return this.#client !== undefined;
  }

  get listening(): boolean {
    return this.#state.kind === "listening";
  }

  /** Why requests cannot reach Chrome Deck right now, as advice the user can act on; undefined when they can. */
  get unavailableReason(): string | undefined {
    const port = this.#requestedPort;
    switch (this.#state.kind) {
      case "starting":
        return "The MCP server is still starting. Try again in a moment.";
      case "closed":
        return "The MCP server is shutting down.";
      case "failed":
        return `Could not listen on port ${port}: ${this.#state.message}`;
      case "transient":
        return `Port ${port} was briefly unavailable, but nothing is listening on it (for example a closed connection still in TIME_WAIT). Retrying every second; try again in a moment.`;
      case "other-program":
        return `Port ${port} is in use by a program that is not a chrome-deck MCP server. The Chrome Deck extension always connects to port ${port}, so that program has to stop first. Retrying every few seconds.`;
      case "held": {
        const { holder } = this.#state;
        return `Port ${port} is held by another chrome-deck MCP server (process ${holder.pid}, version ${holder.version}, started ${holder.startedAt}, Chrome Deck ${holder.chromeConnected ? "connected to it" : "not connected"}). It is from another release, so the two cannot share Chrome Deck. Restart the MCP client that started it, such as Claude or Cursor, or end process ${holder.pid}. This server takes over automatically once the port is free.`;
      }
      case "shared":
        return undefined;
      case "listening":
        break;
    }

    if (this.#client) {
      return undefined;
    }
    if (this.#lastRejection) {
      return this.#lastRejection;
    }
    if (this.#otherExtension && !this.#lastConnectedAt) {
      return `Only an extension with another id tried to connect (${this.#otherExtension}). This server accepts only Chrome Deck itself (${CHROME_DECK_ORIGIN}). Install Chrome Deck from the Chrome Web Store or from the same GitHub release as this server.`;
    }
    if (this.#lastDisconnectedAt) {
      return `Chrome Deck disconnected at ${this.#lastDisconnectedAt.toISOString()}. If Chrome Deck is still open it reconnects within a few seconds. ${ENABLE_HINT}`;
    }
    return `Chrome Deck has not connected since this server started at ${this.#startedAt.toISOString()}. ${ENABLE_HINT} The extension looks for this server every second.`;
  }

  /** Everything `chrome_status` reports, once Chrome Deck had time to connect. */
  async status(): Promise<Record<string, unknown>> {
    await this.#settling;
    if (this.#state.kind === "shared") {
      const { holder, link } = this.#state;
      const owner = (await link.ask({ status: true })) as Record<string, unknown>;
      return {
        ...owner,
        bridge: "shared",
        pid: process.pid,
        version: this.#version,
        startedAt: this.#startedAt.toISOString(),
        sharedThrough: { pid: holder.pid, version: holder.version },
      };
    }
    await this.waitForChrome();
    return this.#ownStatus();
  }

  #ownStatus() {
    const problem = this.unavailableReason;
    return {
      connected: this.connected,
      bridge: this.#state.kind,
      port: this.port,
      pid: process.pid,
      version: this.#version,
      startedAt: this.#startedAt.toISOString(),
      ...(this.#lastConnectedAt
        ? { lastChromeConnectionAt: this.#lastConnectedAt.toISOString() }
        : {}),
      ...(this.#state.kind === "held" ? { portHolder: this.#state.holder } : {}),
      ...(problem ? { problem } : {}),
    };
  }

  /** Tries to take the port once; keeps retrying in the background when it is not free. */
  async start(): Promise<void> {
    await this.#settle();
  }

  /**
   * Resolves once Chrome Deck is connected, or once waiting cannot help. An
   * MCP client calls its first tool right after starting this server, before
   * Chrome Deck has found it.
   */
  async waitForChrome(): Promise<void> {
    if (
      this.#client ||
      this.#state.kind !== "listening" ||
      this.#lastRejection ||
      this.#waitedInVain
    ) {
      return;
    }
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        this.#connectWaiters.delete(finish);
        resolve();
      };
      const timer = setTimeout(() => {
        this.#waitedInVain = true;
        finish();
      }, this.#connectWaitMs);
      this.#connectWaiters.add(finish);
    });
  }

  #releaseWaiters(): void {
    for (const release of [...this.#connectWaiters]) {
      release();
    }
  }

  async request(command: ChromeBridgeCommand): Promise<unknown> {
    await this.#settling;
    if (this.#state.kind === "shared") {
      return this.#state.link.ask({ command });
    }
    await this.waitForChrome();
    return this.#send(command);
  }

  #send(command: ChromeBridgeCommand): Promise<unknown> {
    const client = this.#client;
    const reason = this.unavailableReason;
    if (!client || reason) {
      return Promise.reject(new Error(reason ?? "Chrome Deck is not connected."));
    }

    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(
          new Error(
            `Chrome Deck did not answer ${command.type} within ${Math.round(this.#requestTimeoutMs / 1000)} seconds. Chrome Deck may be busy or showing a dialog; try again.`,
          ),
        );
      }, this.#requestTimeoutMs);
      this.#pending.set(id, { resolve, reject, timer });
      client.send(JSON.stringify({ id, command }));
    });
  }

  close(): void {
    if (this.#state.kind === "shared") {
      this.#state.link.close();
    }
    this.#state = { kind: "closed" };
    this.#releaseWaiters();
    clearTimeout(this.#retryTimer);
    this.#dropClient(new Error("The MCP server is shutting down."));
    for (const socket of this.#joined) {
      socket.terminate();
    }
    this.#server?.close();
    this.#server = undefined;
  }

  /** Owns the port or joins its owner; retries in the background when neither works. */
  #settle(): Promise<void> {
    clearTimeout(this.#retryTimer);
    this.#settling = this.#ownOrJoin();
    return this.#settling;
  }

  async #ownOrJoin(): Promise<void> {
    if (this.#state.kind === "closed") {
      return;
    }
    const error = await this.#listen();
    if (this.#isClosed()) {
      this.#server?.close();
      return;
    }
    if (!error) {
      this.#state = { kind: "listening" };
      this.#log(`listening for Chrome Deck on ws://127.0.0.1:${this.port}`);
      return;
    }

    const next = await this.#stateWithoutPort(error);
    if (this.#isClosed()) {
      if (next.kind === "shared") next.link.close();
      return;
    }
    this.#state = next;
    if (next.kind === "shared") {
      this.#log(`sharing Chrome Deck through MCP server ${next.holder.pid}`);
      return;
    }
    this.#log(this.unavailableReason ?? "");
    const delay =
      next.kind === "held"
        ? this.#retryMs.held
        : next.kind === "transient"
          ? this.#retryMs.transient
          : this.#retryMs.other;
    this.#retryTimer = setTimeout(() => void this.#settle(), delay);
  }

  #isClosed(): boolean {
    return this.#state.kind === "closed";
  }

  async #stateWithoutPort(error: NodeJS.ErrnoException): Promise<ListenState> {
    if (error.code !== "EADDRINUSE") {
      return { kind: "failed", message: error.message };
    }
    const probe = await probePort(this.#requestedPort);
    if (probe.kind !== "chrome-server") {
      return { kind: probe.kind === "free" ? "transient" : "other-program" };
    }
    const link = await SharedLink.join(this.#requestedPort, {
      joinTimeoutMs: PROBE_TIMEOUT_MS,
      // The owner may first wait for Chrome Deck itself.
      answerTimeoutMs: this.#connectWaitMs + this.#requestTimeoutMs + 1_000,
      onClose: () => {
        if (!this.#isClosed()) {
          this.#log("the MCP server that shared Chrome Deck is gone");
          void this.#settle();
        }
      },
    });
    return link
      ? { kind: "shared", holder: probe.holder, link }
      : { kind: "held", holder: probe.holder };
  }

  /** Runs the calls of another MCP client's server, which joined this one. */
  #share(socket: WebSocket, pid: number): void {
    this.#joined.add(socket);
    this.#log(`MCP server ${pid} shares this connection`);
    socket.removeAllListeners("message");
    socket.on("error", () => {});
    socket.on("close", () => this.#joined.delete(socket));
    socket.on("message", (raw) => {
      void (async () => {
        const request = JSON.parse(raw.toString()) as SharedRequest;
        let answer: SharedAnswer;
        try {
          const result =
            "command" in request ? await this.request(request.command) : await this.status();
          answer = { id: request.id, ok: true, result };
        } catch (error) {
          answer = {
            id: request.id,
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(answer));
        }
      })();
    });
    socket.send(JSON.stringify({ type: "joined" }));
  }

  #listen(): Promise<NodeJS.ErrnoException | undefined> {
    return new Promise((resolve) => {
      const server = new WebSocketServer({
        host: "127.0.0.1",
        port: this.#requestedPort,
        // Chrome sets the origin, so pages and other extensions are refused here.
        // Another MCP server has none; it may only ask who holds the port.
        verifyClient: ({ origin }: { origin?: string }) => {
          if (origin?.startsWith("chrome-extension://") && origin !== CHROME_DECK_ORIGIN) {
            this.#otherExtension = origin;
          }
          return !origin || origin === CHROME_DECK_ORIGIN;
        },
      });

      server.once("error", (error: NodeJS.ErrnoException) => {
        server.close();
        resolve(error);
      });
      server.once("listening", () => {
        server.removeAllListeners("error");
        server.on("error", (error) => this.#log(`bridge socket error: ${error.message}`));
        server.on("connection", (socket, request) =>
          this.#accept(socket, request.headers.origin === CHROME_DECK_ORIGIN),
        );
        this.#server = server;
        resolve(undefined);
      });
    });
  }

  #accept(socket: WebSocket, isDeck: boolean): void {
    let connected = false;
    const authTimer = setTimeout(() => socket.close(), AUTH_TIMEOUT_MS);

    socket.on("message", (raw) => {
      let message: unknown;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (!connected) {
        clearTimeout(authTimer);
        const kind = (message as { type?: unknown } | null)?.type;
        if (isJoinMessage(message)) {
          // Only a program on this computer gets here without an origin.
          if (isDeck || message.protocolVersion !== CHROME_BRIDGE_PROTOCOL_VERSION) {
            socket.close();
            return;
          }
          this.#share(socket, message.pid);
          return;
        }
        if (kind === "probe") {
          // Lets a second server explain who holds the port. Web pages cannot
          // reach this: their origin is refused before any message arrives.
          socket.send(
            JSON.stringify({
              type: "probe-reply",
              pid: process.pid,
              version: this.#version,
              startedAt: this.#startedAt.toISOString(),
              chromeConnected: this.connected,
            }),
          );
          socket.close();
          return;
        }

        if (!isDeck) {
          socket.close();
          return;
        }
        const mismatch = this.#protocolMismatch(message);
        if (mismatch) {
          this.#lastRejection = mismatch;
          this.#releaseWaiters();
          this.#refuse(socket, "protocol", mismatch);
          return;
        }
        if (!isChromeBridgeHello(message)) {
          socket.close();
          return;
        }
        if (this.#client) {
          this.#refuse(socket, "busy", "a second Chrome Deck waits: one is connected already");
          return;
        }

        connected = true;
        this.#lastRejection = undefined;
        this.#lastConnectedAt = new Date();
        this.#client = socket;
        this.#waitedInVain = false;
        this.#releaseWaiters();
        socket.send(JSON.stringify({ type: "welcome" }));
        this.#log("Chrome Deck connected");
        return;
      }

      this.#answer(message as ChromeBridgeResponse);
    });

    socket.on("close", () => {
      clearTimeout(authTimer);
      if (this.#client === socket) {
        this.#lastDisconnectedAt = new Date();
        this.#dropClient(new Error("Chrome Deck disconnected before answering. Try again."));
        this.#log("Chrome Deck disconnected");
      }
    });
  }

  #refuse(socket: WebSocket, reason: "protocol" | "busy", message: string): void {
    this.#log(message);
    socket.send(JSON.stringify({ type: "rejected", reason }));
    socket.close();
  }

  /**
   * The extension and this server are separate downloads, so they can drift
   * apart.
   */
  #protocolMismatch(message: unknown): string | undefined {
    const hello = message as { type?: unknown; protocolVersion?: unknown } | null;
    if (hello?.type !== "hello" || hello.protocolVersion === CHROME_BRIDGE_PROTOCOL_VERSION) {
      return undefined;
    }
    return `Version mismatch: the Chrome Deck extension uses bridge protocol ${String(hello.protocolVersion)} but this MCP server (version ${this.#version}) uses ${CHROME_BRIDGE_PROTOCOL_VERSION}. Install the extension and chrome-deck-mcp.mjs from the same release, then restart Chrome and your MCP client.`;
  }

  #answer(response: ChromeBridgeResponse): void {
    if (typeof response !== "object" || response === null || typeof response.id !== "string") {
      return;
    }
    const pending = this.#pending.get(response.id);
    if (!pending) {
      return;
    }
    this.#pending.delete(response.id);
    clearTimeout(pending.timer);
    if (response.ok) {
      pending.resolve(response.result);
    } else {
      pending.reject(new Error(response.error));
    }
  }

  #dropClient(reason: Error): void {
    const client = this.#client;
    this.#client = undefined;
    client?.close();
    for (const [id, pending] of this.#pending) {
      clearTimeout(pending.timer);
      pending.reject(reason);
      this.#pending.delete(id);
    }
  }
}
