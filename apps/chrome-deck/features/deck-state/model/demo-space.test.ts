import { describe, expect, it } from "vitest";
import { folder, ids, model, normal, pinned, run, space } from "./test-helpers";
import type { DeckEvent } from "./reducer";

const show: DeckEvent = {
  type: "showDemoSpace",
  space: { id: "demo", name: "Tutorial" },
  folders: [folder("animals", "demo")],
  tabs: [{ ...pinned("octopus", "demo"), folderId: "animals" }, normal("rabbit", "demo")],
  windowId: 1,
};
const drop: DeckEvent = {
  ...{ type: "dropDemoSpace", spaceId: "demo", backSpaceId: "s2" },
  tabIds: ["octopus", "rabbit"],
};
const start = () =>
  model({
    spaces: [space("s1"), space("s2")],
    tabs: [normal("mine", "s2")],
    links: { mine: 5 },
    windows: { 1: "s2" },
    active: { 1: 5 },
  });

describe("the tutorial's space", () => {
  it("comes up on a New Tab page, or around the one that is there", () => {
    const shown = run(start(), [show]);
    expect(shown.effects).toEqual([{ kind: "openNewTab", windowId: 1 }]);
    expect(shown.model.session.windows["1"]?.spaceId).toBe("demo");
    const onNewTab = run({ ...start(), session: model({ active: { 1: 99 } }).session }, [show]);
    expect(onNewTab.effects).toEqual([]);
    expect(onNewTab.model.session.windows["1"]?.spaceId).toBe("demo");
  });

  it("goes with its tabs, back to where the user was, and is not in Reopen closed tab", () => {
    const { model: after, effects } = run(run(start(), [show]).model, [drop]);
    expect(after.state.spaces.map((row) => row.id)).toEqual(["s1", "s2"]);
    expect(after.state.folders).toEqual([]);
    expect(ids(after.state.tabs)).toEqual(["mine"]);
    expect(after.state.closedTabs).toEqual([]);
    expect(after.session.windows["1"]?.spaceId).toBe("s2");
    expect(effects).toContainEqual({ kind: "activateTab", chromeTabId: 5, windowId: 1 });
  });

  it("gives the user back what they opened in it, and takes an essential made of its tab", () => {
    const mine = normal("opened", "demo");
    const { model: after } = run(run(start(), [show]).model, [
      { ...show, space: { id: "demo2", name: "Tutorial" }, folders: [], tabs: [mine] },
      { type: "move", deckTabIds: ["rabbit"], to: { section: "essentials" } },
      drop,
    ]);
    expect(after.state.tabs.find((tab) => tab.id === "opened")?.spaceId).toBe("s2");
    expect(after.state.tabs.some((tab) => tab.id === "rabbit")).toBe(false);
  });

  it("leaves a space when it was the only one", () => {
    const only = model({ spaces: [{ id: "demo", name: "Tutorial" }], windows: { 1: "demo" } });
    expect(run(only, [drop]).model.state.spaces.map((row) => row.name)).toEqual(["Default"]);
  });
});
