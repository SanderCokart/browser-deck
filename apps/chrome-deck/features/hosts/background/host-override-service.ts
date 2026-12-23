import * as v from "valibot";
import { debugWarn } from "@browser-deck/core/debug";
import {
  formatHostOverrideSummary,
  validateHostOverrides,
} from "@browser-deck/deck/features/hosts/model/host-override";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  hostOverrideListSchema,
  type HostHelperSetup,
  type HostProxyReport,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import { buildHostOverridePac } from "../model/pac";
import { chromeProxySetting, type ProxySetting } from "./chrome-proxy";
import type { HostHelper, HostHelperState } from "./host-helper";

/** The key Zen Deck uses, so settings mean the same in both. */
const STORAGE_KEY = "globalHostOverrides";

export const TAB_SCOPE_ERROR = "Chrome can only route hostnames for all tabs.";

const OTHER_EXTENSION =
  "Another extension controls Chrome's proxy, so these routes are not used. Turn that extension off.";
const NOT_CONTROLLABLE =
  "Chrome's proxy is set by your organisation or a command-line flag, so these routes are not used.";

export interface HostOverrideServiceDeps {
  helper: HostHelper;
  /** What the editor tells the user to do to set the helper up. */
  helperSetup(reason: "missing" | "outdated" | "restart"): HostHelperSetup;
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
 * IP instead of where DNS points, for every tab. A PAC script does plain HTTP
 * inside Chrome. HTTPS needs a tunnel, which an extension cannot run itself, so
 * that goes through the helper in `apps/chrome-host-helper` once it is installed.
 *
 * Storage is the only state: the worker sleeps between messages.
 */
export function createHostOverrideService({
  helper,
  helperSetup,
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

  /** Brings the helper, Chrome's proxy and the toolbar in line with the saved list. */
  async function applySaved(): Promise<HostHelperState> {
    const groups = await enabledGroups();
    // The helper first: a newly routed name then finds its route waiting.
    const state = await helper.sync(groups);
    await proxy.set(
      buildHostOverridePac(groups, state.kind === "running" ? state.report.port : undefined),
    );
    await setIndicator(formatHostOverrideSummary(groups)).catch((error: unknown) =>
      debugWarn("[chrome-deck] Could not update the host override badge:", formatError(error)),
    );
    return state;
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

  async function findProblem(state: HostHelperState): Promise<string | undefined> {
    const control = await proxy.control();
    if (control === "controlled_by_other_extensions") {
      return OTHER_EXTENSION;
    }
    if (control === "not_controllable") {
      return NOT_CONTROLLABLE;
    }
    if (state.kind === "failed") {
      return `The TabDeck helper stopped, so only http:// addresses are routed. ${state.error}`.trim();
    }
    return state.kind === "running" ? state.report.error : undefined;
  }

  /**
   * How the routes are doing, for the editor. It applies them again, so a helper
   * installed while the editor is open starts working without a restart.
   */
  function getStatus(): Promise<HostProxyReport> {
    return enqueue(async () => {
      if ((await enabledGroups()).length === 0) {
        return { logPath: "", proxies: [] };
      }
      const state = await applySaved();
      const problem = await findProblem(state);
      return {
        logPath: "",
        proxies: state.kind === "running" ? state.report.proxies : [],
        ...(problem ? { problem } : {}),
        ...(state.kind === "running" || state.kind === "failed"
          ? {}
          : { helperSetup: helperSetup(state.kind) }),
      };
    });
  }

  return { getOverrides, setOverrides, getStatus, apply };
}

export type HostOverrideService = ReturnType<typeof createHostOverrideService>;
