/**
 * The browser-start wiring in `register.ts`: the real listeners, adapter and
 * reducer against a stubbed `browser`. What the reset does to the model is
 * covered in `reducer.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECK_STATE_KEY, type DeckState } from "../model/schema";
import { model, normal, pinned } from "../model/test-helpers";

const PIN_HOME = "https://x.test/p";
const PIN_LAST = "https://elsewhere.test/";
const NEWS = "https://news.test/";

function area(data: Record<string, unknown> = {}) {
  return {
    get: async (key: string) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, structuredClone(items));
    },
    getKeys: async () => Object.keys(data),
  };
}

/** Chrome just started and restored a browsed-away pin (100) and a normal tab (200). */
function restoredChrome() {
  const { state } = model({
    tabs: [pinned("p", "s1", 0, { url: PIN_LAST }), normal("n", "s1", 0, NEWS)],
  });
  const tabs = [
    { id: 100, windowId: 1, url: PIN_LAST, title: "Elsewhere", active: false },
    { id: 200, windowId: 1, url: NEWS, title: "News", active: true },
  ];
  const startup: (() => void)[] = [];
  const event = () => ({ addListener: vi.fn() });
  const update = vi.fn(async (id: number, { url }: { url?: string }) => {
    const tab = tabs.find((candidate) => candidate.id === id);
    if (tab && url) tab.url = url;
  });
  vi.stubGlobal("browser", {
    // `storage.session` is empty: Chrome clears it when it quits.
    storage: { local: area({ [DECK_STATE_KEY]: state }), session: area() },
    runtime: { onStartup: { addListener: (listener: () => void) => startup.push(listener) } },
    tabs: {
      update,
      onCreated: event(),
      onUpdated: event(),
      onActivated: event(),
      onRemoved: event(),
      onReplaced: event(),
      onAttached: event(),
    },
    webNavigation: {
      onCreatedNavigationTarget: event(),
      onCommitted: event(),
      onHistoryStateUpdated: event(),
      onReferenceFragmentUpdated: event(),
    },
    windows: {
      getAll: async () => [{ id: 1, focused: true, incognito: false, tabs: structuredClone(tabs) }],
      onCreated: event(),
      onRemoved: event(),
      onFocusChanged: event(),
    },
  });
  return { tabs, update, fireStartup: () => startup.forEach((listener) => listener()) };
}

function deckUrls(state: DeckState) {
  return Object.fromEntries(state.tabs.map((tab) => [tab.id, tab.url]));
}

describe("browser start", () => {
  // `register.ts` keeps its adapter and queue in module variables.
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("sends a restored pin back to its pinned URL and leaves a normal tab alone", async () => {
    const chrome = restoredChrome();
    const { registerDeckState, deckRead } = await import("./register");
    registerDeckState();
    chrome.fireStartup();
    const { state, session } = await deckRead();

    expect(chrome.update.mock.calls).toEqual([[100, { url: PIN_HOME }]]);
    expect(chrome.tabs.map((tab) => tab.url)).toEqual([PIN_HOME, NEWS]);
    expect(deckUrls(state)).toEqual({ p: PIN_HOME, n: NEWS });
    // Both restored tabs found their own row, so nothing was duplicated.
    expect(session.links).toEqual({
      p: { chromeTabId: 100, windowId: 1 },
      n: { chromeTabId: 200, windowId: 1 },
    });
  });

  it("keeps the page a pin is on when the worker starts without a browser start", async () => {
    const chrome = restoredChrome();
    const { registerDeckState, deckRead } = await import("./register");
    registerDeckState();
    const { state } = await deckRead();

    expect(chrome.update).not.toHaveBeenCalled();
    expect(deckUrls(state)).toEqual({ p: PIN_LAST, n: NEWS });
  });
});
