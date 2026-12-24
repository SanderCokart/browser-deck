import * as v from "valibot";
import { debugWarn } from "@browser-deck/core/debug";
import {
  formatHostOverrideSummary,
  matchesHostPattern,
  hostnameOf,
  validateHostOverrides,
} from "@browser-deck/deck/features/hosts/model/host-override";
import { formatError } from "@browser-deck/deck/shared/log";
import {
  hostOverrideListSchema,
  type HostCertificates,
  type HostHelperSetup,
  type HostProxyReport,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { HostOverrideGroup, TabHostOverrides } from "@browser-deck/deck/shared/types";
import type { TabRef, TabValues } from "@/features/deck/background/tab-values";
import { HOST_HELPER_RELEASE } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HelperSetupReason } from "../model/helper-setup";
import { buildHostOverridePac } from "../model/pac";
import { chromeProxySetting, type ProxySetting } from "./chrome-proxy";
import type { HelperRoutes, HostHelper, HostHelperState } from "./host-helper";
import { sessionRouteTokens, type RouteTokens } from "./route-tokens";
import { setTabRouteRules, tabRouteRules, type TaggedTab } from "./tab-route-rules";

/** The key Zen Deck uses, so settings mean the same in both. */
const STORAGE_KEY = "globalHostOverrides";
/** Hostnames with a trusted certificate, to offer their removal while the helper is off. */
const TRUSTED_KEY = "hostCertificatesTrusted";
/** Routes of tabs closed for good, for when the user reopens one (Ctrl+Shift+T). */
const CLOSED_KEY = "closedTabHostOverrides";
/** The last ones only; the tabs themselves are forgotten after a while too. */
const CLOSED_MAX = 50;
const closedSchema = v.fallback(
  v.array(v.object({ deckId: v.string(), groups: hostOverrideListSchema })),
  [],
);

const OTHER_EXTENSION =
  "Another extension controls Chrome's proxy, so these routes are not used. Turn that extension off.";
const SWITCHED_OFF =
  "Host overrides are turned off in Settings, so these routes are not used. Turn them on there.";
const NOT_CONTROLLABLE =
  "Chrome's proxy is set by your organisation or a command-line flag, so these routes are not used.";

export interface HostOverrideServiceDeps {
  helper: HostHelper;
  /** What the editor tells the user to do to set the helper up. */
  helperSetup(reason: HelperSetupReason): HostHelperSetup;
  onChanged(): void;
  /** The "Host overrides" switch in Settings. Off keeps the routes and uses none. */
  isEnabled(): Promise<boolean>;
  /** Each Deck tab's own routes, kept while it is unloaded. */
  tabValues: TabValues<HostOverrideGroup[]>;
  proxy?: ProxySetting;
  read?(key: string): Promise<unknown>;
  write?(key: string, value: unknown): Promise<void>;
  tokens?: RouteTokens;
  setRules?: typeof setTabRouteRules;
  setIndicator?(summary: string, everyTab: boolean, tabIds: number[]): Promise<void>;
}

/** Tabs with their own mark, to take it off again. */
let markedTabs: number[] = [];

/** Marks the toolbar button in the tabs a route is on in, or clears it. */
async function setToolbarIndicator(
  summary: string,
  everyTab: boolean,
  tabIds: number[],
): Promise<void> {
  const name = browser.runtime.getManifest().name;
  const text = everyTab ? "⇄" : "";
  const unmarked = markedTabs.filter((tabId) => !tabIds.includes(tabId));
  markedTabs = tabIds;
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color: "#b45309" }),
    browser.action.setTitle({ title: summary ? `Host overrides active\n${summary}` : name }),
    // A tab that closed meanwhile has no button to mark.
    ...tabIds.map((tabId) => browser.action.setBadgeText({ tabId, text: "⇄" }).catch(() => {})),
    ...unmarked.map((tabId) => browser.action.setBadgeText({ tabId, text }).catch(() => {})),
  ]);
}

const enabledOnly = (groups: readonly HostOverrideGroup[]) =>
  groups.filter((group) => group.enabled);
const hostnamesOf = (groups: readonly HostOverrideGroup[]) =>
  groups.flatMap((group) => group.hostnames);

