import { afterEach, describe, expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { CHROME_DECK_ORIGIN } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { ChromeBridge } from "./bridge-server";

function nextMessage(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for a message")), 5_000);
    socket.once("message", (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()) as Record<string, unknown>);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function connect(port: number, origin: string | undefined = CHROME_DECK_ORIGIN) {
  return new Promise<WebSocket>((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, origin ? { origin } : {});
    socket.once("open", () => resolve(socket));
    socket.once("error", reject);
  });
}

let bridge: ChromeBridge | undefined;
let client: WebSocket | undefined;

afterEach(() => {
  client?.terminate();
  client = undefined;
  bridge?.close();
  bridge = undefined;
});

async function startBridge(connectWaitMs = 50): Promise<ChromeBridge> {
  bridge = new ChromeBridge({ port: 0, version: "test", connectWaitMs });
  await bridge.start();
  return bridge;
}

describe("ChromeBridge", () => {
  it("round-trips a command after a correct hello", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    await expect(nextMessage(client)).resolves.toMatchObject({ type: "welcome" });
    expect(await server.status()).toMatchObject({ connected: true, bridge: "listening" });

    const pending = server.request({ type: "listSpaces" });
    const request = await nextMessage(client);
    expect(request.command).toEqual({ type: "listSpaces" });
    client.send(
      JSON.stringify({ id: request.id, ok: true, result: [{ id: "s1", name: "Work" }] }),
    );
    await expect(pending).resolves.toEqual([{ id: "s1", name: "Work" }]);
  });

  it("refuses web pages and other extensions, and names the other extension", async () => {
    const server = await startBridge();
    await expect(connect(server.port, "https://example.com")).rejects.toThrow(/401/);
    await expect(connect(server.port, "chrome-extension://aaaa")).rejects.toThrow(/401/);
    expect((await server.status()).problem).toMatch(/another id tried to connect.*aaaa/);
  });

  it("does not take a program without Chrome Deck's origin for Chrome Deck", async () => {
    const server = await startBridge();
    client = await connect(server.port, "");
    const closed = new Promise((resolve) => client!.once("close", resolve));
    client.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    await closed;
    expect(server.connected).toBe(false);
  });

  it("keeps the first Chrome Deck when a second one connects", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    await nextMessage(client);
    const second = await connect(server.port);
    second.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    await expect(nextMessage(second)).resolves.toEqual({ type: "rejected", reason: "busy" });
    expect(client.readyState).toBe(WebSocket.OPEN);
    expect(server.connected).toBe(true);
  });

  it("rejects a mismatched protocol version with update advice", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", protocolVersion: 99 }));
    await expect(nextMessage(client)).resolves.toMatchObject({ type: "rejected", reason: "protocol" });
    expect((await server.status()).problem).toMatch(/Version mismatch/);
    expect((await server.status()).problem).toMatch(/chrome-deck-mcp\.mjs/);
  });

  it("refuses commands while Chrome Deck is not connected", async () => {
    const server = await startBridge();
    await expect(server.request({ type: "listSpaces" })).rejects.toThrow(/has not connected/);
    // The wait is spent once: the next call says so at once.
    const before = Date.now();
    await expect(server.request({ type: "listSpaces" })).rejects.toThrow(/has not connected/);
    expect(Date.now() - before).toBeLessThan(40);
  });

  it("holds a call made before Chrome Deck connects", async () => {
    const server = await startBridge(5_000);
    const pending = server.request({ type: "listSpaces" });
    client = await connect(server.port);
    const requested = new Promise<{ id: string }>((resolve) => {
      client!.on("message", (data) => {
        const message = JSON.parse(data.toString()) as { id?: string };
        if (message.id) resolve({ id: message.id });
      });
    });
    client.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    client.send(JSON.stringify({ id: (await requested).id, ok: true, result: [] }));
    await expect(pending).resolves.toEqual([]);
  });

  it("keeps holding a call while another extension is refused", async () => {
    const server = await startBridge(5_000);
    const pending = server.request({ type: "listSpaces" });
    await expect(connect(server.port, "chrome-extension://aaaa")).rejects.toThrow(/401/);
    client = await connect(server.port);
    client.on("message", (data) => {
      const { id } = JSON.parse(data.toString()) as { id?: string };
      if (id) client!.send(JSON.stringify({ id, ok: true, result: [] }));
    });
    client.send(JSON.stringify({ type: "hello", protocolVersion: 2 }));
    await expect(pending).resolves.toEqual([]);
  });
});

