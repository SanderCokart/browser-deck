import { createServer as createHttpsServer } from "node:https";
import { createServer as createHttpServer, request as httpRequest, type Server } from "node:http";
import { connect as tcpConnect, type AddressInfo, type Socket } from "node:net";
import { connect as tlsConnect } from "node:tls";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { createCertificate, type Certificate } from "./certificate";
import { HostProxy } from "./host-proxy";

const HOST = "app.example.test";
const TAB_A = "a".repeat(32);
const TAB_B = "b".repeat(32);

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const group = (ip: string, hostnames = [HOST]): HostOverrideGroup => ({
  ...{ id: ip, ip, description: "", hostnames, enabled: true },
});

/** The servers' own certificate, and the one the helper answers Chrome with. */
const serverCertificate = createCertificate([HOST], 1);
const ours = createCertificate([HOST], 1);
let installed: Certificate | undefined;
let seen: (string | undefined)[];
beforeEach(() => {
  installed = ours;
  seen = [];
});

async function origin(ip: string, port: number, secure: boolean): Promise<number> {
  const server: Server = secure
    ? (createHttpsServer({ key: serverCertificate.key, cert: serverCertificate.cert }) as Server)
    : createHttpServer();
  server.on("request", (req, res) => {
    seen.push(req.headers["x-tabdeck-route"] as string | undefined);
    res.setHeader("alt-svc", 'h3=":443"');
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => res.end(`${ip} ${req.headers.host} ${req.url} ${body}`));
  });
  server.on("upgrade", (req, socket: Socket) => {
    seen.push(req.headers["x-tabdeck-route"] as string | undefined);
    socket.on("error", () => undefined);
    socket.write(
      `HTTP/1.1 101 Switching\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n${ip}`,
    );
  });
  await new Promise<void>((resolve) => server.listen(port, ip, resolve));
  cleanups.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return (server.address() as AddressInfo).port;
}

const tabs = [
  { token: TAB_A, groups: [group("127.0.0.1")] },
  { token: TAB_B, groups: [group("127.0.0.2")] },
];

async function setUp(secure: boolean, authorities = [serverCertificate.cert]) {
  const port = await origin("127.0.0.1", 0, secure);
  await origin("127.0.0.2", port, secure);
  const proxy = new HostProxy({
    connectTimeoutMs: 2_000,
    authorities,
    certificates: {
      find: () => installed,
      isInstalled: () => installed !== undefined,
    },
  });
  cleanups.push(() => proxy.close());
  await proxy.setRoutes({ groups: [], tabs });
  return { proxy, port };
}

/** A connection through the proxy, as Chrome opens one for HTTPS and WebSockets. */
async function open(proxy: HostProxy, port: number): Promise<Socket> {
  const socket = tcpConnect(proxy.port!, "127.0.0.1");
  cleanups.push(() => socket.destroy());
  socket.on("error", () => undefined);
  socket.write(`CONNECT ${HOST}:${port} HTTP/1.1\r\nHost: ${HOST}:${port}\r\n\r\n`);
  const [answer] = await once(socket, "data");
  expect(String(answer)).toContain("200");
  return socket;
}

const once = (socket: Socket, event: string) =>
  new Promise<unknown[]>((resolve) => socket.once(event, (...args: unknown[]) => resolve(args)));

interface Answer {
  status: number;
  text: string;
  headers: Record<string, string | string[] | undefined>;
}

