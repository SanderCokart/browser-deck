import { describe, expect, it } from "vitest";
import { sectionItems, type DeckItem } from "./order";
import type { DeckEvent } from "./reducer";
import { parseDeckState, type DeckModel } from "./schema";
import { folder, model, normal, pinned, run, space } from "./test-helpers";

const drawn = (items: readonly DeckItem[]): string =>
  items
    .map((item) => (item.kind === "tab" ? item.tab.id : `${item.folder.id}[${drawn(item.items)}]`))
    .join(" ");
const pins = ({ state }: DeckModel, spaceId = "s1") =>
  drawn(sectionItems(state, spaceId, "pinned"));
const normals = ({ state }: DeckModel, spaceId = "s1") =>
  drawn(sectionItems(state, spaceId, "normal"));

const start = () =>
  model({
    spaces: [space("s1"), space("s2")],
    folders: [folder("a", "s1"), folder("b", "s1")],
    tabs: [
      pinned("p1", "s1"),
      pinned("a1", "s1", 0, { folderId: "a" }),
      pinned("a2", "s1", 0, { folderId: "a" }),
      pinned("b1", "s1", 0, { folderId: "b" }),
      normal("n1", "s1"),
    ],
  });
const inA = { spaceId: "s1", section: "pinned", parentId: "a" } as const;
const placeFolder = (folderId: string, to: object) =>
  ({ type: "place", item: { folderId }, spaceId: "s1", section: "pinned", ...to }) as const;

describe("the order of tabs and folders", () => {
  it("without an order yet, folders come after the pins and before the normal tabs", () => {
    const { model: after } = run(start(), [placeFolder("b", { section: "normal" })]);
    expect(pins(after)).toBe("p1 a[a1 a2]");
    expect(normals(after)).toBe("n1 b[b1]");
    const fresh = model({
      folders: [{ ...folder("g", "s1"), pinned: false }],
      tabs: [normal("n", "s1")],
    });
    expect(normals(fresh)).toBe("g[] n");
  });

  it("a folder goes into another, between its tabs, and out again", () => {
    const { model: inside } = run(start(), [placeFolder("b", { ...inA, beforeId: "a2" })]);
    expect(pins(inside)).toBe("p1 a[a1 b[b1] a2]");
    const { model: out } = run(inside, [placeFolder("b", { beforeId: "p1" })]);
    expect(pins(out)).toBe("b[b1] p1 a[a1 a2]");
    expect(out.state.folders.find((row) => row.id === "b")).not.toHaveProperty("parentId");
  });

  it("tabs are placed next to folders, in the order they are given", () => {
    const { model: after } = run(start(), [
      {
        type: "place",
        item: { deckTabIds: ["n1", "a1"] },
        spaceId: "s1",
        section: "pinned",
        beforeId: "a",
      },
    ]);
    expect(pins(after)).toBe("p1 n1 a1 a[a2] b[b1]");
    expect(after.state.tabs.find((tab) => tab.id === "n1")?.kind).toBe("pinned");
  });

  it("a folder stays behind the tab it was behind when tabs come, go and move", () => {
    const { model: placed } = run(start(), [placeFolder("b", { ...inA, beforeId: "a2" })]);
    const { model: moved } = run(placed, [{ type: "reorder", deckTabIds: ["a2", "a1"] }]);
    expect(pins(moved)).toBe("p1 a[a2 a1 b[b1]]");
    const { model: gone } = run(placed, [{ type: "removeTabs", deckTabIds: ["a1"] }]);
    expect(pins(gone)).toBe("p1 a[b[b1] a2]");
  });

  it("refuses a folder in itself or in what is in it", () => {
    const { model: placed } = run(start(), [placeFolder("b", inA)]);
    const { model: same } = run(placed, [
      placeFolder("a", { parentId: "b" }),
      placeFolder("a", { parentId: "a" }),
    ]);
    expect(pins(same)).toBe(pins(placed));
  });

  it("a folder takes everything in it to another space, and below the divider", () => {
    const { model: placed } = run(start(), [placeFolder("b", inA)]);
    const { model: away } = run(placed, [placeFolder("a", { spaceId: "s2", section: "normal" })]);
    expect(pins(away)).toBe("p1");
    expect(normals(away, "s2")).toBe("a[a1 a2 b[b1]]");
    expect(away.state.tabs.find((tab) => tab.id === "b1")).toMatchObject({
      ...{ kind: "normal", spaceId: "s2", folderId: "b" },
    });
  });

  it("deleting a folder deletes the folders in it, with their tabs", () => {
    const { model: placed } = run(start(), [placeFolder("b", inA)]);
    const { model: after } = run(placed, [{ type: "deleteFolder", folderId: "a" }]);
    expect(pins(after)).toBe("p1");
    expect(after.state.tabs.map((tab) => tab.id)).toEqual(["p1", "n1"]);
  });

  it("a new folder inside another takes its space and section, five deep at most", () => {
    // The test's ids count up: new-1 goes into a, new-2 into new-1, and so on.
    const { model: deep } = run(
      start(),
      ["a", "new-1", "new-2", "new-3", "new-4"].map((parentId) => ({
        ...{ type: "createFolder", spaceId: "s2", name: `in ${parentId}`, parentId },
      })) as DeckEvent[],
    );
    expect(pins(deep)).toBe("p1 a[a1 a2 new-1[new-2[new-3[new-4[]]]]] b[b1]");
    expect(deep.state.folders.find((row) => row.id === "new-4")).toMatchObject({
      ...{ parentId: "new-3", spaceId: "s1", pinned: true },
    });
  });

  it("survives being stored, and a broken parent does not", () => {
    const { model: placed } = run(start(), [placeFolder("b", { ...inA, beforeId: "a2" })]);
    const stored = JSON.parse(JSON.stringify(placed.state)) as typeof placed.state;
    expect(parseDeckState(stored)).toEqual(placed.state);
    stored.folders.find((row) => row.id === "a")!.parentId = "b";
    const repaired = parseDeckState(stored)!;
    expect(repaired.folders.every((row) => row.parentId === undefined)).toBe(true);
    expect(repaired.tabs).toHaveLength(5);
  });
});
