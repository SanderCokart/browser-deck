import { createServer, request, type Server } from "node:http";
import { connect, createServer as createTcpServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { HostProxy } from "./host-proxy";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function group(ip: string, hostnames: string[], enabled = true): HostOverrideGroup {
  return { id: ip, ip, description: "", hostnames, enabled };
}

/** A web server on one loopback address, answering with what it was asked. */
async function origin(ip: string, port = 0): Promise<number> {
  const server: Server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      res.setHeader("set-cookie", ["a=1", "b=2"]);
      res.end(
        JSON.stringify({ ip, method: req.method, url: req.url, host: req.headers.host, body }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(port, ip, resolve));
  cleanups.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return (server.address() as AddressInfo).port;
}

async function proxyWith(groups: HostOverrideGroup[]): Promise<HostProxy> {
  const proxy = new HostProxy({ connectTimeoutMs: 2_000 });
  cleanups.push(() => proxy.close());
  await proxy.setRoutes({ groups, tabs: [] });
  return proxy;
}

function viaProxy(
  proxy: HostProxy,
  path: string,
  body = "",
): Promise<{ status: number; cookies?: string[]; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: proxy.port,
        method: body ? "POST" : "GET",
        path,
        headers: { host: URL.canParse(path) ? new URL(path).host : "127.0.0.1" },
        agent: false,
      },
      (res) => {
        let text = "";
        res.on("data", (chunk: Buffer) => (text += chunk.toString()));
        res.on("end", () =>
          resolve({ status: res.statusCode!, cookies: res.headers["set-cookie"], text }),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

/** Sends `CONNECT` and resolves with the socket and the proxy's status line. */
function tunnel(proxy: HostProxy, target: string): Promise<{ socket: Socket; status: string }> {
  return new Promise((resolve, reject) => {
    const socket = connect(proxy.port!, "127.0.0.1", () =>
      socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`),
    );
    cleanups.push(() => socket.destroy());
    socket.once("error", reject);
    socket.once("data", (data) => resolve({ socket, status: data.toString().split("\r\n")[0]! }));
  });
}

/** A TCP server that greets with its own address and echoes. */
async function greeter(ip: string, port = 0): Promise<number> {
  const server = createTcpServer((socket) => {
    socket.on("error", () => socket.destroy());
    socket.on("data", (data) => socket.write(`${ip}:${data.toString()}`));
  });
  await new Promise<void>((resolve) => server.listen(port, ip, resolve));
  cleanups.push(() => server.close());
  return (server.address() as AddressInfo).port;
}

const nextData = (socket: Socket) =>
  new Promise<string>((resolve) => socket.once("data", (data) => resolve(data.toString())));

describe("HostProxy", () => {
  it("forwards a plain request to the group's IP with the original Host", async () => {
    const port = await origin("127.0.0.1");
    const proxy = await proxyWith([group("127.0.0.1", ["*.example.test"])]);
    const reply = await viaProxy(proxy, `http://app.example.test:${port}/a?b=c`, "payload");
    expect(reply.status).toBe(200);
    expect(reply.cookies).toEqual(["a=1", "b=2"]);
    expect(JSON.parse(reply.text)).toEqual({
      ip: "127.0.0.1",
      method: "POST",
      url: "/a?b=c",
      host: `app.example.test:${port}`,
      body: "payload",
    });
  });

  it("tunnels CONNECT to the group's IP", async () => {
    const port = await greeter("127.0.0.1");
    const proxy = await proxyWith([group("127.0.0.1", ["app.example.test"])]);
    const { socket, status } = await tunnel(proxy, `app.example.test:${port}`);
    expect(status).toContain("200");
    socket.write("hello");
    await expect(nextData(socket)).resolves.toBe("127.0.0.1:hello");
    const report = await proxy.setRoutes({
      groups: [group("127.0.0.1", ["app.example.test"])],
      tabs: [],
    });
    expect(report.proxies[0]).toMatchObject({ routed: 1, connected: 1, open: 1, lastError: "" });
  });

  it("refuses hostnames without a route, and direct visits", async () => {
    const proxy = await proxyWith([group("127.0.0.1", ["app.example.test"])]);
    expect((await tunnel(proxy, "other.example.test:443")).status).toContain("403");
    expect((await viaProxy(proxy, "http://other.example.test/")).status).toBe(403);
    expect((await viaProxy(proxy, "/")).status).toBe(400);
  });

  it("cuts a tunnel whose hostname now goes elsewhere, and leaves the others", async () => {
    const port = await greeter("127.0.0.1");
    await greeter("127.0.0.2", port);
    const proxy = await proxyWith([group("127.0.0.1", ["a.example.test", "b.example.test"])]);
    const moved = await tunnel(proxy, `a.example.test:${port}`);
    const kept = await tunnel(proxy, `b.example.test:${port}`);
    const closed = new Promise<void>((resolve) => moved.socket.once("close", () => resolve()));

    await proxy.setRoutes({
      groups: [group("127.0.0.1", ["b.example.test"]), group("127.0.0.2", ["a.example.test"])],
      tabs: [],
    });
    await closed;
    kept.socket.write("still");
    await expect(nextData(kept.socket)).resolves.toBe("127.0.0.1:still");

    const again = await tunnel(proxy, `a.example.test:${port}`);
    again.socket.write("new");
    await expect(nextData(again.socket)).resolves.toBe("127.0.0.2:new");
  });

  it("logs no address, not even of a page that fails", async () => {
    const log = vi.fn();
    const proxy = new HostProxy({ connectTimeoutMs: 500, log });
    cleanups.push(() => proxy.close());
    await proxy.setRoutes({ groups: [group("127.0.0.3", ["app.example.test"])], tabs: [] });
    expect((await viaProxy(proxy, "http://app.example.test:9/secret")).status).toBe(502);
    expect(log.mock.calls.flat().join()).not.toMatch(/example|secret|127\.0\.0\.3/);
  });

  it("answers 502 and reports the error when the IP does not accept", async () => {
    const port = await greeter("127.0.0.1");
    const groups = [group("127.0.0.3", ["app.example.test"])];
    const proxy = await proxyWith(groups);
    expect((await tunnel(proxy, `app.example.test:${port}`)).status).toContain("502");
    expect((await viaProxy(proxy, `http://app.example.test:${port}/`)).status).toBe(502);
    expect((await proxy.setRoutes({ groups, tabs: [] })).proxies[0]?.lastError).toBe(
      `Could not connect to 127.0.0.3:${port}: ECONNREFUSED`,
    );
  });

  it("listens only while a route is on", async () => {
    const proxy = await proxyWith([group("127.0.0.1", ["app.example.test"], false)]);
    expect(proxy.port).toBeUndefined();
    const on = await proxy.setRoutes({
      groups: [group("127.0.0.1", ["app.example.test"])],
      tabs: [],
    });
    expect(on.port).toBe(proxy.port);
    expect(on.proxies[0]?.port).toBe(on.port);
    await expect(proxy.setRoutes({ groups: [], tabs: [] })).resolves.toEqual({ proxies: [] });
    expect(proxy.port).toBeUndefined();
  });
});
