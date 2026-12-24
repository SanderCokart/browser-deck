import { describe, expect, it } from "vitest";
import type { SearchItem, TabInfo } from "../../../shared/types";
import { groupSearchItems } from "./ranking";
import { inSectionOrder, tabSections } from "./tab-sections";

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
});