/** Checks a list. Throws with a message for the user when it is invalid. */
function parseGroups(groups: unknown): HostOverrideGroup[] {
  const result = validateHostOverrides(groups);
  if ("error" in result) {
    throw new Error(result.error);
  }
  const local = hostnamesOf(result.groups).find((name) => /(^|\.)localhost$/.test(name));
  if (local) {
    throw new Error(
      `Chrome always connects ${local} to this computer, so it cannot be routed. Remove it.`,
    );
  }
  return result.groups;
}

/** The enabled routes, as the last read of storage has them. */
interface SavedRoutes {
  groups: HostOverrideGroup[];
  /** Tabs with an enabled route of their own, unloaded ones included. */
  tabs: { deckId: string; tabId?: number; groups: HostOverrideGroup[] }[];
}

/**
 * Host overrides in Chrome: groups of hostnames whose traffic goes to a fixed
 * IP instead of where DNS points, for every tab or for one Deck tab.
 *
 * For every tab, a PAC script does plain HTTP inside Chrome. HTTPS needs a
 * tunnel, which an extension cannot run itself, so that goes through the helper
 * in `apps/chrome-host-helper` once it is installed.
 *
 * For one tab the helper is always needed: a PAC script does not see the tab, so
 * session rules put a secret token on that tab's requests, and the helper picks
 * the route by it. What cannot be routed is blocked in that tab only.
 *
 * Storage is the only state that matters: the worker sleeps between messages.
 */
