import { afterEach, describe, expect, it } from "vitest";
import { tabDropTargetAt, type DropLimits } from "./useTabDrag";

type Box = [left: number, top: number, width: number, height: number];

function add(parent: HTMLElement, box: Box, data: Record<string, string> = {}) {
  const element = document.createElement("div");
  element.getBoundingClientRect = () => new DOMRect(...box);
  Object.assign(element.dataset, data);
  parent.append(element);
  return element;
}

/**
 * The side panel's layout in a box from y 100 to 500: essentials `a` and `b`,
 * the space's name, pin `p`, folder `f`, the divider, tabs `n` and `m`, spaces.
 */
function deckList({ essentials = true } = {}) {
  const list = add(document.body, [0, 100, 400, 400]);
  if (essentials) {
    add(list, [0, 100, 200, 40], { essential: "true", deckId: "a" });
    add(list, [200, 100, 200, 40], { essential: "true", deckId: "b" });
  }
  add(list, [0, 150, 400, 30], { spaceName: "" });
  add(list, [0, 184, 400, 40], { loose: "", deckId: "p" });
  add(list, [0, 240, 400, 40], { folderId: "f" });
  add(list, [0, 300, 400, 1], { normalStart: "" });
  add(list, [0, 320, 400, 40], { loose: "", deckId: "n" });
  add(list, [0, 364, 400, 40], { loose: "", deckId: "m" });
  const bar = add(list, [0, 470, 400, 30], { spaceBar: "" });
  add(bar, [100, 470, 30, 30], { spaceId: "s1", activeSpace: "true" });
  add(bar, [140, 470, 30, 30], { spaceId: "s2" });
  return list;
}

const limits = (...dragged: string[]): DropLimits => ({
  dragged: new Set(dragged),
  essentials: true,
  list: true,
});
const at = (clientX: number, clientY: number) => ({ clientX, clientY });

afterEach(() => document.body.replaceChildren());

describe("tabDropTargetAt", () => {
  it("goes before or after the essential under the pointer, by half", () => {
    const list = deckList();
    const essential = (x: number, dragged = "n") =>
      tabDropTargetAt(list, at(x, 120), limits(dragged));
    expect(essential(50)).toEqual({ kind: "essentials", beforeId: "a" });
    expect(essential(150)).toEqual({ kind: "essentials", beforeId: "b" });
    expect(essential(390)).toEqual({ kind: "essentials" });
    // Never before itself.
    expect(essential(50, "a")).toEqual({ kind: "essentials", beforeId: "b" });
  });

  it("always goes last where essentials have no order", () => {
    const last = { ...limits("n"), essentialsLast: true };
    expect(tabDropTargetAt(deckList(), at(50, 120), last)).toEqual({ kind: "essentials" });
  });

  it("stays put over the open slot, and takes a drop above the list", () => {
    const list = deckList();
    expect(tabDropTargetAt(list, at(50, 90), limits("n"))).toEqual({ kind: "essentials" });
    add(list, [0, 100, 130, 40], { testid: "zen-essential-slot", before: "b" });
    expect(tabDropTargetAt(list, at(20, 120), limits("n"))).toEqual({
      ...{ kind: "essentials", beforeId: "b" },
    });
  });

  it("the space's name is the first pin; its top opens the essentials while there are none", () => {
    expect(tabDropTargetAt(deckList(), at(50, 152), limits("n"))).toEqual({ kind: "pinnedStart" });
    const none = deckList({ essentials: false });
    expect(tabDropTargetAt(none, at(50, 152), limits("n"))).toEqual({ kind: "essentials" });
    expect(tabDropTargetAt(none, at(50, 175), limits("n"))).toEqual({ kind: "pinnedStart" });
  });

  it("rows take the drop by half, folders whole", () => {
    const list = deckList();
    const over = (y: number) => tabDropTargetAt(list, at(50, y), limits("a"));
    expect(over(190)).toEqual({ kind: "before", id: "p" });
    expect(over(220)).toEqual({ kind: "after", id: "p" });
    expect(over(260)).toEqual({ kind: "folder", folderId: "f" });
    // The gap between two rows is still a row's.
    expect(over(361)).toEqual({ kind: "after", id: "n" });
  });

  it("elsewhere the side of the divider decides", () => {
    const list = deckList();
    const over = (y: number) => tabDropTargetAt(list, at(50, y), limits("a"));
    expect(over(290)).toEqual({ kind: "pinnedEnd" });
    expect(over(306)).toEqual({ kind: "normalStart" });
    expect(over(440)).toEqual({ kind: "normalEnd" });
  });

  it("another space's icon takes the tab there", () => {
    const list = deckList();
    expect(tabDropTargetAt(list, at(150, 480), limits("n"))).toEqual({
      ...{ kind: "space", spaceId: "s2" },
    });
    expect(tabDropTargetAt(list, at(110, 480), limits("n"))).toBeUndefined();
  });

  it("has no target beside the list, or where the limits forbid one", () => {
    const list = deckList();
    expect(tabDropTargetAt(list, at(500, 340), limits("a"))).toBeUndefined();
    const full = { ...limits("n"), essentials: false };
    expect(tabDropTargetAt(list, at(50, 120), full)).toBeUndefined();
    const searching = { ...limits("a"), list: false };
    expect(tabDropTargetAt(list, at(50, 340), searching)).toBeUndefined();
    expect(tabDropTargetAt(list, at(50, 120), searching)).toEqual({
      ...{ kind: "essentials", beforeId: "b" },
    });
  });
});