/** A Chrome Deck that answers every command with the command's own type, and redials. */
function fakeDeck(port: number): { stop: () => void } {
  let stopped = false;
  let socket: WebSocket;
  const dial = () => {
    if (stopped) return;
    socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: CHROME_DECK_ORIGIN });
    socket.on("error", () => {});
    socket.on("open", () => socket.send(JSON.stringify({ type: "hello", protocolVersion: 2 })));
    socket.on("close", () => setTimeout(dial, 20));
    socket.on("message", (data) => {
      const { id, command } = JSON.parse(data.toString()) as {
        id?: string;
        command?: { type: string };
      };
      if (id) socket.send(JSON.stringify({ id, ok: true, result: command?.type }));
    });
  };
  dial();
  return {
    stop: () => {
      stopped = true;
      socket.terminate();
    },
  };
}

describe("several servers", () => {
  const servers: ChromeBridge[] = [];
  let deck: ReturnType<typeof fakeDeck> | undefined;

  afterEach(() => {
    deck?.stop();
    for (const server of servers.splice(0)) server.close();
  });

  async function start(port: number): Promise<ChromeBridge> {
    const server = new ChromeBridge({ port, version: "test", connectWaitMs: 2_000 });
    servers.push(server);
    await server.start();
    return server;
  }

  it("share one Chrome Deck, and calls at the same time each get their own answer", async () => {
    const owner = await start(0);
    const second = await start(owner.port);
    const third = await start(owner.port);
    // Chrome Deck comes last: the joined servers' calls wait for it too.
    const calls = [
      owner.request({ type: "listSpaces" }),
      second.request({ type: "listFolders" }),
      third.request({ type: "listTimers" }),
      second.request({ type: "listTags" }),
    ];
    deck = fakeDeck(owner.port);
    await expect(Promise.all(calls)).resolves.toEqual([
      "listSpaces",
      "listFolders",
      "listTimers",
      "listTags",
    ]);
    expect(await second.status()).toMatchObject({ connected: true, bridge: "shared" });
    expect(await owner.status()).toMatchObject({ connected: true, bridge: "listening" });
  });

  it("carry on when the owner closes", async () => {
    const owner = await start(0);
    const port = owner.port;
    const others = [await start(port), await start(port)];
    deck = fakeDeck(port);
    await expect(others[0]!.request({ type: "listSpaces" })).resolves.toBe("listSpaces");

    owner.close();
    // Long enough for the sockets to close; the calls wait for the rest.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(
      Promise.all(others.map((server) => server.request({ type: "listTags" }))),
    ).resolves.toEqual(["listTags", "listTags"]);
    const kinds = await Promise.all(others.map(async (server) => (await server.status()).bridge));
    expect(kinds.sort()).toEqual(["listening", "shared"]);
  });

  it("say so when the owner is from a release that does not share", async () => {
    const old = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    await new Promise((resolve) => old.once("listening", resolve));
    old.on("connection", (socket) =>
      socket.on("message", (data) => {
        if ((JSON.parse(data.toString()) as { type: string }).type === "probe") {
          socket.send(
            JSON.stringify({
              type: "probe-reply",
              pid: 7,
              version: "1.0.0",
              startedAt: "then",
              chromeConnected: false,
            }),
          );
        }
        socket.close();
      }),
    );
    const server = await start((old.address() as { port: number }).port);
    await expect(server.request({ type: "listTabs" })).rejects.toThrow(/another release.*process 7/);
    old.close();
  });
});
