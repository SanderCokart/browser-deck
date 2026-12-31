import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBridgeClient } from "@/features/bridge/background/bridge-client";
import {
  BRIDGE_PROTOCOL_VERSION,
  ZEN_DECK_EXTENSION_ID,
  type BridgeCommand,
} from "@browser-deck/deck/shared/messaging/bridge-protocol";

class FakeSocket {
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

function setup(
  switches: boolean[],
  handle: (command: BridgeCommand) => Promise<unknown> = async () => ({ ok: 1 }),
) {
  const sockets: FakeSocket[] = [];
  let reads = 0;
  const server = { listening: true, looks: 0 };
  const client = startBridgeClient({
    handle,
    port: 1,
    isEnabled: async () => switches[Math.min(reads++, switches.length - 1)]!,
    isListening: async () => {
      server.looks += 1;
      return server.listening;
    },
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
  });
  return { client, sockets, handle, server };
}

describe("startBridgeClient", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays idle while it is off", async () => {
    const { sockets } = setup([false]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(0);
  });

  it("says hello, then answers commands and reports handler errors", async () => {
    const handle = vi.fn(async (command: { type: string }) => {
      if (command.type === "switchSpace") {
        throw new Error("Space not found: nope");
      }
      return [{ id: "s1" }];
    });
    const { sockets, client } = setup([true], handle);
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0]!;
    socket.open();
    expect(socket.sent[0]).toEqual({
      type: "hello",
      extensionId: ZEN_DECK_EXTENSION_ID,
      protocolVersion: BRIDGE_PROTOCOL_VERSION,
    });

    socket.receive({ type: "welcome" });
    expect(client.connected()).toBe(true);
    socket.receive({ id: "a", command: { type: "listSpaces" } });
    socket.receive({ id: "b", command: { type: "switchSpace", spaceId: "nope" } });
    socket.receive({ id: "c", command: { type: "deleteEverything" } });
    await vi.advanceTimersByTimeAsync(0);

    // Responses carry their request id, so their order does not matter.
    const responses = socket.sent.slice(1);
    expect(responses).toHaveLength(3);
    expect(responses).toEqual(
      expect.arrayContaining([
        { id: "a", ok: true, result: [{ id: "s1" }] },
        { id: "b", ok: false, error: "Space not found: nope" },
        { id: "c", ok: false, error: "Invalid bridge command." },
      ]),
    );
  });

  it("looks every second and connects as soon as a server listens", async () => {
    const { sockets, server } = setup([true]);
    server.listening = false;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(server.looks).toBeGreaterThan(115);
    // At most the first look, from before the server went away.
    const before = sockets.length;

    server.listening = true;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(before + 1);
  });

  it("backs off from a server that refuses it, not from one that welcomed it", async () => {
    const { sockets } = setup([true]);
    await vi.advanceTimersByTimeAsync(0);
    sockets[0]!.close();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);

    sockets[1]!.open();
    sockets[1]!.receive({ type: "welcome" });
    await vi.advanceTimersByTimeAsync(0);
    sockets[1]!.close();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(3);
  });

  it("drops the connection at once when it is turned off", async () => {
    const { client, sockets } = setup([true, false]);
    await vi.advanceTimersByTimeAsync(0);
    client.reconnect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.readyState).toBe(3);
  });
});
