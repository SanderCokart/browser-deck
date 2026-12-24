// End-to-end check of host overrides: loads Chrome Deck unpacked in Chromium
// and routes hostnames that DNS does not know to local HTTP and HTTPS servers,
// first with Chrome alone, then with the host helper installed by the command
// the editor shows.
//
//   pnpm verify:hosts                 (builds first, then verifies)
//   VERIFY_HEADED=1 pnpm verify:hosts  (show the browser window)
//   VERIFY_CHROMIUM=<path>             (use this browser, not Playwright's own)
//   VERIFY_SHOTS=<dir>                 (also save screenshots of the editor)
//
// The checked copy has `nativeMessaging` as a fixed permission: Chrome's own
// prompt for it cannot be clicked from here. Everything is installed in a
// temporary home folder. The HTTPS check needs `openssl`.

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildPath = path.join(appDir, ".output", "chrome-mv3");
const HOST = "app.verify-hosts.test";

if (!process.env.VERIFY_SKIP_BUILD) {
  const result = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync(path.join(buildPath, "manifest.json"))) {
  console.error("No build: run without VERIFY_SKIP_BUILD first.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const workDir = mkdtempSync(path.join(tmpdir(), "chrome-deck-verify-hosts-"));
const profile = path.join(workDir, "profile");
const extensionPath = path.join(workDir, "extension");
const failures = [];
const closers = [];
let checkCount = 0;

async function until(fn, label, timeout = 15_000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await fn();
    if (last.ok) return last.value;
    await sleep(200);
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

/** A web server that answers with its own name and the Host it was asked for. */
function listen(name, ip, port = 0, tls) {
  const handler = (req, res) => {
    res.setHeader("content-type", "text/html");
    res.end(`<title>${name}</title><p>${name} ${req.headers.host} ${req.url}</p>`);
  };
  const server = tls ? createTlsServer(tls, handler) : createServer(handler);
  closers.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, ip, () => resolve(server.address().port));
  });
}

function selfSigned() {
  const key = path.join(workDir, "key.pem");
  const cert = path.join(workDir, "cert.pem");
  const made = spawnSync("openssl", [
    ...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2"],
    ...["-keyout", key, "-out", cert, "-subj", `/CN=${HOST}`],
  ]);
  return made.status === 0 ? { key: readFileSync(key), cert: readFileSync(cert) } : undefined;
}

/** Loads the build with the permission the user would grant in the editor. */
function prepareExtension() {
  cpSync(buildPath, extensionPath, { recursive: true });
  const file = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  manifest.permissions.push(...manifest.optional_permissions);
  delete manifest.optional_permissions;
  writeFileSync(file, JSON.stringify(manifest));
}

/** Runs the shipped helper file, installing into `workDir` only. */
function runHelper(...args) {
  const file = readdirSync(buildPath).find((name) => name.startsWith("tabdeck-host-helper"));
  const result = spawnSync(
    process.execPath,
    [path.join(buildPath, file), ...args, `--user-data-dir=${profile}`],
    {
      env: { ...process.env, HOME: workDir, XDG_DATA_HOME: path.join(workDir, "data") },
      encoding: "utf8",
    },
  );
  if (result.status !== 0) throw new Error(result.stderr);
}

/** Process ids of the helpers this run installed. */
function helperPids() {
  const found = spawnSync("pgrep", ["-f", `${workDir}.*tabdeck-host-helper.mjs serve`], {
    encoding: "utf8",
  });
  return found.stdout.split("\n").filter(Boolean).map(Number);
}

