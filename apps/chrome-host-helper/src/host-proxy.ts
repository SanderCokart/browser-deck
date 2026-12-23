import {
  createServer,
  request,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { connect, type AddressInfo, type Socket } from "node:net";
import {
  findHostOverride,
  hostnameOf,
} from "@browser-deck/deck/features/hosts/model/host-override";
import type { HostHelperReport } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";

const CONNECT_TIMEOUT_MS = 15_000;
/** Headers about one connection, which a proxy must not pass on. */
const HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-connection",
  "proxy-authorization",
]);

interface IpStats {
  routed: number;
  connected: number;
  open: number;
  lastError: string;
}

interface Tunnel {
  hostname: string;
  ip: string;
  close(): void;
}

/** The proxy's part of what the helper reports to the extension. */
export type HostProxyState = Pick<HostHelperReport, "port" | "proxies" | "error">;

export interface HostProxyOptions {
  connectTimeoutMs?: number;
  log?: (message: string) => void;
}

/** A raw header list (name, value, name, value, …) without the hop-by-hop ones. */
function endToEndHeaders(raw: readonly string[]): string[] {
  const kept: string[] = [];
  for (let index = 0; index + 1 < raw.length; index += 2) {
    const name = raw[index]!;
    if (!HOP_HEADERS.has(name.toLowerCase())) {
      kept.push(name, raw[index + 1]!);
    }
  }
  return kept;
}

/**
 * The loopback HTTP proxy behind Chrome Deck's host overrides. Chrome
 * extensions cannot change how a hostname resolves or open a listening socket,
 * so the extension's PAC script sends the routed hostnames here and this
 * connects to the group's IP instead of what DNS says. HTTPS arrives as
 * `CONNECT host:443` and is tunnelled untouched: TLS still runs between the
 * tab and the server, with the original name for SNI and certificate checks.
 *
 * Any free port will do: the extension puts the one it got in its PAC script.
 * Only hostnames in the current table are served, and only at their group's
 * IP, so it is not an open relay. It listens only while a route is on.
 */
