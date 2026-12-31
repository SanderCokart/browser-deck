import { describe, expect, it } from "vitest";
import type { OverlayFolderInfo, TabInfo } from "../../../shared/messaging/protocol";
import { itemId, sidebarTree, spacesTree, type SidebarItem } from "./tree";
import { folderTarget, treeDropMark, treeDropRequests, type DropTarget } from "./tree-drop";

const row = (domId: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: null,
  domId,
  title: domId,
  url: `https://x.test/${domId}`,
  favIconUrl: "",
  windowId: 1,
  ...extra,
});
const folder = (id: string, extra: Partial<OverlayFolderInfo> = {}): OverlayFolderInfo => ({
  ...{ id, name: id, spaceId: "s1", spaceName: "Default", collapsed: false, pinned: true },
  ...extra,
});
/** "a[a1 b[b1] a2]": folder a, with folder b between its two tabs. */
const drawn = (items: readonly SidebarItem[]): string =>
  items
    .map((item) => (item.kind === "tab" ? itemId(item) : `${itemId(item)}[${drawn(item.items)}]`))
    .join(" ");

const pin = (id: string, folderId?: string) =>
  row(id, { pinned: true, ...(folderId ? { folderId } : {}) });
const tree = sidebarTree(
  [
    row("e", { essential: true }),
    pin("p1"),
    pin("a1", "a"),
    pin("b1", "b"),
    pin("a2", "a"),
    pin("p2"),
    row("n1"),
  ],
  [
    folder("a", { beforeId: "p2" }),
    folder("b", { parentId: "a", beforeId: "a2" }),
    folder("shut", { collapsed: true }),
    folder("g", { pinned: false }),
  ],
);

describe("sidebarTree", () => {
  it("puts folders between tabs, at every level", () => {
    expect(tree.essentials.map((tab) => tab.domId)).toEqual(["e"]);
    expect(drawn(tree.pinned)).toBe("p1 a[a1 b[b1] a2] p2 shut[]");
    expect(drawn(tree.normal)).toBe("n1 g[]");
  });

  it("keeps folders that follow each other in order", () => {
    const { pinned } = sidebarTree(
      [pin("p")],
      [folder("x", { beforeId: "y" }), folder("y", { beforeId: "p" }), folder("z")],
    );
    expect(drawn(pinned)).toBe("x[] y[] p z[]");
  });

  it("a pin whose folder is gone stays a loose pin", () => {
    expect(drawn(sidebarTree([pin("p", "gone")], []).pinned)).toBe("p");
  });
});

describe("dropping", () => {
  const drop = (what: string, target: DropTarget) => {
    const dragged = ["a", "b", "shut", "g"].includes(what)
      ? ({ kind: "folder", id: what } as const)
      : ({ kind: "tab", id: what } as const);
    const [request] = treeDropRequests(tree, dragged, target);
    if (!request) return undefined;
    const { type: _type, item: _item, ...place } = request as unknown as Record<string, unknown>;
    return place;
  };

  it("into a folder is first in it (the recording: folder b onto folder a)", () => {
    expect(drop("shut", { kind: "into", id: "a" })).toEqual({
      ...{ pinned: true, parentId: "a", beforeId: "a1" },
    });
    expect(drop("n1", { kind: "into", id: "shut" })).toEqual({ pinned: true, parentId: "shut" });
  });

  it("beside a row lands in that row's folder, a folder as well as a tab", () => {
    expect(drop("shut", { kind: "after", id: "a1" })).toEqual({
      ...{ pinned: true, parentId: "a", beforeId: "b" },
    });
    expect(drop("n1", { kind: "after", id: "a2" })).toEqual({ pinned: true, parentId: "a" });
    expect(drop("b", { kind: "before", id: "p1" })).toEqual({ pinned: true, beforeId: "p1" });
  });

  it("beside a folder lands next to it, and skips what is dragged", () => {
    expect(drop("p2", { kind: "after", id: "a" })).toEqual({ pinned: true, beforeId: "shut" });
    expect(drop("n1", { kind: "before", id: "a" })).toEqual({ pinned: true, beforeId: "a" });
  });

  it("never a folder into itself, what is in it, the essentials, or too deep", () => {
    expect(drop("a", { kind: "into", id: "a" })).toBeUndefined();
    expect(drop("a", { kind: "into", id: "b" })).toBeUndefined();
    expect(drop("a", { kind: "before", id: "b1" })).toBeUndefined();
    expect(drop("a", { kind: "essentials" })).toBeUndefined();
    const deep = sidebarTree(
      [],
      ["1", "2", "3", "4", "5"]
        .map((id) => folder(id, id === "1" ? {} : { parentId: String(Number(id) - 1) }))
        .concat(folder("x")),
    );
    const into = (id: string) =>
      treeDropRequests(deep, { kind: "folder", id: "x" }, { kind: "into", id });
    expect(into("4")).toHaveLength(1);
    expect(into("5")).toEqual([]);
  });

  it("the edges of a folder's header mean beside it, the middle into it", () => {
    expect(folderTarget("a", true, 0.1).kind).toBe("before");
    expect(folderTarget("a", true, 0.5).kind).toBe("into");
    // Its rows are right below it: under the header is inside.
    expect(folderTarget("a", true, 0.9).kind).toBe("into");
    expect(folderTarget("shut", false, 0.9).kind).toBe("after");
  });

  it("marks the place it lands, and nothing where it cannot land", () => {
    const mark = (id: string, target: DropTarget) =>
      treeDropMark(tree, { kind: "folder", id }, target);
    expect(mark("shut", { kind: "into", id: "a" })).toEqual({ at: "into", id: "a" });
    expect(mark("shut", { kind: "after", id: "a1" })).toEqual({
      ...{ at: "item", id: "a1", edge: "after" },
    });
    expect(mark("a", { kind: "into", id: "b" })).toBeUndefined();
    expect(mark("a", { kind: "pinnedEnd" })).toEqual({ at: "item", id: "shut", edge: "after" });
  });
});

