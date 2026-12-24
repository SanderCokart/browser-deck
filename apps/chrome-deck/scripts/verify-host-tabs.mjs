// End-to-end check of host overrides for a single tab: loads Chrome Deck
// unpacked in Chromium and routes one hostname to a different local server in
// each tab, at the same time, over HTTP, HTTPS and WebSockets.
//
//   pnpm verify:host-tabs                 (builds first, then verifies)
//   VERIFY_HEADED=1 pnpm verify:host-tabs  (show the browser window)
//   VERIFY_SKIP_BUILD=1                    (use the last build)
//   VERIFY_SHOTS=<dir>                     (also save screenshots of the editor)
//
// Runs the shipped extension and the helper's own code on every system, but
// changes nothing on this computer. Two things are therefore replaced: the
// extension reaches the helper over HTTP instead of Chrome's native messaging,
// and "the system trusts this certificate" is only pretended, with Chromium's
// certificate checks off. That Windows and Chrome accept the certificate has to
// be checked by hand.

import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const helperDir = path.resolve(appDir, "..", "chrome-host-helper");
const buildPath = path.join(appDir, ".output", "chrome-mv3");
const HOST = "app.verify-hosts.test";
const [IP_A, IP_B, IP_ALL] = ["127.0.0.1", "127.0.0.2", "127.0.0.3"];

if (process.platform === "darwin") {
  console.log("SKIP: macOS has only one loopback address");
  process.exit(0);
}
if (!process.env.VERIFY_SKIP_BUILD) {
  const result = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync(path.join(buildPath, "manifest.json"))) {
  console.error("No build: run without VERIFY_SKIP_BUILD first.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const workDir = mkdtempSync(path.join(tmpdir(), "chrome-deck-verify-host-tabs-"));
const extensionPath = path.join(workDir, "extension");
const failures = [];
const closers = [];
let checkCount = 0;

async function until(fn, label, timeout = 10_000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await fn();
    if (last.ok) return last.value;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(last?.value)}`);
}

async function check(name, fn) {
  checkCount += 1;
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${error instanceof Error ? error.message : String(error)}`);
  }
}

function expect(actual, expected, what) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

/** Every request any server saw, to prove that nothing went to the wrong one. */
const log = [];

/** A web server that answers with its own name, and accepts WebSockets the same way. */
function listen(ip, port = 0, tls) {
  const handler = (req, res) => {
    log.push({ ip, url: req.url, token: req.headers["x-tabdeck-route"] });
    if (req.url.startsWith("/cached.js")) {
      res.setHeader("content-type", "text/javascript");
      res.setHeader("cache-control", "public, max-age=3600");
      res.end(`document.title = ${JSON.stringify(ip)};`);
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(`<title>page</title><p>${ip} ${req.url}</p><input>`);
  };
  const server = tls ? createTlsServer(tls, handler) : createServer(handler);
  server.on("upgrade", (req, socket) => {
    log.push({ ip, url: req.url, token: req.headers["x-tabdeck-route"] });
    const accept = createHash("sha1")
      .update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");
    socket.on("error", () => undefined);
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    socket.write(Buffer.concat([Buffer.from([0x81, ip.length]), Buffer.from(ip)]));
  });
  closers.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, ip, () => resolve(server.address().port));
  });
}

/** The helper's own modules, bundled with a stand-in for the system's trust list. */
async function buildHelper() {
  const { build } = createRequire(path.join(helperDir, "package.json"))("esbuild");
  const outfile = path.join(workDir, "helper.mjs");
  await build({
    absWorkingDir: helperDir,
    stdin: {
      resolveDir: path.join(helperDir, "src"),
      loader: "ts",
      contents: `
        import { createServer } from "node:http";
        import { PassThrough } from "node:stream";
        import { CertificateStore } from "./certificate-store";
        import { readMessages, writeMessage } from "./native-messages";
        import { serve } from "./serve";
        const trusted = new Set();
        const trust = {
          has: async (id) => trusted.has(id),
          add: async (file) => { trusted.add(file.split(/[\\\\/]/).pop().replace(".crt", "")); return true; },
          remove: async (id) => trusted.delete(id),
        };
        const store = new CertificateStore(process.argv[2], trust);
        let session;
        const start = () => {
          const input = new PassThrough(), output = new PassThrough(), waiting = new Map();
          serve(input, output, store, () => {});
          readMessages(output, (report) => waiting.get(report.id)?.(report), () => {});
          return { input, waiting };
        };
        createServer((req, res) => {
          let body = "";
          req.on("data", (chunk) => (body += chunk));
          req.on("end", () => {
            if (req.url === "/disconnect") { session?.input.end(); session = undefined; res.end("{}"); return; }
            const message = JSON.parse(body);
            session ??= start();
            session.waiting.set(message.id, (report) => res.end(JSON.stringify(report)));
            writeMessage(session.input, message);
          });
        }).listen(0, "127.0.0.1", function () { console.log(this.address().port); });
      `,
    },
    ...{ bundle: true, platform: "node", format: "esm", outfile, logLevel: "warning" },
  });
  return outfile;
}