let context;
try {
  prepareExtension();
  const port = await listen("staging", "127.0.0.1");
  const tls = selfSigned();
  const tlsPort = tls && (await listen("staging-tls", "127.0.0.1", 0, tls));
  const headed = process.env.VERIFY_HEADED === "1";
  context = await chromium.launchPersistentContext(profile, {
    ...(process.env.VERIFY_CHROMIUM
      ? { executablePath: process.env.VERIFY_CHROMIUM }
      : { channel: "chromium" }),
    headless: !headed,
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
  const send = (message) =>
    editor.evaluate(async (msg) => globalThis.chrome.runtime.sendMessage(msg), message);
  const status = () => send({ type: "getHostProxyStatus" });
  // Off by default; the routes are only used while it is on.
  await editor.evaluate(() =>
    globalThis.chrome.storage.local.set({ displaySettings: { hosts: true } }),
  );
  const shot = async (name) => {
    if (process.env.VERIFY_SHOTS) {
      await editor.screenshot({ path: path.join(process.env.VERIFY_SHOTS, `${name}.png`) });
    }
  };
  let page = await context.newPage();
  /** What loading `url` shows, or Chrome's error code. */
  const visit = async (url) => {
    // A fresh tab: an error page still settling would interrupt the next visit.
    const previous = page;
    page = await context.newPage();
    await previous.close();
    try {
      await page.goto(url, { timeout: 8_000 });
      return await page.locator("p").first().textContent({ timeout: 2_000 });
    } catch (error) {
      return /net::(\w+)/.exec(error.message)?.[1] ?? error.message;
    }
  };
  const group = (ip, hostnames = [HOST], enabled = true) => ({
    ...{ id: "g", ip, description: "Staging", hostnames, enabled },
  });
  const setRoutes = async (groups) => {
    const saved = await send({ type: "setGlobalHostOverrides", groups });
    if (saved?.error) throw new Error(saved.error);
  };
  const url = `http://${HOST}:${port}/a?b=c`;

  await check("`proxy` adds no permission warning to the ones users already accepted", async () => {
    const warnings = await editor.evaluate(async () => {
      const full = globalThis.chrome.runtime.getManifest();
      const drop = (...names) => ({
        ...full,
        permissions: full.permissions.filter((name) => !names.includes(name)),
      });
      const manifest = drop("nativeMessaging");
      const without = drop("nativeMessaging", "proxy");
      const ask = (value) =>
        globalThis.chrome.management.getPermissionWarningsByManifest(JSON.stringify(value));
      return [await ask(manifest), await ask(without)];
    });
    expect(warnings[0], warnings[1], "warnings");
  });

  await check("the editor adds a route for all tabs, without offering this tab only", async () => {
    await editor.getByText("Add route").click();
    await editor.getByLabel("Hostname").fill(HOST);
    await editor.getByLabel("IP address").fill("127.0.0.1");
    await editor.getByLabel("Label").fill("Staging");
    expect(await editor.getByText("Only this tab").count(), 0, "scope switches");
    await editor.getByRole("button", { name: "Add", exact: true }).click();
    const saved = await until(async () => {
      const value = await send({ type: "getGlobalHostOverrides" });
      return { ok: value.length === 1, value };
    }, "the saved route");
    expect({ ...saved[0], id: "g" }, group("127.0.0.1"), "saved group");
  });

  await check("HTTP works with Chrome alone, on the original address", async () => {
    // As its "proxy", the server is asked for the whole address.
    expect(await visit(url), `staging ${HOST}:${port} ${url}`, "page");
    expect(page.url(), url, "address");
    expect((await status()).helperSetup?.outdated, false, "setup offered");
    await editor.getByText("HTTP only").waitFor({ timeout: 5_000 });
    await shot("http-only");
  });

  if (tls) {
    await check("HTTPS fails closed until the helper is installed", async () => {
      expect(await visit(`https://${HOST}:${tlsPort}/`), "ERR_PROXY_CONNECTION_FAILED", "page");
    });
  }

  await check("the shown command installs the helper, and the editor picks it up", async () => {
    const { command, downloadUrl } = (await status()).helperSetup;
    const [verb, id] = command.split(" ").slice(-2);
    expect([verb, `chrome-extension://${id}`], ["install", origin], "command");
    const shipped = await editor.evaluate(
      async (from) => (await globalThis.fetch(from)).status,
      downloadUrl,
    );
    expect(shipped, 200, "download");
    runHelper(verb, id);
    await editor.getByText("Proxy running").waitFor({ timeout: 10_000 });
    expect(await visit(url), `staging ${HOST}:${port} /a?b=c`, "page");
    await shot("running");
  });

  if (tls) {
    await check("HTTPS goes through a tunnel with the original hostname", async () => {
      const text = await visit(`https://${HOST}:${tlsPort}/`);
      expect(text, `staging-tls ${HOST}:${tlsPort} /`, "page");
      expect(new URL(page.url()).hostname, HOST, "address");
    });
  } else {
    console.log("SKIP HTTPS: openssl was not found");
  }

  await check("hosts the page contacted are listed", async () => {
    const tabId = await editor.evaluate(
      async (host) =>
        (await globalThis.chrome.tabs.query({})).find((tab) => tab.url?.includes(host))?.id,
      HOST,
    );
    const seen = await send({ type: "getSeenHosts", tabId });
    expect(
      seen.map((entry) => entry.hostname),
      [HOST],
      "seen hosts",
    );
  });

  await check("other hosts still load directly", async () => {
    // The proxy would refuse this name; only a direct request reaches the server.
    expect(await visit(`http://127.0.0.1:${port}/`), `staging 127.0.0.1:${port} /`, "page");
    expect(await visit(`http://other.verify-hosts.test/`), "ERR_NAME_NOT_RESOLVED", "page");
  });

  if (process.platform === "darwin") {
    console.log("SKIP new IP: macOS has only one loopback address");
  } else {
    await check("a new IP applies at once, on connections Chrome kept open too", async () => {
      await listen("production", "127.0.0.2", port);
      if (tls) await listen("production-tls", "127.0.0.2", tlsPort, tls);
      await setRoutes([group("127.0.0.2")]);
      expect(await visit(url), `production ${HOST}:${port} /a?b=c`, "page");
      if (tls) {
        const text = await visit(`https://${HOST}:${tlsPort}/`);
        expect(text, `production-tls ${HOST}:${tlsPort} /`, "HTTPS page");
      }
    });
  }

  await check("a helper that dies is started again without the editor", async () => {
    await editor.goto("about:blank");
    const [pid] = helperPids();
    process.kill(pid, "SIGKILL");
    await until(async () => {
      const pids = helperPids();
      return { ok: pids.length === 1 && pids[0] !== pid, value: pids };
    }, "a new helper");
    await until(async () => {
      const value = await visit(tls ? `https://${HOST}:${tlsPort}/` : url);
      return { ok: value.includes(HOST), value };
    }, "the page through it");
    await editor.goto(`${origin}/host-overrides-popup.html`);
  });

  await check(
    "turning the group off gives Chrome its proxy back and stops the helper",
    async () => {
      const control = () =>
        editor.evaluate(
          async () => (await globalThis.chrome.proxy.settings.get({})).levelOfControl,
        );
      const badge = () => editor.evaluate(() => globalThis.chrome.action.getBadgeText({}));
      expect([await control(), await badge()], ["controlled_by_this_extension", "⇄"], "while on");
      await setRoutes([group("127.0.0.1", [HOST], false)]);
      expect([await control(), await badge()], ["controllable_by_this_extension", ""], "when off");
      expect(await visit(url), "ERR_NAME_NOT_RESOLVED", "page");
      await until(
        async () => ({ ok: helperPids().length === 0, value: helperPids() }),
        "no helper",
      );
    },
  );

  await check("quitting Chrome stops the helper", async () => {
    await setRoutes([group("127.0.0.1")]);
    expect(helperPids().length, 1, "helpers while on");
    await context.close();
    await until(async () => ({ ok: helperPids().length === 0, value: helperPids() }), "no helper");
  });
} catch (error) {
  checkCount += 1;
  failures.push("setup");
  console.log(`FAIL setup\n     ${error instanceof Error ? error.stack : String(error)}`);
} finally {
  await context?.close().catch(() => undefined);
  for (const close of closers) close();
  rmSync(workDir, { recursive: true, force: true });
}

console.log(`\n${checkCount - failures.length}/${checkCount} host override checks passed`);
process.exit(failures.length > 0 ? 1 : 0);
