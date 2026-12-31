import { describe, expect, it } from "vitest";
import type { TabInfo } from "@browser-deck/deck/shared/types";
import { runListRequest, type ListRequest, type ListWorkspace } from "@/features/zen/list-requests";

type Entry = Partial<TabInfo> & { domId: string };

/** The strip of space "work": an essential, two pins, a folder of two, three normal tabs. */
const strip: Entry[] = [
  { domId: "mail", essential: true, pinned: true, workspaceId: "" },
  { domId: "p1", pinned: true },
  { domId: "f1", pinned: true, folderId: "F" },
  { domId: "f2", pinned: true, folderId: "F" },
  { domId: "p2", pinned: true },
  { domId: "n1" },
  { domId: "n2" },
  { domId: "n3" },
  { domId: "h1", workspaceId: "home" },
];

/** Records each call with DOM ids in place of tab ids. */
async function run(request: ListRequest, entries = strip, failing: string[] = []) {
  const calls: unknown[][] = [];
  const name = (id: number) => entries[id - 1]!.domId;
  const log =
    (call: string) =>
    async (...args: unknown[]) => {
      calls.push([
        call,
        ...args
          .filter((arg) => arg !== undefined)
          .map((arg) => (Array.isArray(arg) ? arg.map(name) : arg)),
      ]);
      if (failing.includes(call)) throw new Error(`${call} failed`);
      return undefined as never;
    };
  const workspace: ListWorkspace = {
    listTabs: async () =>
      entries.map((entry, index) => ({
        ...{ id: index + 1, title: "", url: "", favIconUrl: "", windowId: 1, workspaceId: "work" },
        ...entry,
      })),
    listFolders: async () => [
      { id: "F", name: "F", spaceId: "work", spaceName: "Work", collapsed: false },
    ],
    listSpaces: async () => [
      { id: "work", name: "Work", isActive: true },
      { id: "home", name: "Home", isActive: false },
    ],
    moveTab: async (tabId, placement) => {
      calls.push([
        "moveTab",
        name(tabId),
        "afterTabId" in placement
          ? `after ${name(placement.afterTabId)}`
          : `before ${name(placement.beforeTabId)}`,
      ]);
    },
    setPinned: log("setPinned"),
    setEssential: log("setEssential"),
    clearEssential: log("clearEssential"),
    moveTabsToFolder: log("moveTabsToFolder"),
    removeTabsFromFolder: log("removeTabsFromFolder"),
    moveTabsToSpace: log("moveTabsToSpace"),
    createSpace: async (label) => {
      calls.push(["createSpace", label]);
      return "new";
    },
    setSpaceIcon: log("setSpaceIcon"),
    switchSpace: log("switchSpace"),
  };
  const error = await runListRequest(workspace, request).then(
    () => undefined,
    (reason: Error) => reason.message,
  );
  return { calls, error };
}

const arrange = (pinned: string[], normal: string[], ...moved: string[]) =>
  run({ type: "arrangeDeckTabs", pinned, normal, moved });

describe("arrangeDeckTabs", () => {
  it("moves only the dragged tab, beside its new neighbour", async () => {
    expect((await arrange(["p1", "p2"], ["n2", "n3", "n1"], "n1")).calls).toEqual([
      ["moveTab", "n1", "after n3"],
    ]);
    expect((await arrange(["p1", "p2"], ["n3", "n1", "n2"], "n3")).calls).toEqual([
      ["moveTab", "n3", "before n1"],
    ]);
  });

  it("does nothing when the tab is dropped where it was", async () => {
    expect((await arrange(["p1", "p2"], ["n1", "n2", "n3"], "n2")).calls).toEqual([]);
  });

  it("pins or unpins across the divider before placing the tab", async () => {
    expect((await arrange(["p1", "n2", "p2"], ["n1", "n3"], "n2")).calls).toEqual([
      ["setPinned", ["n2"], true],
      ["moveTab", "n2", "after p1"],
    ]);
    expect((await arrange(["p2"], ["n1", "p1", "n2", "n3"], "p1")).calls).toEqual([
      ["setPinned", ["p1"], false],
      ["moveTab", "p1", "after n1"],
    ]);
  });

  it("takes a tab out of its folder, and an essential out of the grid", async () => {
    expect((await arrange(["f1", "p1", "p2"], ["n1", "n2", "n3"], "f1")).calls).toEqual([
      ["removeTabsFromFolder", ["f1"]],
      ["moveTab", "f1", "before p1"],
    ]);
    // Unpinning leaves the folder by itself.
    expect((await arrange(["p1", "p2"], ["f1", "n1", "n2", "n3"], "f1")).calls).toEqual([
      ["setPinned", ["f1"], false],
      ["moveTab", "f1", "before n1"],
    ]);
    expect((await arrange(["p1", "p2", "mail"], ["n1", "n2", "n3"], "mail")).calls).toEqual([
      ["clearEssential", ["mail"]],
      ["setPinned", ["mail"], true],
      ["moveTab", "mail", "after p2"],
    ]);
  });

  it("keeps a picked block together and in order", async () => {
    expect((await arrange(["p1", "p2"], ["n3", "n1", "n2"], "n1", "n2")).calls).toEqual([
      ["moveTab", "n1", "after n3"],
      ["moveTab", "n2", "after n1"],
    ]);
  });

  it("leaves listed folder tabs in their folder and places nothing beside them", async () => {
    // Folder groups off: every pin is listed as a loose row.
    const { calls } = await arrange(["p1", "f1", "f2", "n1", "p2"], ["n2", "n3"], "n1");
    expect(calls).toEqual([
      ["setPinned", ["n1"], true],
      ["moveTab", "n1", "after p1"],
    ]);
  });

  it("only pins when nothing is listed to place it beside", async () => {
    const alone: Entry[] = [{ domId: "n1" }];
    const request = { type: "arrangeDeckTabs", pinned: ["n1"], normal: [], moved: ["n1"] } as const;
    const { calls } = await run({ ...request, pinned: ["n1"], normal: [], moved: ["n1"] }, alone);
    expect(calls).toEqual([["setPinned", ["n1"], true]]);
  });
});

