import { describe, expect, it } from "vitest";
import { folder, ids, model, normal, pinned, run } from "./test-helpers";
import type { DeckEvent } from "./reducer";

const split = (deckTabId: string, withId: string, side: "left" | "right"): DeckEvent => ({
  ...{ type: "split", windowId: 1 },
  ...{ deckTabId, withId, side },
});

describe("split view", () => {
  it("puts the dragged tab on its side of the other, in that one's list, on screen", () => {
    const start = model({
      folders: [folder("f", "s1")],
      tabs: [{ ...pinned("p", "s1"), folderId: "f" }, normal("a", "s1"), normal("b", "s1")],
      links: { p: 1, a: 2, b: 3 },
    });
    const right = run(start, [split("b", "a", "right")]);
    expect(right.model.state.splits).toEqual([["a", "b"]]);
    expect(right.effects).toEqual([
      { kind: "activateTab", chromeTabId: 3, windowId: 1 },
      { kind: "splitTabs", deckTabIds: ["a", "b"] },
    ]);
    const intoFolder = run(start, [split("b", "p", "left")]).model.state;
    expect(intoFolder.splits).toEqual([["b", "p"]]);
    expect(ids(intoFolder.tabs)).toEqual(["b", "p", "a"]);
    expect(intoFolder.tabs[0]).toMatchObject({ kind: "pinned", folderId: "f" });
  });

  it("refuses an essential, itself, and a tab that is split already", () => {
    const tabs = [normal("a", "s1"), normal("b", "s1"), normal("c", "s1")];
    const { state } = run(model({ tabs }), [
      split("a", "a", "left"),
      split("a", "b", "left"),
      split("c", "a", "left"),
    ]).model;
    expect(state.splits).toEqual([["a", "b"]]);
  });

  it("brings both halves on screen again, loading one that is not", () => {
    const tabs = [normal("a", "s1"), normal("b", "s1"), normal("c", "s1")];
    const start = run(model({ tabs, links: { a: 1, b: 2, c: 3 } }), [
      split("a", "b", "left"),
      { type: "unload", deckTabIds: ["b"] },
    ]).model;
    expect(start.state.splits).toEqual([["a", "b"]]);
    const { effects } = run(start, [{ type: "open", deckTabId: "a", windowId: 1 }]);
    expect(effects.map((effect) => effect.kind)).toEqual(["activateTab", "createTab", "splitTabs"]);
  });

  it("closing one half leaves the other on screen by itself", () => {
    const tabs = [normal("a", "s1"), normal("b", "s1"), normal("c", "s1", 9)];
    const start = run(model({ tabs, links: { a: 1, b: 2 }, active: { 1: 1 } }), [
      split("a", "b", "left"),
    ]).model;
    const closed = run(start, [
      { type: "closeOrUnload", deckTabId: "a", windowId: 1, active: true },
    ]);
    expect(closed.effects).toContainEqual({ kind: "activateTab", chromeTabId: 2, windowId: 1 });
    expect(closed.effects.some((effect) => effect.kind === "createTab")).toBe(false);
    expect(closed.model.state.splits).toBeUndefined();
  });

  it("ends, in Chrome too, when one half is moved away; both together stay split", () => {
    const start = run(
      model({
        folders: [folder("f", "s1")],
        tabs: [pinned("a", "s1"), pinned("b", "s1"), pinned("c", "s1")],
        links: { a: 1, b: 2 },
      }),
      [split("a", "b", "left")],
    ).model;
    const into = (deckTabIds: string[]): DeckEvent => ({
      ...{ type: "place", spaceId: "s1", section: "pinned", parentId: "f" },
      item: { deckTabIds },
    });
    expect(run(start, [into(["a", "b"])]).model.state.splits).toEqual([["a", "b"]]);
    const apart = run(start, [into(["a"])]);
    expect(apart.model.state.splits).toBeUndefined();
    expect(apart.effects).toEqual([{ kind: "unsplitTabs", chromeTabIds: [1, 2] }]);
  });

  it("one half put elsewhere in the same list comes out, or pairs up with another tab", () => {
    const tabs = ["a", "b", "c"].map((id) => normal(id, "s1"));
    const start = run(model({ tabs, links: { a: 1, b: 2, c: 3 } }), [split("a", "b", "left")]);
    const out = run(start.model, [
      {
        ...{ type: "place", spaceId: "s1", section: "normal" },
        item: { deckTabIds: ["a"] },
      },
    ]);
    expect(out.model.state.splits).toBeUndefined();
    expect(ids(out.model.state.tabs)).toEqual(["b", "c", "a"]);
    expect(out.effects).toEqual([{ kind: "unsplitTabs", chromeTabIds: [1, 2] }]);
    expect(run(start.model, [split("a", "c", "right")]).model.state.splits).toEqual([["c", "a"]]);
  });

  it("nothing gets in between", () => {
    const tabs = [normal("a", "s1"), normal("b", "s1"), normal("c", "s1")];
    const { state } = run(model({ tabs }), [
      split("a", "b", "left"),
      {
        ...{ type: "place", spaceId: "s1", section: "normal", beforeId: "b" },
        item: { deckTabIds: ["c"] },
      },
    ]).model;
    expect(ids(state.tabs)).toEqual(["a", "b", "c"]);
  });

  it("follows splits made and undone in Chrome, but not one that only lost a tab", () => {
    const tabs = [normal("a", "s1"), normal("x", "s1"), normal("b", "s1")];
    const chrome = (tabIds: number[], pairs: [number, number][], ended?: number): DeckEvent => ({
      ...{ type: "chromeSplits", windowId: 1, tabIds, pairs },
      ...(ended != null ? { ended } : {}),
    });
    const made = run(model({ tabs, links: { a: 1, b: 2, x: 3 } }), [chrome([1, 2, 3], [[1, 2]])]);
    expect(made.model.state.splits).toEqual([["a", "b"]]);
    expect(ids(made.model.state.tabs)).toEqual(["a", "b", "x"]);
    const after = (event: DeckEvent) => run(made.model, [event]).model.state.splits;
    // After a restart Chrome may not have it yet.
    expect(after(chrome([1, 2, 3], []))).toEqual([["a", "b"]]);
    expect(after(chrome([1, 3], [], 1))).toEqual([["a", "b"]]);
    expect(after(chrome([1, 2, 3], [], 3))).toEqual([["a", "b"]]);
    expect(after(chrome([1, 2, 3], [], 1))).toBeUndefined();
  });
});
