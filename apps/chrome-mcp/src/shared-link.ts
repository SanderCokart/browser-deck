import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import {
  CHROME_BRIDGE_PROTOCOL_VERSION,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";

/**
 * Two chrome-deck servers on one computer. The first one owns the port and
 * Chrome Deck's connection; a later one, started by another MCP client, joins it
 * here and passes its calls on, so every client can use Chrome Deck at once.
 */

/** What a joined server asks the owner. */
export type SharedQuestion = { command: ChromeBridgeCommand } | { status: true };

export type SharedRequest = SharedQuestion & { id: string };

export type SharedAnswer =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: string };

export function joinMessage(pid: number) {
  return { type: "join", pid, protocolVersion: CHROME_BRIDGE_PROTOCOL_VERSION };
}

export function isJoinMessage(message: unknown): message is ReturnType<typeof joinMessage> {
  return (message as { type?: unknown } | null)?.type === "join";
}

export class SharedLink {
  readonly #socket: WebSocket;
  readonly #answerTimeoutMs: number;
  readonly #waiting = new Map<string, (answer: SharedAnswer) => void>();

  private constructor(socket: WebSocket, answerTimeoutMs: number, onClose: () => void) {
    this.#socket = socket;
    this.#answerTimeoutMs = answerTimeoutMs;
    socket.on("message", (data) => {
      const answer = JSON.parse(data.toString()) as SharedAnswer;
      this.#waiting.get(answer.id)?.(answer);
    });
    socket.on("close", () => {
      // Not repeated for the caller: the command may have run already.
      for (const [id, settle] of this.#waiting) {
        settle({
          id,
          ok: false,
          error:
            "The MCP server that shared Chrome Deck closed during this call. Check whether it took effect, then try again.",
        });
      }
      onClose();
    });
  }

  /** Joins the server on `port`; undefined when it is not one that shares. */
  static join(
    port: number,
    options: { joinTimeoutMs: number; answerTimeoutMs: number; onClose: () => void },
  ): Promise<SharedLink | undefined> {
    return new Promise((resolve) => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}`);
      const giveUp = () => {
        clearTimeout(timer);
        socket.removeAllListeners();
        socket.on("error", () => {});
        socket.terminate();
        resolve(undefined);
      };
      const timer = setTimeout(giveUp, options.joinTimeoutMs);
      socket.on("error", giveUp);
      socket.on("close", giveUp);
      socket.on("open", () => socket.send(JSON.stringify(joinMessage(process.pid))));
      socket.once("message", (data) => {
        if ((JSON.parse(data.toString()) as { type?: unknown }).type !== "joined") {
          giveUp();
          return;
        }
        clearTimeout(timer);
        socket.removeAllListeners();
        socket.on("error", () => {});
        resolve(new SharedLink(socket, options.answerTimeoutMs, options.onClose));
      });
    });
  }

  ask(question: SharedQuestion): Promise<unknown> {
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const settle = (answer: SharedAnswer) => {
        clearTimeout(timer);
        this.#waiting.delete(id);
        if (answer.ok) {
          resolve(answer.result);
        } else {
          reject(new Error(answer.error));
        }
      };
      const timer = setTimeout(
        () =>
          settle({
            id,
            ok: false,
            error: "The MCP server that shares Chrome Deck did not answer. Try again.",
          }),
        this.#answerTimeoutMs,
      );
      this.#waiting.set(id, settle);
      if (this.#socket.readyState !== WebSocket.OPEN) {
        settle({
          id,
          ok: false,
          error: "The MCP server that shared Chrome Deck just closed. Try again.",
        });
        return;
      }
      this.#socket.send(JSON.stringify({ id, ...question }));
    });
  }

  close(): void {
    this.#socket.terminate();
  }
}
