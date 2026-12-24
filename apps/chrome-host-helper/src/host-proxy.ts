import {
  createServer,
  request as httpRequest,
  type ClientRequest,
  type IncomingMessage,
  type RequestOptions,
  type Server,
  type ServerResponse,
} from "node:http";
import { Agent, request as httpsRequest } from "node:https";
import { connect, type AddressInfo, type Socket } from "node:net";
import { createSecureContext, TLSSocket } from "node:tls";
import {
  findHostOverride,
  hostnameOf,
  matchesHostPattern,
} from "@browser-deck/deck/features/hosts/model/host-override";
import {
  HOST_ROUTE_HEADER,
  type HostHelperReport,
  type HostHelperRoutes,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { trustedAuthorities } from "./authorities";
import type { Certificate } from "./certificate";

const CONNECT_TIMEOUT_MS = 15_000;
/** Longer than Chrome keeps an idle connection, so Chrome is the one to close it. */
const KEEP_ALIVE_MS = 6 * 60_000;
/** The first byte of a TLS connection; plain HTTP starts with a letter. */
const TLS_HANDSHAKE = 0x16;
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

/** A connection that has to end once the routes it was opened under are gone. */
interface OpenConnection {
  isCurrent(): boolean;
  close(): void;
}

/** Where the requests on one connection from Chrome are going. */
interface Target {
  hostname: string;
  port: number;
  secure: boolean;
}

/** The certificates to read a tab's HTTPS requests with. */
export interface Certificates {
  find(hostname: string): Certificate | undefined;
  isInstalled(name: string): boolean;
}

export type HostRoutes = Pick<HostHelperRoutes, "groups" | "tabs">;

/** The proxy's part of what the helper reports to the extension. */
export type HostProxyState = Pick<HostHelperReport, "port" | "proxies" | "error">;

export interface HostProxyOptions {
  connectTimeoutMs?: number;
  log?: (message: string) => void;
  certificates?: Certificates;
  /** Authorities to check servers against, instead of Node.js's and the system's. */
  authorities?: string[];
}

/** A raw header list (name, value, name, value, …) without the named ones. */
function withoutHeaders(raw: readonly string[], drop: (name: string) => boolean): string[] {
  const kept: string[] = [];
  for (let index = 0; index + 1 < raw.length; index += 2) {
    const name = raw[index]!;
    if (!drop(name.toLowerCase())) {
      kept.push(name, raw[index + 1]!);
    }
  }
  return kept;
}

function requestHeaders(req: IncomingMessage): string[] {
  return withoutHeaders(
    req.rawHeaders,
    (name) => name === HOST_ROUTE_HEADER || HOP_HEADERS.has(name),
  );
}

/** The route header, or undefined without one. */
function tokenOf(req: IncomingMessage): string | undefined {
  const value = req.headers[HOST_ROUTE_HEADER];
  return typeof value === "string" ? value : undefined;
}

/**
 * The loopback HTTP proxy behind Chrome Deck's host overrides. Chrome
 * extensions cannot change how a hostname resolves or open a listening socket,
 * so the extension's PAC script sends the routed hostnames here and this
 * connects to the group's IP instead of what DNS says.
 *
 * Routes for all tabs: HTTPS arrives as `CONNECT host:443` and is tunnelled
 * untouched, with TLS between the tab and the server.
 *
 * Routes of one tab: Chrome shares a connection between tabs, so only the
 * requests themselves say which tab they are from, in `HOST_ROUTE_HEADER`.
 * HTTPS to such a hostname is therefore decrypted here with a certificate the
 * user trusted, and encrypted again to the server, whose own certificate is
 * checked here. Contents only pass through: nothing of them is kept or logged.
 *
 * Only hostnames in the current table are served, so it is not an open relay.
 * It listens only while a route is on.
 */
export class HostProxy {
  readonly #connectTimeoutMs: number;
  readonly #log: (message: string) => void;
  readonly #certificates: Certificates;
  readonly #authorities: string[] | undefined;
  readonly #stats = new Map<string, IpStats>();
  readonly #connections = new Set<OpenConnection>();
  /** Reads the requests on connections that are not tunnelled. It never listens itself. */
  readonly #inner = createServer({ keepAliveTimeout: KEEP_ALIVE_MS, requestTimeout: 0 });
  readonly #targets = new WeakMap<Socket, Target>();
  #agent = new Agent({ keepAlive: true });
  #groups: HostOverrideGroup[] = [];
  #tabs = new Map<string, HostOverrideGroup[]>();
  #server?: Server;
  #error?: string;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: HostProxyOptions = {}) {
    this.#connectTimeoutMs = options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
    this.#log = options.log ?? (() => {});
    this.#certificates = options.certificates ?? {
      find: () => undefined,
      isInstalled: () => false,
    };
    this.#authorities = options.authorities;
    this.#inner.on("request", (req: IncomingMessage, res: ServerResponse) =>
      this.#relay(req, res, this.#targets.get(req.socket)!, req.url ?? "/"),
    );
    this.#inner.on("upgrade", (req: IncomingMessage, client: Socket, head: Buffer) =>
      this.#upgrade(req, client, head),
    );
    this.#inner.on("clientError", (_error, socket) => socket.destroy());
  }

  /** The port it listens on, or undefined while no route is on or it could not bind. */
  get port(): number | undefined {
    return (this.#server?.address() as AddressInfo | null | undefined)?.port;
  }

  /** Replaces the table and starts or stops listening to match. Never rejects. */
  setRoutes(routes: HostRoutes): Promise<HostProxyState> {
    const applied = this.#queue.then(() => this.#apply(routes));
    this.#queue = applied;
    return applied;
  }

  close(): void {
    this.#groups = [];
    this.#tabs.clear();
    this.#stopListening();
    this.#closeStale();
  }

  async #apply({ groups, tabs }: HostRoutes): Promise<HostProxyState> {
    const enabled = (list: readonly HostOverrideGroup[]) => list.filter((group) => group.enabled);
    this.#groups = enabled(groups);
    this.#tabs = new Map(
      tabs
        .map(({ token, groups: own }) => [token, enabled(own)] as const)
        .filter(([, own]) => own.length > 0),
    );
    const ips = new Set(
      [this.#groups, ...this.#tabs.values()].flatMap((list) => list.map((group) => group.ip)),
    );
    for (const ip of [...this.#stats.keys()]) {
      if (!ips.has(ip)) {
        this.#stats.delete(ip);
      }
    }
    this.#closeStale();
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
   * Chrome keeps connections open and reuses them by hostname, so one that was
   * opened for a route that has changed has to be cut for the new one to apply.
   */
  #closeStale(): void {
    for (const connection of [...this.#connections]) {
      if (!connection.isCurrent()) {
        connection.close();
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
        this.#connect(req.url ?? "", client, head),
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
    this.#agent.destroy();
    this.#agent = new Agent({ keepAlive: true });
  }

  #failed(ip: string | undefined, target: Target, error: Error): string {
    const code = (error as NodeJS.ErrnoException).code ?? error.message;
    const message = `Could not connect to ${ip ?? target.hostname}:${target.port}: ${code}`;
    if (ip) {
      this.#statsOf(ip).lastError = message;
    }
    // Not logged: it names a site the user visits.
    return message;
  }

  /** The route patterns of open tabs that match a hostname. */
  #tabPatterns(hostname: string): string[] {
    return [...this.#tabs.values()].flatMap((groups) =>
      groups.flatMap((group) =>
        group.hostnames.filter((pattern) => matchesHostPattern(pattern, hostname)),
      ),
    );
  }

  /** Whether HTTPS to this hostname has to be read to tell its tabs apart. */
  #isInspected(hostname: string): boolean {
    // Until its certificate is trusted, the extension blocks HTTPS in the tabs
    // that route the name, and every other tab keeps an untouched tunnel.
    return this.#tabPatterns(hostname).some((name) => this.#certificates.isInstalled(name));
  }

  /**
   * Where a request goes: the IP of the tab's own route, else of the one for all
   * tabs, else (another tab's hostname) wherever DNS says. Refused when the name
   * has no route at all, or the tab is one the current table does not know.
   */
  #route(hostname: string, token?: string): { ip?: string } | "refused" {
    const own = token === undefined ? [] : this.#tabs.get(token);
    if (!own) {
      return "refused";
    }
    const ip = (findHostOverride(own, hostname) ?? findHostOverride(this.#groups, hostname))?.ip;
    if (ip) {
      return { ip };
    }
    return this.#tabPatterns(hostname).length > 0 ? {} : "refused";
  }

  #track(connection: OpenConnection, ...sockets: Socket[]): void {
    this.#connections.add(connection);
    for (const socket of sockets) {
      socket.once("close", () => this.#connections.delete(connection));
    }
  }

  /** `CONNECT host:port`: HTTPS and WebSockets. */
  #connect(authority: string, client: Socket, head: Buffer): void {
    client.on("error", () => client.destroy());
    const match = /^([^:/[\]]+):(\d{1,5})$/.exec(authority);
    const port = Number(match?.[2]);
    if (!match || port < 1 || port > 65_535) {
      client.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    const hostname = match[1]!.toLowerCase().replace(/\.$/, "");
    if (this.#route(hostname) === "refused") {
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    if (this.#tabPatterns(hostname).length === 0) {
      this.#tunnel(hostname, port, client, head, false);
      return;
    }

    // A tab routes this name on its own. The first byte says whether this is
    // HTTPS or a plain WebSocket, whose request can be read as it is.
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    const start = (first: Buffer) => {
      const secure = first[0] === TLS_HANDSHAKE;
      if (secure && !this.#isInspected(hostname)) {
        this.#tunnel(hostname, port, client, first, true);
        return;
      }
      client.pause();
      client.unshift(first);
      this.#inspect({ hostname, port, secure }, client);
    };
    if (head.length > 0) {
      start(head);
    } else {
      client.once("data", start);
    }
  }

  /** Reads the requests on a connection, which each may come from another tab. */
  #inspect(target: Target, client: Socket): void {
    const { hostname, secure } = target;
    const certificate = secure ? this.#certificates.find(hostname) : undefined;
    if (secure && !certificate) {
      // Under a `*.` route but too deep for its certificate. Better no page than
      // one from the wrong server.
      client.destroy();
      return;
    }
    let socket = client;
    if (certificate) {
      socket = new TLSSocket(client, {
        isServer: true,
        secureContext: createSecureContext({ key: certificate.key, cert: certificate.cert }),
        ALPNProtocols: ["http/1.1"],
      });
      socket.on("error", () => client.destroy());
    }
    this.#targets.set(socket, target);
    this.#track(
      {
        isCurrent: () =>
          secure ? this.#isInspected(hostname) : this.#tabPatterns(hostname).length > 0,
        close: () => client.destroy(),
      },
      client,
    );
    this.#inner.emit("connection", socket);
    // Paused to look at the first byte. TLSSocket has taken over the reading itself.
    if (socket === client) {
      client.resume();
    }
  }

  /** Passes a connection on without looking at it. */
  #tunnel(
    hostname: string,
    port: number,
    client: Socket,
    head: Buffer,
    established: boolean,
  ): void {
    const routed = () => {
      const route = this.#route(hostname);
      return route === "refused" ? undefined : (route.ip ?? hostname);
    };
    const host = routed();
    if (!host) {
      client.destroy();
      return;
    }
    const ip = host === hostname ? undefined : host;
    const stats = ip ? this.#statsOf(ip) : undefined;
    if (stats) {
      stats.routed += 1;
      stats.open += 1;
      client.once("close", () => (stats.open -= 1));
    }
    const upstream = connect({ host, port });
    const close = () => {
      client.destroy();
      upstream.destroy();
    };
    this.#track(
      { isCurrent: () => routed() === host && !this.#isInspected(hostname), close },
      client,
    );

    let connected = false;
    upstream.setTimeout(this.#connectTimeoutMs, () => upstream.destroy(new Error("timed out")));
    upstream.once("connect", () => {
      connected = true;
      upstream.setTimeout(0);
      if (stats) {
        stats.connected += 1;
        stats.lastError = "";
      }
      if (!established) {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      }
      if (head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on("error", (error) => {
      if (!connected && !client.destroyed) {
        this.#failed(ip, { hostname, port, secure: true }, error);
        if (established) {
          client.destroy();
        } else {
          client.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
        }
      }
    });
    // `pipe` passes a half-close on, so each side may still finish; only a
    // side that is fully closed after connecting ends the tunnel.
    client.once("close", close);
    upstream.once("close", () => {
      if (connected) {
        close();
      }
    });
  }

  /** A plain `http://` request, which a browser sends a proxy with its whole URL. */
  #forward(req: IncomingMessage, res: ServerResponse): void {
    // Without a whole URL someone opened this port directly, not as a proxy.
    if (!/^http:\/\//i.test(req.url ?? "") || !URL.canParse(req.url!)) {
      this.#fail(res, 400, "this port is a proxy, not a website.");
      return;
    }
    const url = new URL(req.url!);
    this.#relay(
      req,
      res,
      { hostname: hostnameOf(req.url!), port: Number(url.port) || 80, secure: false },
      `${url.pathname}${url.search}`,
    );
  }

  #fail(res: ServerResponse, status: number, message: string): void {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(status, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      connection: "close",
    });
    res.end(`TabDeck host overrides: ${message}\n`);
  }

  /** A request to the server a route picked, under the hostname it was asked for. */
  #open(target: Target, ip: string | undefined, options: RequestOptions): ClientRequest {
    const { hostname, port, secure } = target;
    const all = { ...options, host: ip ?? hostname, port };
    return secure
      ? httpsRequest({
          ...all,
          // The checks Chrome does on a direct connection, as it now only sees ours.
          servername: hostname,
          ca: this.#authorities ?? trustedAuthorities(),
          rejectUnauthorized: true,
        })
      : httpRequest(all);
  }

  #relay(req: IncomingMessage, res: ServerResponse, target: Target, path: string): void {
    const route = this.#route(target.hostname, tokenOf(req));
    if (route === "refused") {
      this.#fail(res, 403, `${target.hostname} has no route.`);
      return;
    }
    const { ip } = route;
    const stats = ip ? this.#statsOf(ip) : undefined;
    if (stats) {
      stats.routed += 1;
      stats.open += 1;
    }
    let upstream: ClientRequest | undefined;
    res.once("close", () => {
      if (stats) {
        stats.open -= 1;
      }
      upstream?.destroy();
    });
    // Each new TLS connection is slow, so requests that are safe to send twice share them.
    const shareable = target.secure && ["GET", "HEAD", "OPTIONS"].includes(req.method ?? "");

    const send = (agent: Agent | false, again = false) => {
      const sent = this.#open(target, ip, {
        method: req.method,
        path,
        headers: requestHeaders(req),
        agent,
      });
      upstream = sent;
      const timer = setTimeout(() => sent.destroy(new Error("timed out")), this.#connectTimeoutMs);
      const connected = () => {
        clearTimeout(timer);
        if (stats) {
          stats.connected += 1;
          stats.lastError = "";
        }
      };
      sent.once("socket", (socket) => {
        if (socket.connecting) {
          socket.once(target.secure ? "secureConnect" : "connect", connected);
        } else {
          clearTimeout(timer);
        }
      });
      sent.once("close", () => clearTimeout(timer));
      sent.on("response", (reply) => {
        res.writeHead(reply.statusCode ?? 502, reply.statusMessage, this.#reply(reply, target));
        reply.pipe(res);
        reply.on("error", () => res.destroy());
      });
      sent.on("error", (error) => {
        if (res.destroyed) {
          return;
        }
        // The server had closed the shared connection just before this request.
        if (sent.reusedSocket && !res.headersSent) {
          send(false, true);
          return;
        }
        const reason = this.#failed(ip, target, error);
        this.#fail(res, 502, `${reason}${this.#certificateHint(error, target)}`);
      });
      if (again) {
        sent.end();
      } else {
        req.pipe(sent);
      }
    };
    send(shareable ? this.#agent : false);
  }

  /** What to add when the server's certificate is the problem. */
  #certificateHint(error: Error, { hostname, secure }: Target): string {
    const code = (error as NodeJS.ErrnoException).code ?? "";
    return secure && /CERT|SIGNATURE|ALTNAME|ISSUER/.test(code)
      ? `. The server's certificate for ${hostname} is not valid, so TabDeck did not send your request.`
      : "";
  }

  #reply(reply: IncomingMessage, target: Target): string[] {
    const headers = withoutHeaders(
      reply.rawHeaders,
      // `alt-svc` offers a way around this proxy.
      (name) => HOP_HEADERS.has(name) || (target.secure && name === "alt-svc"),
    );
    // Tabs share Chrome's cache. This keeps one tab's files from another's.
    return this.#tabPatterns(target.hostname).length > 0
      ? [...headers, "Vary", HOST_ROUTE_HEADER]
      : headers;
  }

  /** A WebSocket. */
  #upgrade(req: IncomingMessage, client: Socket, head: Buffer): void {
    client.on("error", () => client.destroy());
    const target = this.#targets.get(client)!;
    const { hostname } = target;
    const token = tokenOf(req);
    const route = this.#route(hostname, token);
    if (route === "refused") {
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    const { ip } = route;
    const stats = ip ? this.#statsOf(ip) : undefined;
    const upstream = this.#open(target, ip, {
      method: req.method,
      path: req.url,
      headers: withoutHeaders(req.rawHeaders, (name) => name === HOST_ROUTE_HEADER),
      agent: false,
    });
    const timer = setTimeout(
      () => upstream.destroy(new Error("timed out")),
      this.#connectTimeoutMs,
    );
    if (stats) {
      stats.routed += 1;
      stats.open += 1;
    }
    client.once("close", () => {
      clearTimeout(timer);
      upstream.destroy();
      if (stats) {
        stats.open -= 1;
      }
    });
    this.#track(
      {
        isCurrent: () => {
          const now = this.#route(hostname, token);
          return now !== "refused" && now.ip === ip;
        },
        close: () => client.destroy(),
      },
      client,
    );
    const answer = (reply: IncomingMessage, headers: readonly string[]) => {
      clearTimeout(timer);
      const lines = [`HTTP/1.1 ${reply.statusCode} ${reply.statusMessage}`];
      for (let index = 0; index + 1 < headers.length; index += 2) {
        lines.push(`${headers[index]}: ${headers[index + 1]}`);
      }
      client.write(`${lines.join("\r\n")}\r\n\r\n`, "latin1");
    };
    upstream.on("upgrade", (reply, socket, rest) => {
      if (stats) {
        stats.connected += 1;
        stats.lastError = "";
      }
      answer(reply, reply.rawHeaders);
      socket.on("error", () => client.destroy());
      socket.once("close", () => client.destroy());
      client.once("close", () => socket.destroy());
      if (rest.length > 0) {
        client.write(rest);
      }
      if (head.length > 0) {
        socket.write(head);
      }
      socket.pipe(client);
      client.pipe(socket);
    });
    // The server said no: pass its answer on, up to the end of the connection.
    upstream.on("response", (reply) => {
      answer(reply, [
        ...withoutHeaders(
          reply.rawHeaders,
          (name) => HOP_HEADERS.has(name) || name === "transfer-encoding",
        ),
        "Connection",
        "close",
      ]);
      reply.pipe(client);
    });
    upstream.on("error", (error) => {
      if (!client.destroyed) {
        this.#failed(ip, target, error);
        client.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
      }
    });
    upstream.end();
  }
}
