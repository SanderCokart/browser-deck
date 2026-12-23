import * as v from "valibot";
import { debugWarn } from "@browser-deck/core/debug";
import {
  formatHostOverrideSummary,
  validateHostOverrides,
} from "@browser-deck/deck/features/hosts/model/host-override";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  hostOverrideListSchema,
  type HostProxyReport,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import type { HostRoutesResult } from "@/features/bridge/model/chrome-bridge-messages";
import { buildHostOverridePac } from "../model/pac";
import { chromeProxySetting, type ProxySetting } from "./chrome-proxy";

/** The key Zen Deck uses, so settings mean the same in both. */
const STORAGE_KEY = "globalHostOverrides";

export const TAB_SCOPE_ERROR = "Chrome can only route hostnames for all tabs.";

const NOT_PAIRED =
  'Routes run through the TabDeck MCP server on this computer. Turn on "AI agents (MCP)" in the settings and start the server; until then, routed hosts do not load.';
const NOT_RUNNING =
  "The TabDeck MCP server is not connected. Start it on this computer; if it is not running, routed hosts do not load.";
const OTHER_EXTENSION =
  "Another extension controls Chrome's proxy, so these routes are not used. Turn that extension off.";
const NOT_CONTROLLABLE =
  "Chrome's proxy is set by your organisation or a command-line flag, so these routes are not used.";

export interface HostOverrideServiceDeps {
  /** Gives the enabled groups to the proxy in the local server and returns its state. */
  sendRoutes(groups: HostOverrideGroup[]): Promise<HostRoutesResult>;
  /** Whether the local server is turned on in the settings. */
  isPaired(): Promise<boolean>;
  /** Reopens the connection to the server when it dropped. */
  reconnect(): void;
  onChanged(): void;
  proxy?: ProxySetting;
  read?(): Promise<unknown>;
  write?(groups: HostOverrideGroup[]): Promise<void>;
  setIndicator?(summary: string): Promise<void>;
}

/** Marks the toolbar button while a route is on, or clears it with an empty summary. */
async function setToolbarIndicator(summary: string): Promise<void> {
  const name = browser.runtime.getManifest().name;
  await Promise.all([
    browser.action.setBadgeText({ text: summary ? "⇄" : "" }),
    browser.action.setBadgeBackgroundColor({ color: "#b45309" }),
    browser.action.setTitle({ title: summary ? `Host overrides active\n${summary}` : name }),
  ]);
}

/**
 * Host overrides in Chrome: groups of hostnames whose traffic goes to a fixed
 * IP instead of where DNS points, for every tab. Chrome's PAC script picks the
 * routed names and hands them to a loopback proxy in the chrome-mcp server
 * (`apps/chrome-mcp/src/host-proxy.ts`), which an extension cannot run itself.
 *
 * Storage is the only state: the worker sleeps between messages.
 */
export function createHostOverrideService({
  sendRoutes,
  isPaired,
  reconnect,
  onChanged,
  proxy = chromeProxySetting(),
  read = async () => (await browser.storage.local.get(STORAGE_KEY))[STORAGE_KEY],
  write = (groups) => browser.storage.local.set({ [STORAGE_KEY]: groups }),
  setIndicator = setToolbarIndicator,
}: HostOverrideServiceDeps) {
  let queue: Promise<unknown> = Promise.resolve();

  /** One change at a time, so Chrome's proxy always ends on the last saved list. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task);
    queue = next.catch(() => undefined);
    return next;
  }

  async function getOverrides(): Promise<HostOverrideGroup[]> {
    const parsed = v.safeParse(hostOverrideListSchema, await read());
    return parsed.success ? parsed.output : [];
  }

  async function enabledGroups(): Promise<HostOverrideGroup[]> {
    return (await getOverrides()).filter((group) => group.enabled);
  }

  /** Brings the server, Chrome's proxy and the toolbar in line with the saved list. */
  async function applySaved(): Promise<void> {
    const groups = await enabledGroups();
    // The server first: a newly routed name then finds its route waiting.
    await sendRoutes(groups);
    await proxy.set(buildHostOverridePac(groups));
    await setIndicator(formatHostOverrideSummary(groups)).catch((error: unknown) =>
      debugWarn("[chrome-deck] Could not update the host override badge:", formatError(error)),
    );
  }

  const apply = () => enqueue(applySaved);

  /** Replaces every group. Throws with a message for the user when the list is invalid. */
  async function setOverrides(groups: unknown): Promise<HostOverrideGroup[]> {
    const result = validateHostOverrides(groups);
    if ("error" in result) {
      throw new Error(result.error);
    }
    await enqueue(async () => {
      await write(result.groups);
      await applySaved();
    });
    onChanged();
    return result.groups;
  }

  async function findProblem(sent: HostRoutesResult): Promise<string | undefined> {
    const control = await proxy.control();
    if (control === "controlled_by_other_extensions") {
      return OTHER_EXTENSION;
    }
    if (control === "not_controllable") {
      return NOT_CONTROLLABLE;
    }
    if (sent.ok) {
      return sent.report.error;
    }
    if (!(await isPaired())) {
      return NOT_PAIRED;
    }
    reconnect();
    return sent.error ?? NOT_RUNNING;
  }

  /** The proxy's state for the editor. Sending the routes again is how it is asked. */
  function getStatus(): Promise<HostProxyReport> {
    return enqueue(async () => {
      const groups = await enabledGroups();
      if (groups.length === 0) {
        return { logPath: "", proxies: [] };
      }
      const sent = await sendRoutes(groups);
      const problem = await findProblem(sent);
      return {
        logPath: "",
        proxies: sent.ok ? sent.report.proxies : [],
        ...(problem ? { problem } : {}),
      };
    });
  }

  return { getOverrides, setOverrides, getStatus, apply };
}

export type HostOverrideService = ReturnType<typeof createHostOverrideService>;