export function createHostOverrideService({
  helper,
  helperSetup,
  onChanged,
  isEnabled,
  tabValues,
  proxy = chromeProxySetting(),
  read = async (key) => (await browser.storage.local.get(key))[key],
  write = (key, value) => browser.storage.local.set({ [key]: value }),
  tokens = sessionRouteTokens(),
  setRules = setTabRouteRules,
  setIndicator = setToolbarIndicator,
}: HostOverrideServiceDeps) {
  let queue: Promise<unknown> = Promise.resolve();
  /** Which open tabs were routed last, to skip the many tab changes that do not matter. */
  let appliedTabs: string | undefined;

  /** One change at a time, so Chrome's proxy always ends on the last saved list. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task);
    queue = next.catch(() => undefined);
    return next;
  }

  async function getOverrides(): Promise<HostOverrideGroup[]> {
    const parsed = v.safeParse(hostOverrideListSchema, await read(STORAGE_KEY));
    return parsed.success ? parsed.output : [];
  }

  /** The routes to use: none while the feature is off. */
  async function savedRoutes(): Promise<SavedRoutes> {
    return (await isEnabled()) ? enabledRoutes() : { groups: [], tabs: [] };
  }

  async function enabledRoutes(): Promise<SavedRoutes> {
    const [groups, rows] = await Promise.all([getOverrides(), tabValues.entries()]);
    return {
      groups: enabledOnly(groups),
      tabs: rows
        .map(({ value, ...row }) => ({ ...row, groups: enabledOnly(value) }))
        .filter((tab) => tab.groups.length > 0),
    };
  }

  /** Every hostname a tab routes, unloaded ones included: opening one then just works. */
  const tabNames = (saved: SavedRoutes) => [
    ...new Set(saved.tabs.flatMap((tab) => hostnamesOf(tab.groups))),
  ];

  async function taggedTabs(saved: SavedRoutes): Promise<TaggedTab[]> {
    const live = saved.tabs.flatMap(({ deckId, tabId, groups }) =>
      tabId === undefined ? [] : [{ deckId, tabId, hostnames: hostnamesOf(groups) }],
    );
    const known = await tokens.of(live.map((tab) => tab.deckId));
    return live.map(({ deckId, ...tab }) => ({ ...tab, token: known[deckId]! }));
  }

  async function rememberTrusted({ installed, unused }: HostCertificates): Promise<void> {
    const trusted = [...installed, ...unused];
    if (JSON.stringify(trusted) !== JSON.stringify((await read(TRUSTED_KEY)) ?? [])) {
      await write(TRUSTED_KEY, trusted);
    }
  }

  /** Brings the helper, Chrome's rules and proxy, and the toolbar in line with what is saved. */
  async function applyRoutes(saved: SavedRoutes): Promise<HostHelperState> {
    const { groups } = saved;
    const names = tabNames(saved);
    const tagged = await taggedTabs(saved);
    const live = saved.tabs.filter((tab) => tab.tabId !== undefined);
    const routes: HelperRoutes | undefined =
      groups.length === 0 && saved.tabs.length === 0
        ? undefined
        : {
            groups,
            tabs: live.map((tab, index) => ({ token: tagged[index]!.token, groups: tab.groups })),
            certificateNames: names,
          };
    // The helper first: a newly routed name then finds its route waiting. Then
    // the rules, so no request of a routed tab reaches the helper unmarked.
    const state = await helper.sync(routes);
    const port = state.kind === "running" ? state.report.port : undefined;
    const certificates = state.kind === "running" ? state.report.certificates : undefined;
    await setRules(
      tabRouteRules(tagged, port === undefined ? "everything" : (certificates?.missing ?? names)),
    );
    await proxy.set(buildHostOverridePac(groups, port, names));
    appliedTabs = JSON.stringify(live);
    if (certificates) {
      await rememberTrusted(certificates);
    }
    const summary = [
      formatHostOverrideSummary(groups),
      ...live.map((tab) => `One tab: ${formatHostOverrideSummary(tab.groups)}`),
    ];
    await setIndicator(
      summary.filter(Boolean).join("\n"),
      groups.length > 0,
      tagged.map((tab) => tab.tabId),
    ).catch((error: unknown) =>
      debugWarn("[chrome-deck] Could not update the host override badge:", formatError(error)),
    );
    return state;
  }

  const applySaved = async () => applyRoutes(await savedRoutes());
  const apply = () => enqueue(applySaved);

  /** Applies again when another tab carries routes than last time. */
  function applyTabChanges(): Promise<void> {
    return enqueue(async () => {
      const saved = await savedRoutes();
      const live = saved.tabs.filter((tab) => tab.tabId !== undefined);
      if (JSON.stringify(live) !== appliedTabs) {
        await applyRoutes(saved);
      }
    });
  }

  async function save(write: () => Promise<void>): Promise<void> {
    await enqueue(async () => {
      await write();
      await applySaved();
    });
    onChanged();
  }

  /** Replaces every group for all tabs. */
  async function setOverrides(groups: unknown): Promise<HostOverrideGroup[]> {
    const parsed = parseGroups(groups);
    await save(() => write(STORAGE_KEY, parsed));
    return parsed;
  }

  /** Replaces every group of one Deck tab, loaded or not. */
  async function setTabOverrides(tab: TabRef, groups: unknown): Promise<HostOverrideGroup[]> {
    const parsed = parseGroups(groups);
    await save(() => tabValues.set(tab, parsed.length > 0 ? parsed : undefined));
    return parsed;
  }

  const getTabOverrides = async (tab: TabRef) => (await tabValues.find(tab)) ?? [];

  /** For a duplicated tab. Only saved: the routes are applied when the copy loads. */
  async function copyTabOverrides(fromDeckId: string, toDeckId: string): Promise<void> {
    const groups = await getTabOverrides(fromDeckId);
    if (groups.length > 0) await tabValues.set(toDeckId, groups);
  }

  async function getAllTabOverrides(): Promise<TabHostOverrides[]> {
    return (await tabValues.entries()).map(({ deckId, tabId, value }) => ({
      ...(tabId === undefined ? { tabId: 0, domId: deckId } : { tabId }),
      groups: value,
    }));
  }

  const readClosed = async () => v.parse(closedSchema, await read(CLOSED_KEY));

  /** Sets a closed tab's routes aside. The tab itself, with its values, is going away. */
  async function keepForReopen(deckId: string): Promise<void> {
    const groups = await getTabOverrides(deckId);
    if (groups.length > 0) {
      const others = (await readClosed()).filter((entry) => entry.deckId !== deckId);
      await write(CLOSED_KEY, [...others, { deckId, groups }].slice(-CLOSED_MAX));
    }
  }

  /** A reopened tab has the id it had before. */
  async function restoreClosed(deckId: string): Promise<void> {
    const closed = await readClosed();
    const entry = closed.find((candidate) => candidate.deckId === deckId);
    if (entry) {
      await tabValues.set(deckId, entry.groups);
      await write(
        CLOSED_KEY,
        closed.filter((candidate) => candidate !== entry),
      );
    }
  }

  /**
   * For a Deck tab about to load: what must happen between its Chrome tab
   * existing and its page loading. Nothing when it has no routes of its own.
   */
  async function beforeTabLoads(deckTabId: string): Promise<(() => Promise<void>) | undefined> {
    await restoreClosed(deckTabId);
    if (!(await isEnabled())) {
      return undefined;
    }
    const own = enabledOnly(await getTabOverrides(deckTabId));
    return own.length > 0 ? applyTabChanges : undefined;
  }

  /** Open tabs whose page is one their own routes cover, by its address now. */
  async function routedPages(urlOf: (tabId: number) => Promise<string>): Promise<number[]> {
    const { tabs } = await savedRoutes();
    const routed = await Promise.all(
      tabs.map(async ({ tabId, groups }) => {
        const hostname = tabId === undefined ? "" : hostnameOf(await urlOf(tabId));
        return hostname &&
          hostnamesOf(groups).some((pattern) => matchesHostPattern(pattern, hostname))
          ? [tabId!]
          : [];
      }),
    );
    return routed.flat();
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
      return `The TabDeck helper stopped, so only http:// routes for all tabs work. ${state.error}`.trim();
    }
    return state.kind === "running" ? state.report.error : undefined;
  }

  /** What the user has to do about the helper, if anything. */
  function setupReason(state: HostHelperState): HelperSetupReason | undefined {
    if (state.kind === "running") {
      return (state.report.release ?? 0) < HOST_HELPER_RELEASE ? "update" : undefined;
    }
    return state.kind === "failed" ? undefined : state.kind;
  }

  async function report(state: HostHelperState): Promise<HostProxyReport> {
    const problem = await findProblem(state);
    const setup = setupReason(state);
    return {
      logPath: "",
      proxies: state.kind === "running" ? state.report.proxies : [],
      decryptsTabRoutes: true,
      ...(problem ? { problem } : {}),
      ...(state.kind === "running" && state.report.certificates
        ? { certificates: state.report.certificates }
        : {}),
      ...(setup ? { helperSetup: helperSetup(setup) } : {}),
    };
  }

  /**
   * How the routes are doing, for the editor. It applies them again, so a helper
   * installed while the editor is open starts working without a restart.
   */
  function getStatus(): Promise<HostProxyReport> {
    return enqueue(async () => {
      const saved = await savedRoutes();
      if (saved.groups.length > 0 || saved.tabs.length > 0) {
        return report(await applyRoutes(saved));
      }
      // The helper is off, but what it had the system trust is still there.
      const trusted = v.safeParse(v.array(v.string()), await read(TRUSTED_KEY));
      const unused = trusted.success ? trusted.output : [];
      const all = await enabledRoutes();
      return {
        logPath: "",
        proxies: [],
        decryptsTabRoutes: true,
        // Reached with the feature on, there are none.
        ...(all.groups.length > 0 || all.tabs.length > 0 ? { problem: SWITCHED_OFF } : {}),
        ...(unused.length > 0
          ? { certificates: { supported: true, installed: [], missing: [], unused } }
          : {}),
      };
    });
  }

  /**
   * Adds certificates for the hostnames tabs route, or removes the unused ones.
   * Not in the queue: it waits for the user to answer Windows, and routes have
   * to keep working meanwhile.
   */
  async function changeCertificates(
    type: "trustCertificates" | "removeCertificates",
  ): Promise<HostProxyReport> {
    await enqueue(async () => {
      const saved = await savedRoutes();
      if (saved.groups.length === 0 && saved.tabs.length === 0) {
        // Start it just for this; `applySaved` below stops it again.
        await helper.sync({ groups: [], tabs: [], certificateNames: [] });
      } else {
        await applyRoutes(saved);
      }
    });
    const answer = await helper.certificates(type);
    if (answer.kind === "running" && answer.report.certificates) {
      await rememberTrusted(answer.report.certificates);
    }
    await apply();
    const error =
      answer.kind === "running"
        ? answer.report.error
        : answer.kind === "failed"
          ? `The TabDeck helper stopped. ${answer.error}`
          : "The TabDeck helper is not running.";
    const status = await getStatus();
    return error ? { ...status, problem: error } : status;
  }

  return {
    getOverrides,
    setOverrides,
    getTabOverrides,
    copyTabOverrides,
    setTabOverrides,
    getAllTabOverrides,
    getStatus,
    changeCertificates,
    apply,
    applyTabChanges,
    beforeTabLoads,
    keepForReopen,
    routedPages,
  };
}

export type HostOverrideService = ReturnType<typeof createHostOverrideService>;