describe("tabDropTargetAt with folders", () => {
  /** Folder `f`, open, with tab `in` and the shut folder `g`, whose tab is hidden. */
  function folders() {
    const list = add(document.body, [0, 0, 400, 400]);
    add(list, [0, 0, 400, 30], { spaceName: "" });
    const section = add(list, [0, 40, 400, 140], { folderId: "f" });
    add(section, [0, 40, 400, 40], { folderHead: "f", rowsBelow: "true" });
    add(section, [20, 84, 380, 40], { deckId: "in" });
    const inner = add(section, [20, 128, 380, 40], { folderId: "g" });
    add(inner, [20, 128, 380, 40], { folderHead: "g" });
    const hidden = add(inner, [20, 168, 380, 0]);
    hidden.setAttribute("inert", "");
    add(hidden, [20, 168, 380, 40], { deckId: "hidden" });
    return list;
  }
  const over = (y: number) =>
    tabDropTargetAt(folders(), at(50, y), { ...limits("x"), placeFolders: true });
  const inZen = (y: number) => tabDropTargetAt(folders(), at(50, y), limits("x"));

  it("in Zen a heading takes the drop in whole, and rows take it by half", () => {
    expect(inZen(43)).toEqual({ kind: "folder", folderId: "f" });
    expect(inZen(78)).toEqual({ kind: "folder", folderId: "f" });
    expect(inZen(90)).toEqual({ kind: "before", id: "in" });
    expect(inZen(120)).toEqual({ kind: "after", id: "in" });
    // The gap between the row and the sub-folder is still the row's.
    expect(inZen(125)).toEqual({ kind: "after", id: "in" });
    expect(inZen(150)).toEqual({ kind: "folder", folderId: "g" });
    // Past the shut sub-folder: its hidden row takes nothing, and a row does not reach out.
    expect(inZen(172)).toEqual({ kind: "folder", folderId: "g" });
    expect(inZen(184)).toEqual({ kind: "pinnedEnd" });
  });

  it("a heading takes the drop inside, its edges beside it", () => {
    expect(over(43)).toEqual({ kind: "before", id: "f" });
    expect(over(60)).toEqual({ kind: "into", id: "f" });
    // Open: right under the heading is inside.
    expect(over(78)).toEqual({ kind: "into", id: "f" });
    expect(over(166)).toEqual({ kind: "after", id: "g" });
  });

  it("a row inside a folder takes it by half, and hidden rows take nothing", () => {
    expect(over(90)).toEqual({ kind: "before", id: "in" });
    expect(over(120)).toEqual({ kind: "after", id: "in" });
    expect(over(172)).toEqual({ kind: "after", id: "g" });
  });
});
