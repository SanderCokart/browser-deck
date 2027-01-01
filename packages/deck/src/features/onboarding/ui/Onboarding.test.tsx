import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchApp, type SearchAppProps } from "../../search/ui/SearchApp";
import { applyPreset, pickComplexityFlags, PRESETS } from "../../settings/model/complexity";
import {
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
} from "../../settings/model/display-settings";
import { SETUP_STEPS } from "../model/steps";
import { Onboarding, type OnboardingProps } from "./Onboarding";

const play = vi.hoisted(() => vi.fn());
const animate = vi.hoisted(() => vi.fn());

vi.mock("motion", () => ({
  animate: (...args: unknown[]) => {
    animate(...args);
    return { stop: vi.fn(), finished: Promise.resolve() };
  },
}));
vi.mock("@browser-deck/ui/sound/engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@browser-deck/ui/sound/engine")>()),
  createSoundEngine: () => ({ play, setVolume: vi.fn() }),
}));

let store: Record<string, unknown>;
const root = document.createElement("div");
document.body.append(root);

beforeEach(() => {
  store = {};
  play.mockClear();
  animate.mockClear();
  const listeners = new Set<(changes: object, area: string) => void>();
  const write = (next: Record<string, unknown>) => {
    const changes = Object.fromEntries(
      Object.keys({ ...store, ...next })
        .filter((key) => JSON.stringify(store[key]) !== JSON.stringify(next[key]))
        .map((key) => [key, { oldValue: store[key], newValue: next[key] }]),
    );
    store = next;
    if (Object.keys(changes).length === 0) return;
    setTimeout(() => listeners.forEach((listener) => listener(changes, "local")));
  };
  Object.assign(globalThis, {
    browser: {
      runtime: {
        sendMessage: vi.fn(async () => ({
          ...{ tabs: [], spaces: [], timers: [], todos: [], statuses: [] },
        })),
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      storage: {
        local: {
          get: async (keys: string | string[]) =>
            structuredClone(
              Object.fromEntries(
                [keys]
                  .flat()
                  .filter((key) => store[key] !== undefined)
                  .map((key) => [key, store[key]]),
              ),
            ),
          set: async (next: object) => write({ ...store, ...structuredClone(next) }),
          remove: async (keys: string[]) =>
            write(Object.fromEntries(Object.entries(store).filter(([key]) => !keys.includes(key)))),
        },
        onChanged: {
          addListener: (listener: () => void) => listeners.add(listener),
          removeListener: (listener: () => void) => listeners.delete(listener),
        },
      },
    },
  });
});
afterEach(() => render(null, root));

function Setup(props: OnboardingProps) {
  return (
    <Onboarding
      {...props}
      productName="Deck"
      agents={(onEnabledChange) => (
        <button type="button" data-testid="agents" onClick={() => onEnabledChange(true)} />
      )}
    />
  );
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  root.querySelector<T>(`[data-testid='${id}']`);
const settings = () => store.displaySettings as DisplaySettings;
const atStep = (id: string) =>
  vi.waitFor(() => expect(byId("zen-setup")?.dataset.step).toBe(id), { timeout: 2000 });

const open = (props: Partial<SearchAppProps> = {}) =>
  act(async () =>
    render(<SearchApp onClose={vi.fn()} layout="newtab" onboarding={Setup} {...props} />, root),
  );
const press = (id: string) => act(async () => byId(id)!.click());
const slide = (id: string, value: string) =>
  act(async () => {
    const input = byId<HTMLInputElement>(id)!;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

/** Opens the setup at a step, with these settings. */
async function openAt(step: string, flags: Partial<DisplaySettings> = {}) {
  store = {
    setupStep: step,
    displaySettings: { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("dev"), ...flags },
  };
  await open();
  await atStep(step);
}

describe("the first-run setup", () => {
  it.each(["newtab", "overlay"] as const)(
    "is what opens first (%s), and saves nothing by itself",
    async (layout) => {
      await open({ layout });
      await atStep("complexity");
      expect(root.querySelector("[data-omnibar]")?.getAttribute("data-omnibar-layout")).toBe(
        "setup",
      );
      expect(byId("zen-search-input")).toBeNull();
      expect(byId<HTMLInputElement>("zen-complexity-preset")!.value).toBe("0");
      // Loaded ahead and hidden, it would get in the way of a backup that is being put back.
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(store).toEqual({});
    },
  );

  it("adds a single switch to Simple, not to the defaults", async () => {
    await open();
    await atStep("complexity");
    await press("zen-complexity-timers");
    await vi.waitFor(() =>
      expect(pickComplexityFlags(settings())).toEqual({ ...PRESETS.simple, timers: true }),
    );
  });

  it("leaves someone who skips it at once with Simple", async () => {
    await open();
    await atStep("complexity");
    await press("zen-setup-exit");
    await vi.waitFor(() => expect(byId("zen-search-input")).not.toBeNull());
    expect(store.complexitySetupDone).toBe(true);
    expect(pickComplexityFlags(settings())).toEqual(PRESETS.simple);
  });

  it("leaves the search alone where the app has none, and for who had it", async () => {
    await open({ onboarding: undefined });
    await vi.waitFor(() => expect(byId("zen-search-input")).not.toBeNull());
    expect(store).toEqual({});
    render(null, root);
    store = { complexitySetupDone: true };
    await open();
    await vi.waitFor(() => expect(byId("zen-search-input")).not.toBeNull());
    expect(byId("zen-setup")).toBeNull();
  });

  it("goes through every step, and back, and then starts the tour", async () => {
    await open();
    await atStep("complexity");
    expect(byId("zen-setup-back")).toBeNull();
    for (const { id } of SETUP_STEPS) {
      await atStep(id);
      if (id === "theme") {
        await press("zen-setup-back");
        await atStep("complexity");
        await press("zen-setup-next");
        await atStep("theme");
      }
      await press("zen-setup-next");
    }
    await vi.waitFor(() => expect(byId("zen-search-input")).not.toBeNull());
    expect(store).toMatchObject({ complexitySetupDone: true, tutorialStep: "welcome" });
  });

  it("can be left at any step, with what was set so far and without the tour", async () => {
    await openAt("size");
    await slide("zen-fontSize", "18");
    await press("zen-setup-exit");
    await vi.waitFor(() => expect(byId("zen-search-input")).not.toBeNull());
    expect(store.complexitySetupDone).toBe(true);
    expect(store.tutorialStep).toBeUndefined();
    expect(settings().fontSize).toBe(18);
  });

  it("is still at the same step after the search was closed", async () => {
    await openAt("sound");
    render(null, root);
    await open();
    await atStep("sound");
  });

  it("puts back what a skipped step changed", async () => {
    await openAt("actions");
    await press("zen-quick-action-copyLink");
    await vi.waitFor(() => expect(store.quickActions).toBeDefined());
    await press("zen-setup-skip");
    await atStep("size");
    expect(store.quickActions).toBeUndefined();

    await slide("zen-fontSize", "20");
    await vi.waitFor(() => expect(settings().fontSize).toBe(20));
    await press("zen-setup-skip");
    await atStep("sound");
    expect(settings().fontSize).toBe(DEFAULT_DISPLAY_SETTINGS.fontSize);
    expect(pickComplexityFlags(settings())).toEqual(PRESETS.dev);
  });

  it("starts from Simple again when the first step is skipped", async () => {
    await open();
    await atStep("complexity");
    await slide("zen-complexity-preset", "3");
    await vi.waitFor(() => expect(settings().todos).toBe(true));
    await press("zen-setup-skip");
    await atStep("theme");
    expect(pickComplexityFlags(settings())).toEqual(PRESETS.simple);
  });
});

describe("previews", () => {
  it("shows the transition on the deck itself, also when another one is chosen", async () => {
    await openAt("theme");
    await press("zen-open-preview");
    const deck = root.querySelector("[data-omnibar]");
    await vi.waitFor(() => {
      const moved = animate.mock.calls.filter(([element]) => element === deck);
      expect(moved.map(([, frames]) => frames.opacity)).toEqual([0, [0, 1]]);
    });
    expect(play.mock.calls.flat()).toEqual(["whoosh-in", "whoosh-out"].reverse());

    animate.mockClear();
    const select = byId<HTMLSelectElement>("zen-open-transition")!;
    await act(async () => {
      select.value = "zoom";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(4));
    expect(animate.mock.calls[1]?.[1]).toMatchObject({ scale: 0 });
    expect(settings().openTransition).toBe("zoom");
  });

  it("only the example follows the size, by slider and by Ctrl and the wheel", async () => {
    await openAt("size");
    const sizeOf = (element: Element | null | undefined) =>
      (element as HTMLElement).style.getPropertyValue("--zen-font-size");
    const stage = root.querySelector("[data-omnibar-stage]");
    const example = () => byId("zen-setup-demo")?.querySelector("[data-zen-ui]");
    await slide("zen-fontSize", "18");
    expect(sizeOf(example())).toBe("18px");
    const wheel = new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true });
    Object.defineProperty(wheel, "ctrlKey", { value: true });
    await act(async () => void byId("zen-setup-demo")!.dispatchEvent(wheel));
    await vi.waitFor(() => expect(sizeOf(example())).toBe("19px"));
    expect(byId<HTMLInputElement>("zen-fontSize")!.value).toBe("19");
    expect(sizeOf(stage)).toBe("14px");
    await press("zen-setup-next");
    await atStep("sound");
    expect(sizeOf(stage)).toBe("19px");
  });

  it("has one of everything that is on to see the gaps by", async () => {
    await openAt("gaps");
    const parts = ["zen-space-grid", "zen-essential-grid", "zen-folder-section", "zen-tab-list"];
    const columns = ["zen-todo-row", "zen-custom-todo-row", "zen-issue-entry"];
    for (const id of [...parts, ...columns]) expect(byId(id), id).not.toBeNull();
    const demo = byId("zen-setup-demo")!;
    const example = demo.querySelector<HTMLElement>("[data-zen-ui]")!;
    expect(example.dataset.boxes).toBeDefined();
    expect(example.inert).toBe(true);
    // Under the mouse its rows light up as in the search, and still do nothing.
    await act(async () => void demo.dispatchEvent(new PointerEvent("pointerenter")));
    expect(example.inert).toBe(false);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    demo.querySelector("[data-testid='zen-search-item']")!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    await act(async () => void demo.dispatchEvent(new PointerEvent("pointerleave")));
    expect(example.inert).toBe(true);
    await slide("zen-tabGap", "28");
    expect(
      demo
        .querySelector<HTMLElement>("[data-zen-ui]")!
        .style.getPropertyValue("--zen-tab-gap-ratio"),
    ).toBe("1");
  });

  it("has folders in folders for who starts on Simple and then wants more", async () => {
    await open();
    await atStep("complexity");
    await slide("zen-complexity-preset", "1");
    await slide("zen-complexity-preset", "0");
    await vi.waitFor(() => expect(settings().groupFolders).toBe(false));
    await slide("zen-complexity-preset", "3");
    for (const id of ["theme", "actions", "size"]) {
      await press("zen-setup-next");
      await atStep(id);
    }
    const folders = [...root.querySelectorAll("[data-testid='zen-folder-section']")];
    expect(
      folders.filter((folder) => folder.parentElement?.closest("[data-folder-id]")),
    ).toHaveLength(2);
  });

  it("plays every sound", async () => {
    await openAt("sound");
    for (const key of root.querySelectorAll<HTMLElement>("[data-testid^='zen-sound-test-']")) {
      key.click();
    }
    await vi.waitFor(() => {
      const heard = new Set(play.mock.calls.flat());
      const all = [
        ...["down", "down-primary", "up", "type", "type-space", "type-big", "type-up", "tick"],
        ...["latch-down", "latch-up", "open", "print-8", "mark", "success", "error"],
      ];
      expect([...heard].sort()).toEqual(all.sort());
    });
  });
});

describe("only what is turned on", () => {
  const switches = () =>
    [...root.querySelectorAll<HTMLInputElement>("[data-testid='zen-setup'] [role='switch']")].map(
      (input) => input.dataset.testid!.replace("zen-", ""),
    );
  const sliders = () =>
    [...root.querySelectorAll<HTMLElement>("[data-testid$='Gap']")].map(
      (input) => input.dataset.testid,
    );

  it("has on Simple the titles, and the gaps of what there is", async () => {
    await openAt("extras", applyPreset("simple"));
    expect(switches()).toEqual(["truncateTabTitles"]);
    render(null, root);
    await openAt("gaps", applyPreset("simple"));
    expect(sliders()).toEqual(["zen-tabGap", "zen-sectionGap"]);
    expect(byId("zen-issue-entry")).toBeNull();
    render(null, root);
    await openAt("actions", applyPreset("simple"));
    expect(switches()).toEqual(["quick-action-copyLink", "quick-action-reload"]);
  });

  it("has on Dev everything, and keeps a switch that was just turned off", async () => {
    await openAt("extras");
    const all = switches();
    expect(all).toHaveLength(12);
    await press("zen-reuseExternalTabs");
    await vi.waitFor(() => expect(settings().reuseExternalTabs).toBe(false));
    expect(switches()).toEqual(all);
  });

  it("adds the agent settings once an agent may connect", async () => {
    await openAt("agents", applyPreset("simple"));
    await press("agents");
    await vi.waitFor(() => expect(settings().mcp).toBe(true));
  });
});