function ask(socket: Socket, port: number, token?: string, body = ""): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        createConnection: () => socket,
        method: body ? "POST" : "GET",
        path: "/x",
        headers: {
          host: `${HOST}:${port}`,
          connection: "keep-alive",
          ...(token ? { "x-tabdeck-route": token } : {}),
        },
      },
      (res) => {
        let text = "";
        res.on("data", (chunk: Buffer) => (text += chunk.toString()));
        res.on("end", () => resolve({ status: res.statusCode!, text, headers: res.headers }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

/** Fails unless the connection shows `expected`, so it also proves who answered. */
async function overTls(proxy: HostProxy, port: number, expected = ours) {
  const raw = await open(proxy, port);
  const socket = tlsConnect({
    socket: raw,
    servername: HOST,
    ca: [expected.cert],
  });
  socket.on("error", () => undefined);
  await once(socket, "secureConnect");
  return socket;
}

describe("routes of one tab", () => {
  it("tells tabs apart on one shared HTTPS connection", async () => {
    const { proxy, port } = await setUp(true);
    const socket = await overTls(proxy, port);
    const a = await ask(socket, port, TAB_A);
    const b = await ask(socket, port, TAB_B, "hello");
    expect(a.text).toBe(`127.0.0.1 ${HOST}:${port} /x `);
    expect(b.text).toBe(`127.0.0.2 ${HOST}:${port} /x hello`);
    expect((await ask(socket, port, TAB_A)).text).toContain("127.0.0.1");
    expect(a.headers.vary).toBe("x-tabdeck-route");
    expect(a.headers["alt-svc"]).toBeUndefined();
    expect(seen).toEqual([undefined, undefined, undefined]);
  });

  it("tells tabs apart on plain HTTP", async () => {
    const { proxy, port } = await setUp(false);
    const get = (token?: string) =>
      new Promise<string>((resolve) => {
        httpRequest(
          {
            ...{ host: "127.0.0.1", port: proxy.port, agent: false },
            path: `http://${HOST}:${port}/x`,
            headers: { host: `${HOST}:${port}`, ...(token ? { "x-tabdeck-route": token } : {}) },
          },
          (res) => {
            let text = "";
            res.on("data", (chunk: Buffer) => (text += chunk.toString()));
            res.on("end", () => resolve(`${res.statusCode} ${text}`));
          },
        ).end();
      });
    expect(await get(TAB_A)).toContain("200 127.0.0.1");
    expect(await get(TAB_B)).toContain("200 127.0.0.2");
    // Another tab goes where DNS says, which for this name is nowhere.
    expect(await get()).toMatch(/^502 .*Could not connect to app\.example\.test/);
    expect(await get("c".repeat(32))).toMatch(/^403/);
    expect(seen).toEqual([undefined, undefined]);
  });

  it("falls back to the route for all tabs", async () => {
    const { proxy, port } = await setUp(true);
    await proxy.setRoutes({ groups: [group("127.0.0.2")], tabs: [tabs[0]!] });
    const socket = await overTls(proxy, port);
    expect((await ask(socket, port)).text).toContain("127.0.0.2");
    expect((await ask(socket, port, TAB_A)).text).toContain("127.0.0.1");
  });

  it("refuses a server whose certificate is not valid, without sending the request", async () => {
    const { proxy, port } = await setUp(true, [ours.cert]);
    const answer = await ask(await overTls(proxy, port), port, TAB_A, "password");
    expect(answer.status).toBe(502);
    expect(answer.text).toContain("is not valid");
    expect(seen).toEqual([]);
  });

  it.each([true, false])("routes WebSockets (TLS: %s)", async (secure) => {
    const { proxy, port } = await setUp(secure);
    for (const [token, ip] of [
      [TAB_A, "127.0.0.1"],
      [TAB_B, "127.0.0.2"],
    ] as const) {
      const socket = secure ? await overTls(proxy, port) : await open(proxy, port);
      socket.write(
        `GET /ws HTTP/1.1\r\nHost: ${HOST}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nx-tabdeck-route: ${token}\r\n\r\n`,
      );
      let text = "";
      socket.on("data", (chunk: Buffer) => (text += chunk.toString()));
      await expect.poll(() => text).toContain(`\r\n\r\n${ip}`);
      expect(text).toContain("101 Switching");
    }
    expect(seen).toEqual([undefined, undefined]);
  });

  it("does not decrypt anything until the certificate is trusted, then cuts the tunnel", async () => {
    installed = undefined;
    const { proxy, port } = await setUp(true);
    const routes = { groups: [group("127.0.0.2")], tabs: [tabs[0]!] };
    await proxy.setRoutes(routes);
    const socket = await overTls(proxy, port, serverCertificate);
    installed = ours;
    const closed = once(socket, "close");
    await proxy.setRoutes(routes);
    await closed;
  });

  it("never decrypts a hostname only routed for all tabs", async () => {
    const { proxy, port } = await setUp(true);
    await proxy.setRoutes({ groups: [group("127.0.0.1")], tabs: [] });
    await overTls(proxy, port, serverCertificate);
  });

  it("cuts a shared connection once no tab routes the name", async () => {
    const { proxy, port } = await setUp(true);
    const socket = await overTls(proxy, port);
    const closed = once(socket, "close");
    await proxy.setRoutes({ groups: [group("127.0.0.1")], tabs: [] });
    await closed;
  });
});
