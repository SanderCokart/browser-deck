import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOM_ICONS_KEY, SAVED_ICONS_KEY, ZEN_ICONS_KEY } from "../model/saved-icons";
import { DeckIcon } from "./DeckIcon";
import { IconPicker, ZenIconPicker } from "./IconPicker";

type Listener = (changes: Record<string, { newValue: unknown }>, area: string) => void;
let stored: Record<string, unknown>;
let root: HTMLElement;

beforeEach(() => {
  stored = {};
  const listeners = new Set<Listener>();
  Object.assign(globalThis, {
    browser: {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => {
            Object.assign(stored, values);
            for (const [key, newValue] of Object.entries(values)) {
              for (const listener of listeners) listener({ [key]: { newValue } }, "local");
            }
          },
        },
        onChanged: {
          addListener: (listener: Listener) => listeners.add(listener),
          removeListener: (listener: Listener) => listeners.delete(listener),
        },
      },
    },
  });
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  render(null, root);
  root.remove();
});

const byId = <T extends HTMLElement>(id: string) =>
  root.querySelector<T>(`[data-testid='zen-icon-${id}']`);
const cells = () => root.querySelectorAll("[role='option']");
const tab = (name: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("[role='radio']")]
    .find((radio) => radio.textContent?.startsWith(name))!
    .click();
const search = () => root.querySelector<HTMLInputElement>("[data-testid$='picker-search']")!;
function type(text: string) {
  search().value = text;
  search().dispatchEvent(new InputEvent("input", { bubbles: true }));
}

async function open(props: { value?: string } = {}) {
  const onPick = vi.fn();
  render(<IconPicker title="Icon" onPick={onPick} onCancel={vi.fn()} {...props} />, root);
  await vi.waitFor(() => expect(root.textContent).not.toContain("Loading"));
  return onPick;
}

describe("IconPicker", () => {
  it("only draws the icons in view", async () => {
    await open();
    expect(cells().length).toBeGreaterThan(20);
    expect(cells().length).toBeLessThan(150);
    expect(Number(cells()[0]!.getAttribute("aria-setsize"))).toBeGreaterThan(2000);
  });

  it("saves the drawing of a picked icon before handing it over", async () => {
    const onPick = await open();
    type("rocket");
    await vi.waitFor(() => expect(byId("lucide:rocket")).toBeTruthy());
    byId("lucide:rocket")!.click();
    await vi.waitFor(() => expect(onPick).toHaveBeenCalledWith("lucide:rocket"));
    expect(stored[SAVED_ICONS_KEY]).toHaveProperty("rocket");
  });

  it("picks with the arrow keys and Enter", async () => {
    const onPick = await open({ value: "🚀" });
    const press = async (key: string) => {
      search().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve));
    };
    const second = cells()[1]!.getAttribute("aria-label");
    await press("ArrowDown");
    await press("ArrowRight");
    const active = document.getElementById(search().getAttribute("aria-activedescendant")!);
    expect(active?.getAttribute("aria-label")).toBe(second);
    root.querySelector("form")!.requestSubmit();
    await vi.waitFor(() => expect(onPick).toHaveBeenCalledWith(active!.textContent));
  });

  it("goes to the emoji for a pasted one", async () => {
    await open();
    type("🦊");
    await vi.waitFor(() => expect(byId("🦊")).toBeTruthy());
  });

  it("starts with Zen's own icons for a Zen space, and only there", async () => {
    stored[ZEN_ICONS_KEY] = { rocket: "M1 1 2 2Z", "globe-1": "M3 3 4 4Z", bad: "url(x)" };
    await open();
    expect(root.textContent).not.toContain("Zen");
    render(null, root);

    const onPick = vi.fn();
    render(<ZenIconPicker title="Icon" onPick={onPick} onCancel={vi.fn()} />, root);
    await vi.waitFor(() => expect(cells()).toHaveLength(2));
    type("globe");
    await vi.waitFor(() => expect(cells()).toHaveLength(1));
    byId("zen:globe-1")!.click();
    await vi.waitFor(() => expect(onPick).toHaveBeenCalledWith("zen:globe-1"));
  });

  it("deletes one of the user's images", async () => {
    stored[CUSTOM_ICONS_KEY] = { a1: { name: "logo", data: "data:image/png;base64,AAAA" } };
    const onPick = await open();
    tab("Yours");
    await vi.waitFor(() => expect(byId("image:a1")).toBeTruthy());
    byId("delete")!.click();
    await vi.waitFor(() => expect(root.textContent).toContain("Click an image to delete it"));
    byId("image:a1")!.click();
    await vi.waitFor(() => expect(stored[CUSTOM_ICONS_KEY]).toEqual({}));
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("DeckIcon", () => {
  it("draws saved icons and images, and falls back for a deleted one", async () => {
    stored[SAVED_ICONS_KEY] = { x: [["path", { d: "M1 1" }]] };
    stored[CUSTOM_ICONS_KEY] = { a1: { name: "", data: "data:image/png;base64,AAAA" } };
    stored[ZEN_ICONS_KEY] = { bell: "M9 9Z" };
    render(
      <>
        <DeckIcon icon="lucide:x" />
        <DeckIcon icon="image:a1" />
        <DeckIcon icon="zen:bell" />
        <DeckIcon icon="image:gone" fallback="plain" />
        <DeckIcon icon="🚀" />
      </>,
      root,
    );
    await vi.waitFor(() => expect(root.querySelector("svg path")?.getAttribute("d")).toBe("M1 1"));
    await vi.waitFor(() => expect(root.querySelector("img")?.src).toContain("AAAA"));
    await vi.waitFor(() => expect(root.querySelector("path[d='M9 9Z']")).toBeTruthy());
    expect(root.textContent).toBe("plain🚀");
  });
});