describe("a list with several spaces (the search)", () => {
  const inSpace = (tab: TabInfo, workspaceId: string) => ({ ...tab, workspaceId });
  const all = spacesTree(
    [
      row("e", { essential: true }),
      inSpace(pin("p1"), "s1"),
      inSpace(pin("f1", "f"), "s1"),
      inSpace(pin("q1"), "s2"),
      inSpace(pin("q2"), "s2"),
      inSpace(row("n1"), "s1"),
      inSpace(row("m1"), "s2"),
    ],
    [folder("f"), folder("g", { spaceId: "s2", beforeId: "q2" })],
    ["s1", "s2"],
    "s2",
  );
  const drop = (id: string, target: DropTarget) =>
    treeDropRequests(all, { kind: "tab", id }, target);
  const placed = (id: string, place: object) => [
    { type: "placeDeckItems", item: { ids: [id] }, ...place },
  ];

  it("keeps the spaces apart, folders included", () => {
    expect(drawn(all.pinned)).toBe("p1 f[f1] q1 g[] q2");
    expect(drawn(all.normal)).toBe("n1 m1");
  });

  it("asks only for what is dragged, in the space of the row it lands beside", () => {
    expect(drop("m1", { kind: "after", id: "p1" })).toEqual(
      placed("m1", { pinned: true, spaceId: "s1", beforeId: "f" }),
    );
    // Last of its space: never before a row of the next space.
    expect(drop("m1", { kind: "after", id: "f" })).toEqual(
      placed("m1", { pinned: true, spaceId: "s1" }),
    );
  });

  it("elsewhere means the space on screen", () => {
    expect(drop("n1", { kind: "pinnedStart" })).toEqual(
      placed("n1", { pinned: true, spaceId: "s2", beforeId: "q1" }),
    );
    expect(treeDropMark(all, { kind: "tab", id: "q1" }, { kind: "normalStart" })).toEqual({
      ...{ at: "item", id: "m1", edge: "before" },
    });
  });

  it("without sub-folders a tab shows in the outer folder, and a drop keeps to its own", () => {
    const path = [
      { id: "f", name: "f" },
      { id: "deep", name: "deep" },
    ];
    const flat = spacesTree(
      [inSpace(pin("f1", "f"), "s1"), { ...inSpace(pin("d1", "deep"), "s1"), folderPath: path }],
      [folder("f")],
      ["s1"],
      "s1",
    );
    expect(drawn(flat.pinned)).toBe("f[f1 d1]");
    const [request] = treeDropRequests(flat, { kind: "tab", id: "x" }, { kind: "after", id: "d1" });
    expect(request).toMatchObject({ parentId: "deep" });
  });
});
