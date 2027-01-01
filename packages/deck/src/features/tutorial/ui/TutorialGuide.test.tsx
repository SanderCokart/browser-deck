import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_VIEW, TUTORIAL, type TutorialPlace, type TutorialView } from "../model/steps";
import { TutorialGuide } from "./TutorialGuide";
import type { Tutorial } from "./useTutorial";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));

const find = (name: string) =>
  root.querySelector<HTMLElement>(`[data-testid='zen-tutorial${name}']`);
const step = (id: string) => TUTORIAL.find((item) => item.id === id)!;

function tutorialAt(id: string, extra: Partial<Tutorial> = {}): Tutorial {
  return {
    app: "chrome",
    step: step(id),
    previous: undefined,
    number: 2,
    count: 5,
    withShortcuts: (text) => text,
    opened: false,
    loaded: true,
    space: "demo",
    since: 0,
    tabOpened: vi.fn(),
    ...{ start: vi.fn(), stop: vi.fn(), next: vi.fn(), back: vi.fn() },
    ...extra,
  };
}

async function show(
  tutorial: Tutorial,
  view: Partial<TutorialView> = {},
  place: TutorialPlace = "search",
  onStep?: () => void,
) {
  await act(async () =>
    render(
      <TutorialGuide
        tutorial={tutorial}
        place={place}
        view={{ ...EMPTY_VIEW, ...view }}
        onStep={onStep}
      />,
      root,
    ),
  );
}

describe("TutorialGuide", () => {
  it("shows nothing while the tutorial is not running", async () => {
    await show(tutorialAt("find", { step: undefined }));
    expect(find("")).toBeNull();
  });

  it("asks only for Next when there is nothing to do", async () => {
    const tutorial = tutorialAt("welcome");
    await show(tutorial);
    expect(find("-task")).toBeNull();
    expect(find("-next")!.textContent).toBe("Next");
    find("-next")!.click();
    expect(tutorial.next).toHaveBeenCalled();
  });

  it("sees the user do a step, and keeps it done after they undo it", async () => {
    const tutorial = tutorialAt("todos");
    await show(tutorial, { todos: 3 });
    expect(find("-next")!.textContent).toBe("Skip");
    await show(tutorial, { todos: 4 });
    expect(find("-task")!.dataset.done).toBeDefined();
    expect(find("-next")!.textContent).toBe("Next");
    await show(tutorial, { todos: 3 });
    expect(find("-next")!.textContent).toBe("Next");
    expect(tutorial.next).not.toHaveBeenCalled();
  });

  it("hands over each step that comes up, with what it fills in", async () => {
    const onStep = vi.fn();
    await show(tutorialAt("welcome"), {}, "search", onStep);
    await vi.waitFor(() => expect(onStep).toHaveBeenCalledWith(step("welcome")));
    await show(tutorialAt("filters"), {}, "search", onStep);
    await vi.waitFor(() => expect(onStep).toHaveBeenCalledWith(step("filters")));
    expect(onStep).toHaveBeenCalledTimes(2);
    expect(step("filters").prefill).toBe("is:pinned");
  });

  it("says in the search that it went on in the side panel", async () => {
    await show(tutorialAt("panel"));
    expect(find("")!.textContent).toContain("On to the side panel");
    await show(tutorialAt("panel"), {}, "panel");
    expect(find("")!.textContent).toContain("Your side panel");
  });

  it("opens the link of a message as a tab from elsewhere", async () => {
    const tutorial = tutorialAt("reuse");
    await show(tutorial);
    expect(find("-message")!.textContent).toContain("Sam");
    find("-link")!.click();
    expect(tutorial.tabOpened).toHaveBeenCalledOnce();
    await show(tutorialAt("reuse", { opened: true, app: "zen" }));
    expect(find("-message")).toBeNull();
    expect(find("")!.textContent).toContain("Still one Pizza");
  });

  it("leaves an opened tab to Chrome's popup; the next search that opens goes on", async () => {
    const from = tutorialAt("open");
    await show(from);
    const opened = tutorialAt("open", { opened: true });
    await show(opened);
    expect(find("")).toBeNull();
    expect(opened.next).not.toHaveBeenCalled();
    render(null, root);
    await show(opened);
    expect(opened.next).toHaveBeenCalledOnce();
    // Back, and another tab opened from this same search: that is for the popup again.
    await show(from);
    await show(opened);
    expect(opened.next).toHaveBeenCalledOnce();
  });

  it("goes on in the search itself in Zen, which comes back over the tab", async () => {
    const opened = tutorialAt("open", { opened: true, app: "zen" });
    await show(opened);
    expect(find("")!.textContent).toContain("There is your rabbit");
    expect(find("-ring")).toBeNull();
    expect(find("-task")).toBeNull();
    expect(find("-next")!.textContent).toBe("Next");
    expect(opened.next).not.toHaveBeenCalled();
  });

  it("stays out of the side panel until its own steps", async () => {
    await show(tutorialAt("find"), {}, "panel");
    expect(find("")).toBeNull();
  });

  it("ends on the settings page, and elsewhere says how to get there", async () => {
    const sendMessage = vi.fn(async () => undefined);
    Object.assign(globalThis, { browser: { runtime: { sendMessage } } });
    const tutorial = tutorialAt("finish", { number: 5, previous: step("agents") });
    await show(tutorial, {}, "search");
    expect(find("")?.textContent).toContain("Settings");
    expect(find("-next")).toBeNull();
    expect(find("-stop")).not.toBeNull();
    find("-settings")!.click();
    expect(sendMessage).toHaveBeenCalledWith({ type: "openSettings" });

    await show(tutorial, {}, "settings");
    expect(find("-next")?.textContent).toBe("Finish");
    expect(find("-back")).toBeNull();
    find("-next")!.click();
    expect(tutorial.next).toHaveBeenCalledOnce();

    // The settings page has nothing to say about the other steps.
    await show(tutorialAt("find"), {}, "settings");
    expect(find("")).toBeNull();
  });
});
