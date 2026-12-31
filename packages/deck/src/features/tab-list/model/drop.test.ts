import { describe, expect, it } from "vitest";
import {
  dropMark,
  dropPlan,
  dropRequests,
  essentialColumns,
  MAX_ESSENTIALS,
  type DropSections,
} from "./drop";

const rows = (...ids: string[]) => ids.map((domId) => ({ domId }));
const list = (parts: Partial<DropSections>): DropSections => ({
  essentials: [],
  pinned: [],
  pinnedFolders: [],
  normalFolders: [],
  normal: [],
  ...parts,
});
const sections = list({
  essentials: rows("e"),
  pinned: rows("p1", "p2"),
  pinnedFolders: [{ folder: { id: "f1" }, tabs: rows("pf") }],
  normalFolders: [{ folder: { id: "g1" }, tabs: [] }],
  normal: rows("n1", "n2"),
});

describe("dropPlan", () => {
  it("dropping a normal tab on a pin pins it just above that pin", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n2" }, { kind: "before", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n2", "p2"],
      normal: ["n1"],
    });
  });

  it("dropping a pin on the divider makes it the first normal tab", () => {
    expect(dropPlan(sections, { kind: "tab", id: "p1" }, { kind: "normalStart" })).toEqual({
      kind: "arrange",
      pinned: ["p2"],
      normal: ["p1", "n1", "n2"],
    });
  });

  it("reorders within the normal tabs", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n2" }, { kind: "before", id: "n1" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2"],
      normal: ["n2", "n1"],
    });
  });

  it("a folder header moves the tab into that folder", () => {
    expect(
      dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "folder", folderId: "f1" }),
    ).toEqual({ kind: "folder", folderId: "f1", ids: ["n1"] });
  });

  it("a row inside a folder takes the tab above or below it, in that folder", () => {
    const folder = list({
      pinnedFolders: [
        {
          folder: { id: "f" },
          tabs: [...rows("a", "b", "c"), { domId: "s", folderId: "sub" }],
        },
      ],
      normal: rows("n"),
    });
    const drop = (id: string, kind: "before" | "after", onto: string) =>
      dropPlan(folder, { kind: "tab", id }, { kind, id: onto });
    const inF = { kind: "inFolder", folderId: "f", pinned: true };
    expect(drop("c", "before", "a")).toEqual({ ...inF, ids: ["c"], beforeId: "a" });
    expect(drop("a", "after", "b")).toEqual({ ...inF, ids: ["a"], beforeId: "c" });
    expect(drop("n", "after", "c")).toEqual({ ...inF, ids: ["n"] });
    // Never before itself.
    expect(drop("b", "after", "a")).toEqual({ ...inF, ids: ["b"], beforeId: "c" });
    // A sub-folder's tab takes it into the sub-folder.
    expect(drop("a", "before", "s")).toEqual({
      ...inF,
      folderId: "sub",
      ids: ["a"],
      beforeId: "s",
    });
    expect(dropRequests(drop("c", "before", "a")!)).toEqual([
      {
        type: "placeDeckItems",
        item: { ids: ["c"] },
        pinned: true,
        parentId: "f",
        beforeId: "a",
      },
    ]);
    expect(dropMark(folder, { kind: "tab", id: "c" }, { kind: "before", id: "a" })).toEqual({
      ...{ at: "row", id: "a", edge: "before" },
    });
  });

  it("a folder pin dropped in the pinned space leaves its folder", () => {
    expect(dropPlan(sections, { kind: "tab", id: "pf" }, { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2", "pf"],
      normal: ["n1", "n2"],
    });
  });

  it("a drop on itself does nothing", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "before", id: "n1" })).toBeNull();
  });
});

