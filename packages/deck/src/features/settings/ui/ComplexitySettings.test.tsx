import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_DISPLAY_SETTINGS } from "../model/display-settings";
import { applyPreset, CHROME_SETTINGS_CAPABILITIES, matchPreset } from "../model/complexity";
import { ComplexitySettings } from "./ComplexitySettings";

function mount(settings = { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("simple") }) {
  const onChange = vi.fn();
  const root = document.createElement("div");
  document.body.appendChild(root);
  render(<ComplexitySettings settings={settings} onChange={onChange} />, root);
  return {
    root,
    onChange,
    unmount: () => {
      render(null, root);
      root.remove();
    },
  };
}

describe("ComplexitySettings", () => {
  it("keeps room for the longest preset, so the slider does not move while it is dragged", () => {
    for (const preset of ["simple", "enhanced", "pro", "dev"] as const) {
      const { root, unmount } = mount({ ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset(preset) });
      expect(root.querySelector(".zs-readout")?.getAttribute("data-widest")).toBe("ENHANCED");
      unmount();
    }
  });

  it("applies Pro when the slider moves to that preset", () => {
    const { root, onChange, unmount } = mount();
    const slider = root.querySelector<HTMLInputElement>("[data-testid='zen-complexity-preset']")!;
    expect(slider.value).toBe("0");
    expect(slider.max).toBe("3");
    slider.value = "2";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith(applyPreset("pro"));
    unmount();
  });

  it("keeps Custom on the LCD without adding a stop past Dev", () => {
    const simple = { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("simple") };
    const { root, onChange, unmount } = mount(simple);
    root.querySelector<HTMLInputElement>("[data-testid='zen-complexity-timers']")!.click();
    const flags = onChange.mock.calls[0]?.[0];
    unmount();

    const custom = { ...simple, ...flags };
    const shown = mount(custom);
    const slider = shown.root.querySelector<HTMLInputElement>(
      "[data-testid='zen-complexity-preset']",
    )!;
    expect(slider.max).toBe("3");
    expect(slider.value).toBe("0");
    expect(shown.root.textContent).toContain("Custom");
    shown.unmount();
  });

  it("becomes Custom after a checkbox that is not on the preset", () => {
    const simple = { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("simple") };
    const { root, onChange, unmount } = mount(simple);
    root.querySelector<HTMLInputElement>("[data-testid='zen-complexity-timers']")!.click();
    const flags = onChange.mock.calls[0]?.[0];
    expect(flags?.timers).toBe(true);
    expect(flags?.fullscreen).toBe(false);
    expect(matchPreset({ ...simple, ...flags })).toBe("custom");
    unmount();
  });

  it("turns fullscreen on when todos are checked from Spotlight", () => {
    const simple = { ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("simple") };
    const { root, onChange, unmount } = mount(simple);
    root.querySelector<HTMLInputElement>("[data-testid='zen-complexity-todos']")!.click();
    const flags = onChange.mock.calls[0]?.[0];
    expect(flags?.todos).toBe(true);
    expect(flags?.fullscreen).toBe(true);
    unmount();
  });

  it("has fullscreen by itself, between the plain switches and the ones that need it", () => {
    const { root, unmount } = mount();
    const ids = [...root.querySelectorAll("input[type='checkbox']")].map((input) =>
      input.getAttribute("data-testid")?.replace("zen-complexity-", ""),
    );
    expect(ids.slice(-3)).toEqual(["fullscreen", "todos", "forgeTree"]);
    expect(ids).not.toContain("copyLink");
    expect(
      root.querySelectorAll("[data-testid='zen-complexity-window'] input[type='checkbox']"),
    ).toHaveLength(1);
    unmount();
  });

  it("shows the host override and MCP toggles in both browsers", () => {
    const { root, unmount } = mount();
    expect(root.querySelector("[data-testid='zen-complexity-grids']")).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-complexity-hosts']")).toBeTruthy();
    expect(root.querySelector("[data-testid='zen-complexity-mcp']")).toBeTruthy();
    unmount();

    const chrome = document.createElement("div");
    document.body.appendChild(chrome);
    render(
      <ComplexitySettings
        settings={{ ...DEFAULT_DISPLAY_SETTINGS, ...applyPreset("simple") }}
        capabilities={CHROME_SETTINGS_CAPABILITIES}
        onChange={() => undefined}
      />,
      chrome,
    );
    expect(chrome.querySelector("[data-testid='zen-complexity-grids']")).toBeTruthy();
    expect(chrome.querySelector("[data-testid='zen-complexity-hosts']")).toBeTruthy();
    expect(chrome.querySelector("[data-testid='zen-complexity-mcp']")).toBeTruthy();
    expect(chrome.querySelector("[data-testid='zen-complexity-timers']")).toBeTruthy();
    render(null, chrome);
    chrome.remove();
  });
});