describe("folders and spaces", () => {
  it("files only tabs that are not in the folder yet", async () => {
    const ids = ["f1", "n1", "mail"];
    expect((await run({ type: "moveDeckTabsToFolder", ids, folderId: "F" })).calls).toEqual([
      ["clearEssential", ["mail"]],
      ["moveTabsToFolder", ["n1", "mail"], "F"],
    ]);
    expect((await run({ type: "moveDeckTabsToFolder", ids })).calls).toEqual([
      ["removeTabsFromFolder", ["f1"]],
    ]);
  });

  it("puts tabs at a place in a folder, and does nothing for one already there", async () => {
    const place = async (ids: string[], beforeId?: string) =>
      (
        await run({
          ...{ type: "placeDeckItems", item: { ids }, pinned: true, parentId: "F" },
          ...(beforeId ? { beforeId } : {}),
        })
      ).calls;
    expect(await place(["f2"], "f1")).toEqual([["moveTab", "f2", "before f1"]]);
    expect(await place(["f1"])).toEqual([["moveTab", "f1", "after f2"]]);
    expect(await place(["f1"], "f2")).toEqual([]);
    expect(await place(["f2"])).toEqual([]);
    expect(await place(["n1", "mail"], "f2")).toEqual([
      ["clearEssential", ["mail"]],
      ["moveTabsToFolder", ["n1", "mail"], "F"],
      ["moveTab", "n1", "after f1"],
      ["moveTab", "mail", "after n1"],
    ]);
  });

  it("refuses to place a folder, or a tab outside one", async () => {
    const request = { type: "placeDeckItems", pinned: true } as const;
    const error = "Zen Deck can only place tabs inside a folder.";
    expect(await run({ ...request, item: { folderId: "F" } })).toEqual({ calls: [], error });
    expect(await run({ ...request, item: { ids: ["n1"] } })).toEqual({ calls: [], error });
  });

  it("touches nothing when the folder or space is gone", async () => {
    const ids = ["mail", "n1"];
    const folder = await run({ type: "moveDeckTabsToFolder", ids, folderId: "gone" });
    expect(folder).toEqual({ calls: [], error: "That folder no longer exists." });
    const space = await run({ type: "moveDeckTabsToSpace", ids, spaceId: "gone" });
    expect(space).toEqual({ calls: [], error: "That space no longer exists." });
  });

  it("moves tabs to a space; an essential lands there as a pin", async () => {
    const ids = ["mail", "f1", "n1", "h1"];
    expect((await run({ type: "moveDeckTabsToSpace", ids, spaceId: "home" })).calls).toEqual([
      ["clearEssential", ["mail"]],
      ["setPinned", ["mail"], true],
      ["removeTabsFromFolder", ["f1"]],
      ["moveTabsToSpace", ["mail", "f1", "n1"], "home"],
    ]);
  });

  it("creates a space and opens it, and keeps it when it cannot be opened", async () => {
    const created = [
      ["createSpace", "Side"],
      ["switchSpace", "new"],
    ];
    const request: ListRequest = { type: "createDeckSpace", name: "Side" };
    expect(await run(request)).toEqual({ calls: created, error: undefined });
    expect(await run(request, strip, ["switchSpace"])).toEqual({
      calls: created,
      error: undefined,
    });
    expect((await run({ ...request, icon: "zen:rocket" }, strip, ["setSpaceIcon"])).calls).toEqual([
      ["createSpace", "Side"],
      ["setSpaceIcon", "new", "zen:rocket"],
      ["switchSpace", "new"],
    ]);
  });
});

describe("pins and essentials", () => {
  it("pins and unpins only what changes; an unpinned essential becomes a normal tab", async () => {
    const ids = ["mail", "p1", "n1"];
    expect((await run({ type: "setDeckTabsPinned", ids, pinned: true })).calls).toEqual([
      ["setPinned", ["n1"], true],
    ]);
    expect((await run({ type: "setDeckTabsPinned", ids, pinned: false })).calls).toEqual([
      ["clearEssential", ["mail"]],
      ["setPinned", ["p1"], false],
    ]);
  });

  it("adds essentials last and takes them back out as pins", async () => {
    const ids = ["mail", "n1"];
    expect((await run({ type: "setDeckTabsEssential", ids, essential: true })).calls).toEqual([
      ["setEssential", ["n1"]],
    ]);
    expect((await run({ type: "setDeckTabsEssential", ids, essential: false })).calls).toEqual([
      ["clearEssential", ["mail"]],
      ["setPinned", ["mail"], true],
    ]);
    expect((await run({ type: "placeDeckEssential", id: "n1" })).calls).toEqual([
      ["setEssential", ["n1"]],
    ]);
  });

  it("refuses to order essentials", async () => {
    const { calls, error } = await run({ type: "placeDeckEssential", id: "n1", beforeId: "mail" });
    expect(calls).toEqual([]);
    expect(error).toBe("Zen Deck cannot put essentials in order.");
  });

  it("skips tabs that were closed meanwhile", async () => {
    expect((await run({ type: "setDeckTabsPinned", ids: ["gone"], pinned: true })).calls).toEqual(
      [],
    );
  });
});