describe("dropping on a row's lower half", () => {
  it("puts the top pin below the other pin, still pinned", () => {
    expect(dropPlan(sections, { kind: "tab", id: "p1" }, { kind: "after", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p2", "p1"],
      normal: ["n1", "n2"],
    });
  });

  it("puts a normal tab after the last normal tab", () => {
    expect(dropPlan(sections, { kind: "tab", id: "n1" }, { kind: "after", id: "n2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2"],
      normal: ["n2", "n1"],
    });
  });
});

describe("essentials", () => {
  const withEssentials = () =>
    list({ essentials: rows("e1", "e2"), pinned: rows("p1"), normal: rows("n1") });

  it("a tab dropped on the essentials row becomes the last essential", () => {
    expect(dropPlan(withEssentials(), { kind: "tab", id: "n1" }, { kind: "essentials" })).toEqual({
      kind: "essential",
      ids: ["n1"],
    });
  });

  it("dropped on an essential, it goes before it; essentials reorder the same way", () => {
    expect(
      dropPlan(withEssentials(), { kind: "tab", id: "p1" }, { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["p1"], beforeId: "e1" });
    expect(
      dropPlan(withEssentials(), { kind: "tab", id: "e2" }, { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["e2"], beforeId: "e1" });
  });

  it("an essential dragged into the pins becomes a pin there", () => {
    expect(dropPlan(withEssentials(), { kind: "tab", id: "e1" }, { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "e1"],
      normal: ["n1"],
    });
  });
});

describe("dragging a picked block", () => {
  const block = (id: string, ids: string[]) => ({ kind: "tab" as const, id, ids });

  it("dropped below the divider, every picked tab unpins together, in pick order", () => {
    expect(dropPlan(sections, block("p2", ["p1", "p2"]), { kind: "normalEnd" })).toEqual({
      kind: "arrange",
      pinned: [],
      normal: ["n1", "n2", "p1", "p2"],
    });
  });

  it("dropped above the divider, every picked tab pins together", () => {
    expect(dropPlan(sections, block("n2", ["n1", "n2"]), { kind: "pinnedEnd" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "p2", "n1", "n2"],
      normal: [],
    });
  });

  it("inserted as one block before and after a row", () => {
    expect(dropPlan(sections, block("n2", ["n1", "n2"]), { kind: "before", id: "p2" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n1", "n2", "p2"],
      normal: [],
    });
    expect(dropPlan(sections, block("n1", ["n1", "n2"]), { kind: "after", id: "p1" })).toEqual({
      kind: "arrange",
      pinned: ["p1", "n1", "n2", "p2"],
      normal: [],
    });
  });

  it("a mixed pick dropped on a folder header files every tab there", () => {
    expect(
      dropPlan(sections, block("n1", ["p1", "n1"]), { kind: "folder", folderId: "f1" }),
    ).toEqual({ kind: "folder", folderId: "f1", ids: ["p1", "n1"] });
    expect(dropPlan(sections, block("n1", ["p1", "n1"]), { kind: "before", id: "pf" })).toEqual({
      ...{ kind: "inFolder", folderId: "f1", pinned: true },
      ids: ["p1", "n1"],
      beforeId: "pf",
    });
  });

  it("dropping the block on one of its own rows does nothing", () => {
    expect(dropPlan(sections, block("n1", ["n1", "n2"]), { kind: "before", id: "n2" })).toBeNull();
  });

  it("a picked block dropped on the essentials row becomes essentials together, room permitting", () => {
    const withEssentials = list({ essentials: rows("e1"), pinned: rows("p1"), normal: rows("n1") });
    expect(
      dropPlan(withEssentials, block("n1", ["p1", "n1"]), { kind: "essentials", beforeId: "e1" }),
    ).toEqual({ kind: "essential", ids: ["p1", "n1"], beforeId: "e1" });
  });
});

describe("essentials grid", () => {
  it("one column per tile up to four", () => {
    expect([0, 1, 2, 3, 4, 7, 12].map(essentialColumns)).toEqual([1, 1, 2, 3, 4, 4, 4]);
  });

  it("takes no thirteenth essential, but still reorders a full row", () => {
    const full = list({
      essentials: Array.from({ length: MAX_ESSENTIALS }, (_, index) => ({ domId: `e${index}` })),
      normal: rows("n1"),
    });
    expect(dropPlan(full, { kind: "tab", id: "n1" }, { kind: "essentials" })).toBeNull();
    expect(
      dropPlan(full, { kind: "tab", id: "e3" }, { kind: "essentials", beforeId: "e0" }),
    ).toEqual({
      kind: "essential",
      ids: ["e3"],
      beforeId: "e0",
    });
  });
});

describe("dropMark", () => {
  const tab = (id: string) => ({ kind: "tab", id }) as const;
  const none = list({});

  it("draws the line where the tab lands, at the edge of a row", () => {
    expect(dropMark(sections, tab("n1"), { kind: "pinnedEnd" })).toEqual({
      ...{ at: "row", id: "p2", edge: "after" },
    });
    expect(dropMark(sections, tab("p1"), { kind: "normalStart" })).toEqual({
      ...{ at: "row", id: "n1", edge: "before" },
    });
    expect(dropMark(sections, tab("p1"), { kind: "normalEnd" })).toEqual({
      ...{ at: "row", id: "n2", edge: "after" },
    });
  });

  it("falls back to the space's name and New Tab in an empty section", () => {
    expect(dropMark(none, tab("x"), { kind: "pinnedEnd" })).toEqual({ at: "name" });
    expect(dropMark(none, tab("x"), { kind: "normalStart" })).toEqual({ at: "newTab" });
    expect(dropMark(none, tab("x"), { kind: "normalEnd" })).toEqual({ at: "newTab" });
  });

  it("a tab goes into a folder", () => {
    expect(dropMark(sections, tab("n1"), { kind: "folder", folderId: "f1" })).toEqual({
      ...{ at: "into", id: "f1" },
    });
  });

  it("shows nothing where a drop does nothing", () => {
    expect(dropMark(sections, tab("n1"), { kind: "after", id: "n1" })).toBeUndefined();
    expect(dropMark(sections, tab("n1"), { kind: "essentials" })).toBeUndefined();
  });
});
