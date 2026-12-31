import { describe, expect, it } from "vitest";
import type { SearchItem, TabInfo } from "../../../shared/types";
import { groupSearchItems } from "./ranking";
import { inTreeOrder, searchTree, tabSections } from "./tab-sections";

const inSectionOrder = (
  list: readonly SearchItem[],
  groupFolders: boolean,
  groupSubfolders = true,
) => inTreeOrder(list, searchTree(list, { groupFolders, groupSubfolders }));

const tab = (domId: string, extra: Partial<TabInfo> = {}): SearchItem => ({
  kind: "tab",
  data: { id: null, domId, title: domId, url: "", favIconUrl: "", windowId: 1, ...extra },
});
const inFolder = (folderId: string) => ({ folderId, folderName: folderId });

const items: SearchItem[] = [
  { kind: "space", data: { id: "s1", name: "Work", isActive: true } },
  tab("e", { essential: true }),
  tab("f1", { pinned: true, ...inFolder("F") }),
  tab("p", { pinned: true }),
  tab("f2", { pinned: true, ...inFolder("F") }),
  tab("n1"),
  tab("g", inFolder("G")),
  tab("n2"),
];
const names = (list: readonly SearchItem[]) =>
  list.map((item) => (item.kind === "tab" ? item.data.domId : item.data.name));

describe("the side panel's order in the search", () => {
  it("lists essentials, pins, pinned folders, folders, tabs and then the spaces", () => {
    expect(names(inSectionOrder(items, true))).toEqual([
      ...["e", "p", "f1", "f2", "g", "n1", "n2", "Work"],
    ]);
  });

  it("without folder groups, a folder's tabs sit with the loose ones", () => {
    expect(names(inSectionOrder(items, false))).toEqual([
      ...["e", "f1", "p", "f2", "n1", "g", "n2", "Work"],
    ]);
  });

  it("lists a folder's own tabs before its sub-folder's, as they are drawn", () => {
    const outer = { id: "A", name: "A" };
    const nested: SearchItem[] = [
      tab("deep", { pinned: true, folderId: "B", folderPath: [outer, { id: "B", name: "B" }] }),
      tab("other", { pinned: true, ...inFolder("C") }),
      tab("own", { pinned: true, folderId: "A", folderPath: [outer] }),
    ];
    expect(names(inSectionOrder(nested, true))).toEqual(["own", "deep", "other"]);
    expect(names(inSectionOrder(nested, true, false))).toEqual(["deep", "own", "other"]);
  });

  it("splits the groups into the same sections", () => {
    const sections = tabSections(groupSearchItems(inSectionOrder(items, true)));
    const ids = (tabs: readonly TabInfo[]) => tabs.map((entry) => entry.domId);
    expect(ids(sections.essentials)).toEqual(["e"]);
    expect(ids(sections.pinned)).toEqual(["p"]);
    expect(ids(sections.normal)).toEqual(["n1", "n2"]);
    expect(sections.pinnedFolders.map(({ folder, tabs }) => [folder.id, ids(tabs)])).toEqual([
      ["F", ["f1", "f2"]],
    ]);
    expect(sections.normalFolders.map(({ folder }) => folder.id)).toEqual(["G"]);
    expect(sections.spaces.map((space) => space.name)).toEqual(["Work"]);
  });

  it("with the folders' places, tabs and folders share one order (Chrome Deck)", () => {
    const place = (id: string, extra: object = {}) => ({
      ...{ id, name: id, spaceId: "s1", spaceName: "Work", collapsed: false, pinned: true },
      ...extra,
    });
    const s1 = { pinned: true, workspaceId: "s1" };
    const list = [
      tab("a1", { ...s1, folderId: "A" }),
      tab("b1", { ...s1, folderId: "B" }),
      tab("a2", { ...s1, folderId: "A" }),
      tab("p", s1),
    ];
    const folders = [
      place("A", { beforeId: "p" }),
      place("B", { parentId: "A", beforeId: "a2" }),
      place("empty"),
    ];
    const spaces = [{ id: "s1", name: "Work", isActive: true }];
    const tree = searchTree(list, { groupFolders: true, groupSubfolders: true }, folders, spaces);
    expect(names(inTreeOrder(list, tree))).toEqual(["a1", "b1", "a2", "p"]);
    expect(tree.pinned.map((item) => (item.kind === "tab" ? "tab" : item.folder.id))).toEqual([
      ...["A", "tab", "empty"],
    ]);
    const without = searchTree(
      list,
      { groupFolders: false, groupSubfolders: true },
      folders,
      spaces,
    );
    expect(without.pinned).toHaveLength(4);
  });
});
