import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleDeckRequest, NOT_HANDLED } from "./ui-requests";
import { essential, folder, model, normal, pinned, run, space } from "../model/test-helpers";
import type { DeckEvent } from "../model/reducer";

const reload = vi.fn(async (_chromeTabId: number) => undefined);
const duplicate = vi.fn(async (_chromeTabId: number) => undefined);

beforeEach(() => {
  reload.mockClear();
  duplicate.mockClear();
  Object.assign(globalThis, {
    browser: {
      runtime: { id: "test-extension" },
      tabs: { reload, duplicate },
    },
  });
});

function deps(current: ReturnType<typeof model>) {
  const dispatched: DeckEvent[] = [];
  return {
    dispatched,
    deps: {
      read: async () => current,
      dispatch: async (event: DeckEvent) => {
        dispatched.push(event);
      },
      compose: async (tabs: unknown) => ({ tabs }) as never,
      newTabIn: async () => undefined,
    },
  };
}

describe("handleDeckRequest reload/unload by Deck id", () => {
  it("reloads a Deck tab live in another window by its Chrome id, loads an unloaded one", async () => {
    const current = model({
      tabs: [essential("e"), normal("u", "s1")],
      links: { e: 55 },
      linkWindows: { e: 2 },
    });
    const { dispatched, deps: d } = deps(current);
    const result = await handleDeckRequest(
      { type: "reloadTabs", tabIds: [], deckTabIds: ["e", "u"] },
      1,
      d,
    );
    expect(result).toBeUndefined();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(55);
    expect(dispatched).toEqual([{ type: "load", deckTabIds: ["u"], windowId: 1 }]);
  });

  it("plain Chrome-id reloads stay on the Chrome path", async () => {
    const { deps: d } = deps(model());
    expect(await handleDeckRequest({ type: "reloadTabs", tabIds: [7] }, 1, d)).toBe(NOT_HANDLED);
  });

  it("unloads Deck tabs named by Deck id, wherever they are live", async () => {
    const current = model({
      tabs: [essential("e")],
      links: { e: 55 },
      linkWindows: { e: 2 },
    });
    const { dispatched, deps: d } = deps(current);
    const result = await handleDeckRequest(
      { type: "sleepTabs", tabIds: [], deckTabIds: ["e", "gone"] },
      1,
      d,
    );
    expect(result).toBeUndefined();
    expect(dispatched).toEqual([{ type: "unload", deckTabIds: ["e"] }]);
  });
});

describe("handleDeckRequest duplicate", () => {
  const current = model({ tabs: [essential("e"), normal("a", "s1")], links: { a: 7 } });

  it("opens the copy of one tab, whichever id names it", async () => {
    const { dispatched, deps: d } = deps(current);
    await handleDeckRequest({ type: "duplicateTabs", tabIds: [7] }, 1, d);
    await handleDeckRequest({ type: "duplicateTabs", tabIds: [], deckTabIds: ["e"] }, 1, d);
    expect(dispatched).toEqual([
      { type: "duplicate", deckTabIds: ["a"], windowId: 1, open: true },
      { type: "duplicate", deckTabIds: ["e"], windowId: 1, open: true },
    ]);
  });

  it("copies several in list order in the background, and leaves Chrome's own tabs to Chrome", async () => {
    const { dispatched, deps: d } = deps(current);
    await handleDeckRequest(
      { type: "duplicateTabs", tabIds: [7, 99], deckTabIds: ["e", "gone"] },
      1,
      d,
    );
    expect(dispatched).toEqual([
      { type: "duplicate", deckTabIds: ["e", "a"], windowId: 1, open: false },
    ]);
    expect(duplicate.mock.calls).toEqual([[99]]);
  });
});

describe("handleDeckRequest snapshot vs sidebar tabs", () => {
  const current = model({
    spaces: [space("s1"), space("s2")],
    tabs: [normal("here", "s1"), normal("there", "s2")],
    links: { here: 10 },
    windows: { 1: "s1" },
    active: { 1: 10 },
  });

  it("getTabs lists this space; getSnapshot lists every space", async () => {
    const { deps: d } = deps(current);
    const sidebar = (await handleDeckRequest({ type: "getTabs" }, 1, d)) as { domId?: string }[];
    const snapshot = (await handleDeckRequest({ type: "getSnapshot" }, 1, d)) as {
      tabs: { domId?: string; workspaceId?: string }[];
    };
    expect(sidebar.map((row) => row.domId)).toEqual(["here"]);
    expect(snapshot.tabs.map((row) => row.domId)).toEqual(["here", "there"]);
    expect(snapshot.tabs.find((row) => row.domId === "there")?.workspaceId).toBe("s2");
  });

  it("getTab finds a tab that lives in another space", async () => {
    const { deps: d } = deps(current);
    const row = (await handleDeckRequest({ type: "getTab", deckTabId: "there" }, 1, d)) as {
      domId?: string;
    };
    expect(row.domId).toBe("there");
  });
});

describe("handleDeckRequest for >group and >space", () => {
  /** A Deck that runs the events. */
  function live() {
    let current = model({
      spaces: [space("s1"), space("s2", "Other")],
      folders: [folder("f", "s2", "Work")],
      tabs: [normal("a", "s1"), pinned("b", "s2"), normal("c", "s2"), essential("e")],
    });
    const { deps: base } = deps(current);
    return {
      state: () => current.state,
      deps: {
        ...base,
        read: async () => current,
        dispatch: async (event: DeckEvent) => {
          current = run(current, [event]).model;
        },
      },
    };
  }
  const all = { tabIds: [], deckTabIds: ["a", "b", "c", "e"] };

  it("groups per space, in the folder of that name when there is one", async () => {
    const deck = live();
    await handleDeckRequest({ type: "groupTabs", ...all, name: "work" }, 1, deck.deps);
    const { folders, tabs } = deck.state();
    expect(folders.map((row) => [row.spaceId, row.name, row.pinned])).toEqual([
      ["s2", "Work", true],
      ["s1", "work", false],
    ]);
    const made = folders[1]!.id;
    expect(tabs.map((tab) => [tab.id, tab.folderId])).toEqual(
      expect.arrayContaining([
        ["a", made],
        ["b", "f"],
        ["c", "f"],
        ["e", undefined],
      ]),
    );
  });

  it("moves to the space of that name, or makes it without going there", async () => {
    const deck = live();
    const move = (name: string, ...deckTabIds: string[]) =>
      handleDeckRequest(
        { type: "moveTabsToNamedSpace", tabIds: [], deckTabIds, name },
        1,
        deck.deps,
      );
    const spaceOf = (id: string) => deck.state().tabs.find((tab) => tab.id === id)?.spaceId;
    await move("other", "a");
    expect(spaceOf("a")).toBe("s2");
    await move("Voyage", "a", "b");
    const made = deck.state().spaces.find((row) => row.name === "Voyage")!;
    expect([spaceOf("a"), spaceOf("b"), spaceOf("c")]).toEqual([made.id, made.id, "s2"]);
    expect((await deck.deps.read()).session.windows["1"]?.spaceId).toBe("s1");
  });
});