/** Loads the build with the permission granted and the helper reached over HTTP. */
function prepareExtension(helperPort) {
  cpSync(buildPath, extensionPath, { recursive: true });
  const file = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  manifest.permissions.push(...manifest.optional_permissions);
  delete manifest.optional_permissions;
  writeFileSync(file, JSON.stringify(manifest));
  const background = path.join(extensionPath, manifest.background.service_worker);
  const stub = `chrome.runtime.connectNative = () => {
    const listeners = [];
    const send = (to, body) => fetch("http://127.0.0.1:${helperPort}" + to, { method: "POST", body });
    return {
      onMessage: { addListener: (fn) => listeners.push(fn) },
      onDisconnect: { addListener: () => {} },
      postMessage: (message) => void send("/", JSON.stringify(message))
        .then((res) => res.json()).then((report) => listeners.forEach((fn) => fn(report))),
      disconnect: () => void send("/disconnect"),
    };
  };\n`;
  writeFileSync(background, stub + readFileSync(background, "utf8"));
}

let context;
let helper;
try {
  const outfile = await buildHelper();
  // The test servers use a certificate of the same kind as the helper's own.
  const { build } = createRequire(path.join(helperDir, "package.json"))("esbuild");
  const certificateModule = path.join(workDir, "certificate.mjs");
  await build({
    absWorkingDir: helperDir,
    entryPoints: ["src/certificate.ts"],
    ...{ bundle: true, platform: "node", format: "esm", outfile: certificateModule },
  });
  const { createCertificate } = await import(pathToFileURL(certificateModule).href);
  const tls = createCertificate([HOST], 1);
  const ca = path.join(workDir, "servers.pem");
  writeFileSync(ca, tls.cert);

  helper = spawn(process.execPath, [outfile, path.join(workDir, "certificates")], {
    env: { ...process.env, NODE_EXTRA_CA_CERTS: ca },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const helperPort = Number(
    String(await new Promise((resolve) => helper.stdout.once("data", resolve))).trim(),
  );
  prepareExtension(helperPort);

  const port = await listen(IP_A);
  const tlsPort = await listen(IP_A, 0, tls);
  for (const ip of [IP_B, IP_ALL]) {
    await listen(ip, port);
    await listen(ip, tlsPort, tls);
  }
  const http = `http://${HOST}:${port}`;
  const https = `https://${HOST}:${tlsPort}`;

  context = await chromium.launchPersistentContext(path.join(workDir, "profile"), {
    channel: "chromium",
    headless: process.env.VERIFY_HEADED !== "1",
    ignoreHTTPSErrors: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }));
  const origin = `chrome-extension://${new URL(worker.url()).hostname}`;
  const editor = await context.newPage();
  await editor.goto(`${origin}/host-overrides-popup.html`);
  const send = async (message) => {
    const answer = await editor.evaluate(
      async (msg) => globalThis.chrome.runtime.sendMessage(msg),
      message,
    );
    if (answer?.error) throw new Error(answer.error);
    return answer;
  };
  // Off by default; the routes are only used while it is on.
  const feature = (hosts) =>
    editor.evaluate(async (on) => {
      const { displaySettings } = await globalThis.chrome.storage.local.get("displaySettings");
      await globalThis.chrome.storage.local.set({
        displaySettings: { ...displaySettings, hosts: on },
      });
    }, hosts);
  await feature(true);
  const links = () =>
    editor.evaluate(async () => {
      const { deckSession, ...rest } = await globalThis.chrome.storage.session.get(null);
      const session = deckSession ?? Object.values(rest).find((value) => value?.links);
      return session?.links ?? {};
    });
  const group = (ip, enabled = true) => ({
    ...{ id: ip, ip, description: `Server ${ip}`, hostnames: [HOST], enabled },
  });

  /** A tab Deck knows, on a page without routes. */
  const openTab = async (name) => {
    const page = await context.newPage();
    const url = `http://127.0.0.1:${port}/start-${name}`;
    await page.goto(url);
    const tabId = await editor.evaluate(
      async (to) => (await globalThis.chrome.tabs.query({})).find((tab) => tab.url === to)?.id,
      url,
    );
    const deckId = await until(async () => {
      const found = Object.entries(await links()).find(([, link]) => link.chromeTabId === tabId);
      return { ok: found !== undefined, value: found?.[0] };
    }, `the Deck tab of ${name}`);
    return { page, tabId, deckId };
  };
  /** What loading `url` shows, or Chrome's error code. */
  const visit = async (page, url) => {
    try {
      await page.goto(url, { timeout: 8_000 });
      return (await page.locator("body").textContent({ timeout: 2_000 })).trim();
    } catch (error) {
      return /net::(\w+)/.exec(error.message)?.[1] ?? error.message;
    }
  };

  const a = await openTab("a");
  const b = await openTab("b");
  const other = await openTab("other");

  await check("marking a tab's requests adds no permission warning", async () => {
    const [now, before] = await editor.evaluate(async () => {
      const full = globalThis.chrome.runtime.getManifest();
      const permissions = full.permissions.filter((name) => name !== "nativeMessaging");
      const ask = (names) =>
        globalThis.chrome.management.getPermissionWarningsByManifest(
          JSON.stringify({ ...full, permissions: names }),
        );
      return [
        await ask(permissions),
        await ask(permissions.filter((name) => name !== "declarativeNetRequestWithHostAccess")),
      ];
    });
    expect(now, before, "warnings");
  });

  await check("one hostname goes to a different server in each tab, over HTTP", async () => {
    await send({ type: "setHostOverrides", tabId: a.tabId, groups: [group(IP_A)] });
    await send({ type: "setHostOverrides", tabId: b.tabId, groups: [group(IP_B)] });
    const shown = await Promise.all([visit(a.page, `${http}/1`), visit(b.page, `${http}/1`)]);
    expect(shown, [`${IP_A} /1`, `${IP_B} /1`], "pages");
    const answer = await visit(other.page, `${http}/1`);
    if (!answer.includes("Could not connect")) throw new Error(`another tab got: ${answer}`);
  });

  await check("HTTPS is blocked in those tabs until the certificate is trusted", async () => {
    expect(await visit(a.page, `${https}/no`), "ERR_BLOCKED_BY_CLIENT", "page");
    expect(log.filter((entry) => entry.url === "/no").length, 0, "requests");
    await editor.goto(`${origin}/host-overrides-popup.html?tabId=${a.tabId}`);
    await editor.getByText("passwords and login cookies").waitFor({ timeout: 5_000 });
    if (process.env.VERIFY_SHOTS) {
      await editor.screenshot({
        path: path.join(process.env.VERIFY_SHOTS, "certificate.png"),
        fullPage: true,
      });
    }
    await editor.getByRole("button", { name: "Trust certificate…" }).click();
    await editor.getByText(`Trusted, so https:// works: ${HOST}`).waitFor({ timeout: 5_000 });
  });

  await check("the same over HTTPS, with a third server for all other tabs", async () => {
    await send({ type: "setGlobalHostOverrides", groups: [group(IP_ALL)] });
    const pages = [a, b, other].map(({ page }) => visit(page, `${https}/2`));
    expect(await Promise.all(pages), [`${IP_A} /2`, `${IP_B} /2`, `${IP_ALL} /2`], "pages");
  });

  await check("100 mixed requests and a WebSocket in each tab stay in their own", async () => {
    const run = (page) =>
      page.evaluate(async () => {
        const texts = await Promise.all(
          Array.from({ length: 100 }, (_, index) =>
            globalThis
              .fetch(`/many-${index}`, index % 2 ? { method: "POST", body: "x" } : {})
              .then((response) => response.text()),
          ),
        );
        const socket = await new Promise((resolve, reject) => {
          const opened = new globalThis.WebSocket(`wss://${globalThis.location.host}/ws`);
          opened.onmessage = (event) => resolve(event.data);
          opened.onerror = () => reject(new Error("WebSocket failed"));
        });
        return [...new Set([...texts.map((text) => /<p>(\S+)/.exec(text)?.[1]), socket])];
      });
    const seen = await Promise.all([a, b, other].map(({ page }) => run(page)));
    expect(seen, [[IP_A], [IP_B], [IP_ALL]], "servers");
  });

  await check("a file Chrome cached in one tab is not used in another", async () => {
    // Over HTTP: Chrome does not cache what it got with its certificate checks off.
    const title = async (page) => {
      await visit(page, `${http}/3`);
      return page.evaluate(async () => {
        const script = globalThis.document.createElement("script");
        script.src = "/cached.js";
        await new Promise((resolve) => {
          script.onload = resolve;
          globalThis.document.head.append(script);
        });
        return globalThis.document.title;
      });
    };
    expect([await title(a.page), await title(b.page)], [IP_A, IP_B], "titles");
    await title(b.page);
    const count = log.filter((entry) => entry.url === "/cached.js" && entry.ip === IP_B).length;
    if (count > 1) console.log(`     (Chrome asked ${count} times, so this proves less)`);
  });

  await check("no server ever sees the token", async () => {
    expect(log.filter((entry) => entry.token !== undefined).length, 0, "requests with it");
  });

  /** Opens a tab without one again and expects only its own server to be asked. */
  const reopen = async (message) => {
    log.length = 0;
    const opened = context.waitForEvent("page");
    await send(message);
    const page = await opened;
    await until(async () => {
      const value = await page
        .locator("body")
        .textContent()
        .catch(() => "");
      return { ok: value.includes("/reopen"), value };
    }, "the page");
    const servers = log.filter((entry) => entry.url === "/reopen").map((entry) => entry.ip);
    expect(servers, [IP_A], "servers asked");
  };
  const chromeTabGone = () =>
    until(async () => {
      const value = await links();
      return { ok: !(a.deckId in value), value };
    }, "the tab to unload");

  await check(
    "an unloaded tab keeps its route, and its first request already uses it",
    async () => {
      await visit(a.page, `${https}/reopen`);
      await until(async () => {
        const tab = await send({ type: "getTab", tabId: a.tabId });
        return { ok: tab.url === `${https}/reopen`, value: tab.url };
      }, "the address in Deck");
      await send({ type: "sleepTabs", tabIds: [a.tabId] });
      await chromeTabGone();
      const all = await send({ type: "getAllTabHostOverrides" });
      expect(all.find((entry) => entry.domId === a.deckId)?.groups[0]?.ip, IP_A, "saved route");
      await reopen({ type: "switchTab", domId: a.deckId });
    },
  );

  await check("a tab closed for good has its route again when it is reopened", async () => {
    const { chromeTabId } = (await links())[a.deckId];
    await editor.evaluate((id) => globalThis.chrome.tabs.remove(id), chromeTabId);
    await chromeTabGone();
    const window = await editor.evaluate(
      async () => (await globalThis.chrome.windows.getCurrent()).id,
    );
    await reopen({ type: "reopenClosedDeckTab", senderWindowId: window });
  });

  await check("switching the feature off stops every route, and on brings them back", async () => {
    const control = () =>
      editor.evaluate(async () => (await globalThis.chrome.proxy.settings.get({})).levelOfControl);
    const becomes = (expected) =>
      until(async () => {
        const value = await control();
        return { ok: value === expected, value };
      }, expected);
    await feature(false);
    await becomes("controllable_by_this_extension");
    await editor.getByText("turned off in Settings").waitFor({ timeout: 5_000 });
    await feature(true);
    await becomes("controlled_by_this_extension");
  });

  await check("opening the editor again replaces its window", async () => {
    const open = async () => {
      await send({ type: "openHostOverridesPopup" });
      return editor.evaluate(
        async (url) =>
          (await globalThis.chrome.tabs.query({ url, windowType: "popup" })).map(
            (tab) => tab.windowId,
          ),
        `${origin}/host-overrides-popup.html*`,
      );
    };
    const [first, second] = [await open(), await open()];
    expect([first.length, second.length, first[0] === second[0]], [1, 1, false], "windows");
  });

  await check("removing the last routes gives Chrome everything back", async () => {
    await send({ type: "setGlobalHostOverrides", groups: [] });
    await send({ type: "setHostOverrides", deckTabId: a.deckId, groups: [] });
    await send({ type: "setHostOverrides", tabId: b.tabId, groups: [] });
    const left = await editor.evaluate(async () => [
      (await globalThis.chrome.declarativeNetRequest.getSessionRules()).length,
      (await globalThis.chrome.proxy.settings.get({})).levelOfControl,
    ]);
    expect(left, [0, "controllable_by_this_extension"], "rules and proxy");
    await editor.goto(`${origin}/host-overrides-popup.html`);
    await editor.getByRole("button", { name: "Remove certificate…" }).click();
    await until(async () => {
      const files = readdirSync(path.join(workDir, "certificates"));
      return { ok: files.length === 0, value: files };
    }, "the certificate to go");
  });
} catch (error) {
  checkCount += 1;
  failures.push("setup");
  console.log(`FAIL setup\n     ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await context?.close().catch(() => undefined);
  helper?.kill();
  for (const close of closers) close();
  await sleep(300);
  rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log(`\n${checkCount - failures.length}/${checkCount} single-tab override checks passed`);
process.exit(failures.length > 0 ? 1 : 0);
