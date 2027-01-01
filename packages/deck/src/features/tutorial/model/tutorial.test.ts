import { describe, expect, it } from "vitest";
import { applyPreset, type ComplexityPresetId } from "../../settings/model/complexity";
import { DEFAULT_DISPLAY_SETTINGS } from "../../settings/model/display-settings";
import { demoTabs, isDemoTodo, isDemoUrl, withDemoLabels, withoutDemoLabels } from "./demo";
import { placeCentred, placeNear } from "./place-card";
import { currentStep, lowered, openedAt, stepBeside, stepsFor } from "./progress";
import { EMPTY_VIEW, TUTORIAL, type TutorialContext } from "./steps";

const context = (
  preset: ComplexityPresetId,
  app: "zen" | "chrome" = "zen",
  settings = {},
): TutorialContext => ({
  app,
  splitView: app === "chrome",
  settings: { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset(preset), ...settings },
});
const ids = (...args: Parameters<typeof context>) =>
  stepsFor(TUTORIAL, context(...args)).map((step) => step.id);

describe("which steps someone gets", () => {
  it("has the basics on Simple, and more with every preset", () => {
    const simple = ids("simple");
    expect(simple).toEqual([
      ...["welcome", "find", "open", "web", "rows", "filters", "commands", "names", "finish"],
    ]);
    const added = (preset: ComplexityPresetId, than: ComplexityPresetId) =>
      ids(preset).filter((id) => !ids(than).includes(id));
    expect(added("enhanced", "simple")).toEqual(["menu", "pick", "folders", "timers", "reuse"]);
    expect(added("pro", "enhanced")).toEqual(["spaces", "colours", "todos", "typed-todos"]);
    expect(added("dev", "pro")).toEqual([
      "issues",
      "labels",
      "tags",
      "hosts",
      "hosts-file",
      "agents",
    ]);
  });

  it("follows single switches, not only presets", () => {
    expect(ids("simple", "zen", { timers: true })).toContain("timers");
    expect(ids("dev", "zen", { timers: false })).not.toContain("timers");
  });

  it("has the side panel in Chrome only, and split view where Chrome can", () => {
    const chrome = context("simple", "chrome");
    const panel = (steps = stepsFor(TUTORIAL, chrome)) =>
      steps.map((step) => step.id).filter((id) => id.startsWith("panel"));
    expect(panel()).toEqual([
      ...["panel", "panel-pins", "panel-split", "panel-folders", "panel-spaces"],
    ]);
    expect(panel(stepsFor(TUTORIAL, { ...chrome, splitView: false }))).not.toContain("panel-split");
    expect(panel(stepsFor(TUTORIAL, context("dev")))).toEqual([]);
  });

  it("points only at pages and folders its own space has", () => {
    const pages = demoTabs({ forgeTree: true });
    for (const { row, folder } of TUTORIAL.flatMap((step) => step.rings ?? [])) {
      if (row) expect(pages.map((page) => page.title)).toContain(`${row} - Wikipedia`);
      if (folder) expect(pages.map((page) => page.folder)).toContain(folder);
    }
    expect(demoTabs({ forgeTree: false }).some((page) => page.url.includes("github"))).toBe(false);
    expect(isDemoUrl("https://en.wikipedia.org/wiki/Rabbit#Diet")).toBe(true);
    expect(isDemoUrl("https://en.wikipedia.org/wiki/Hare")).toBe(false);
  });

  it("takes a todo away only when the tour had the user type it", () => {
    const todo = { title: "call Sam", createdAt: 50 };
    expect(isDemoTodo(todo, { at: 40 })).toBe(true);
    expect(isDemoTodo(todo, { at: 60 })).toBe(false);
    expect(isDemoTodo({ ...todo, title: "call mum" }, { at: 40 })).toBe(false);
    expect(isDemoTodo(todo, {})).toBe(false);
  });

  it("has labels on its issues, and leaves the ones Deck read itself", () => {
    const key = "github.com/shadcn-ui/ui/issue/9400";
    const own = { labels: [{ name: "mine" }], savedAt: 5 };
    const during = withDemoLabels({}, 40);
    expect(Object.keys(during)).toHaveLength(4);
    expect(during).toHaveProperty([key, "labels", 0, "name"], "bug");
    expect(withoutDemoLabels(during, { at: 40 })).toEqual({});
    expect(withDemoLabels({ [key]: own }, 40)[key]).toBe(own);
    expect(withoutDemoLabels({ ...during, [key]: own }, { at: 40 })).toEqual({ [key]: own });
  });

  it("has unique ids", () => {
    expect(new Set(TUTORIAL.map((step) => step.id)).size).toBe(TUTORIAL.length);
  });
});

describe("progress", () => {
  const simple = context("simple");
  it("goes past steps that are off, and ends after the last", () => {
    const rows = currentStep(TUTORIAL, simple, "rows")!;
    expect(stepBeside(TUTORIAL, simple, rows, 1)?.id).toBe("filters");
    expect(stepBeside(TUTORIAL, simple, rows, -1)?.id).toBe("web");
    const finish = currentStep(TUTORIAL, simple, "finish")!;
    expect(stepBeside(TUTORIAL, simple, finish, 1)).toBeUndefined();
    const welcome = currentStep(TUTORIAL, simple, "welcome")!;
    expect(stepBeside(TUTORIAL, simple, welcome, -1)).toBeUndefined();
  });

  it("goes on after a step that was turned off, and starts over at an unknown one", () => {
    expect(currentStep(TUTORIAL, simple, "timers")?.id).toBe("filters");
    expect(currentStep(TUTORIAL, simple, "gone")?.id).toBe("welcome");
    expect(currentStep(TUTORIAL, simple, null)).toBeUndefined();
    expect(currentStep(TUTORIAL, simple, openedAt("open"))?.id).toBe("open");
  });

  it("counts a new timer after another ran out during the step", () => {
    const done = TUTORIAL.find((step) => step.id === "timers")!.task!.done;
    const start = { ...EMPTY_VIEW, timers: 1 };
    expect(done(start, start)).toBe(false);
    expect(done(start, lowered(start, EMPTY_VIEW))).toBe(true);
  });
});

describe("where the popup goes", () => {
  const card = { width: 300, height: 150 };
  const view = { width: 1000, height: 700 };
  const near = (boxes: [number, number, number, number][], floor?: number, room = view) =>
    placeNear(
      boxes.map(([left, top, width, height]) => ({ left, top, width, height })),
      card,
      room,
      { floor: floor ?? room.height },
    );
  it("is beside a row, or under its right end when the row fills the window", () => {
    expect(near([[20, 300, 500, 40]])).toEqual({ left: 534, top: 300 });
    expect(near([[20, 300, 960, 40]])).toEqual({ left: 680, top: 354 });
    expect(near([[20, 640, 960, 40]])).toEqual({ left: 680, top: 476 });
  });
  it("is right under a small button", () => {
    expect(near([[100, 50, 30, 30]])).toEqual({ left: 100, top: 94 });
    expect(near([[950, 50, 30, 30]])).toEqual({ left: 688, top: 94 });
  });
  it("leaves everything the step points at in sight, in a narrow panel too", () => {
    const panel = { width: 324, height: 600 };
    // Two rows to drag, the lower one at the bar: over the upper one is the only room.
    expect(
      near(
        [
          [4, 500, 312, 36],
          [4, 420, 312, 36],
        ],
        560,
        panel,
      ),
    ).toEqual({ left: 12, top: 336 - 80 });
  });
  it("sits in the middle without a target", () => {
    expect(placeCentred(card, view)).toEqual({ left: 350, top: 275 });
  });
});