export class HostProxy {
  readonly #connectTimeoutMs: number;
  readonly #log: (message: string) => void;
  readonly #stats = new Map<string, IpStats>();
  readonly #tunnels = new Set<Tunnel>();
  #groups: HostOverrideGroup[] = [];
  #server?: Server;
  #error?: string;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: HostProxyOptions = {}) {
    this.#connectTimeoutMs = options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
    this.#log = options.log ?? (() => {});
  }

  /** The port it listens on, or undefined while no route is on or it could not bind. */
  get port(): number | undefined {
    return (this.#server?.address() as AddressInfo | null | undefined)?.port;
  }

  /** Replaces the table and starts or stops listening to match. Never rejects. */
  setGroups(groups: readonly HostOverrideGroup[]): Promise<HostProxyState> {
    const applied = this.#queue.then(() => this.#apply(groups));
    this.#queue = applied;
    return applied;
  }

  close(): void {
    this.#groups = [];
    this.#stopListening();
    this.#closeStaleTunnels();
  }

  async #apply(groups: readonly HostOverrideGroup[]): Promise<HostProxyState> {
    this.#groups = groups.filter((group) => group.enabled);
    const ips = new Set(this.#groups.map((group) => group.ip));
    for (const ip of [...this.#stats.keys()]) {
      if (!ips.has(ip)) {
        this.#stats.delete(ip);
      }
    }
    this.#closeStaleTunnels();
    if (ips.size === 0) {
      this.#stopListening();
    } else if (!this.#server) {
      await this.#listen();
    }
    return this.#report([...ips]);
  }

  #report(ips: string[]): HostProxyState {
    const port = this.port;
    const listening: Pick<HostProxyState, "port"> = port === undefined ? {} : { port };
    return {
      ...listening,
      proxies: ips.map((ip) => ({
        ip,
        ...listening,
        ...this.#statsOf(ip),
      })),
      ...(this.#error ? { error: this.#error } : {}),
    };
  }

  /**
   * Chrome keeps tunnels open and reuses them by hostname, so one to an IP the
   * hostname no longer goes to has to be cut for the new route to apply.
   */
  #closeStaleTunnels(): void {
    for (const tunnel of [...this.#tunnels]) {
      if (findHostOverride(this.#groups, tunnel.hostname)?.ip !== tunnel.ip) {
        tunnel.close();
      }
    }
  }

  #statsOf(ip: string): IpStats {
    let stats = this.#stats.get(ip);
    if (!stats) {
      stats = { routed: 0, connected: 0, open: 0, lastError: "" };
      this.#stats.set(ip, stats);
    }
    return stats;
  }

  #listen(): Promise<void> {
    return new Promise((resolve) => {
      const server = createServer((req, res) => this.#forward(req, res));
      server.on("connect", (req: IncomingMessage, client: Socket, head: Buffer) =>
        this.#tunnel(req.url ?? "", client, head),
      );
      server.once("error", (error) => {
        this.#error = `The TabDeck helper could not open a local port: ${error.message}`;
        this.#log(this.#error);
        resolve();
      });
      server.listen(0, "127.0.0.1", () => {
        server.removeAllListeners("error");
        server.on("error", (error) => this.#log(`host proxy error: ${error.message}`));
        this.#server = server;
        this.#error = undefined;
        this.#log(`host overrides listening on 127.0.0.1:${this.port}`);
        resolve();
      });
    });
  }

  #stopListening(): void {
    this.#error = undefined;
    this.#server?.close();
    this.#server?.closeAllConnections();
    this.#server = undefined;
  }

  #failed(stats: IpStats, ip: string, port: number, error: Error): string {
    const code = (error as NodeJS.ErrnoException).code ?? error.message;
    stats.lastError = `Could not connect to ${ip}:${port}: ${code}`;
    this.#log(stats.lastError);
    return stats.lastError;
  }

  /** `CONNECT host:port`: HTTPS and WebSockets. */
  #tunnel(target: string, client: Socket, head: Buffer): void {
    client.on("error", () => client.destroy());
    const match = /^([^:/[\]]+):(\d{1,5})$/.exec(target);
    const port = Number(match?.[2]);
    if (!match || port < 1 || port > 65_535) {
      client.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    const hostname = match[1]!.toLowerCase().replace(/\.$/, "");
    const ip = findHostOverride(this.#groups, hostname)?.ip;
    if (!ip) {
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }

    const stats = this.#statsOf(ip);
    stats.routed += 1;
    stats.open += 1;
    const upstream = connect({ host: ip, port });
    const tunnel: Tunnel = {
      hostname,
      ip,
      close: () => {
        if (this.#tunnels.delete(tunnel)) {
          stats.open -= 1;
        }
        client.destroy();
        upstream.destroy();
      },
    };
    this.#tunnels.add(tunnel);

    let established = false;
    upstream.setTimeout(this.#connectTimeoutMs, () => upstream.destroy(new Error("timed out")));
    upstream.once("connect", () => {
      established = true;
      upstream.setTimeout(0);
      stats.connected += 1;
      stats.lastError = "";
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on("error", (error) => {
      if (!established && !client.destroyed) {
        this.#failed(stats, ip, port, error);
        client.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
      }
    });
    // `pipe` passes a half-close on, so each side may still finish; only a
    // side that is fully closed after connecting ends the tunnel.
    client.once("close", tunnel.close);
    upstream.once("close", () => {
      if (established) {
        tunnel.close();
      }
    });
  }

  /** A plain `http://` request, which a browser sends a proxy with its whole URL. */
  #forward(req: IncomingMessage, res: ServerResponse): void {
    const fail = (status: number, message: string) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.writeHead(status, { "content-type": "text/plain; charset=utf-8", connection: "close" });
      res.end(`TabDeck host overrides: ${message}\n`);
    };

    // Without a whole URL someone opened this port directly, not as a proxy.
    if (!/^http:\/\//i.test(req.url ?? "") || !URL.canParse(req.url!)) {
      fail(400, "this port is a proxy, not a website.");
      return;
    }
    const url = new URL(req.url!);
    const ip = findHostOverride(this.#groups, hostnameOf(req.url!))?.ip;
    if (!ip) {
      fail(403, `${url.hostname} has no route.`);
      return;
    }

    const port = Number(url.port) || 80;
    const stats = this.#statsOf(ip);
    stats.routed += 1;
    stats.open += 1;
    const upstream = request({
      host: ip,
      port,
      method: req.method,
      path: `${url.pathname}${url.search}`,
      headers: endToEndHeaders(req.rawHeaders),
      agent: false,
    });
    const timer = setTimeout(
      () => upstream.destroy(new Error("timed out")),
      this.#connectTimeoutMs,
    );
    upstream.once("socket", (socket) =>
      socket.once("connect", () => {
        clearTimeout(timer);
        stats.connected += 1;
        stats.lastError = "";
      }),
    );
    upstream.on("response", (reply) => {
      res.writeHead(
        reply.statusCode ?? 502,
        reply.statusMessage,
        endToEndHeaders(reply.rawHeaders),
      );
      reply.pipe(res);
      reply.on("error", () => res.destroy());
    });
    upstream.on("error", (error) => {
      if (!res.destroyed) {
        fail(502, this.#failed(stats, ip, port, error));
      }
    });
    res.once("close", () => {
      clearTimeout(timer);
      stats.open -= 1;
      upstream.destroy();
    });
    req.pipe(upstream);
  }
}
