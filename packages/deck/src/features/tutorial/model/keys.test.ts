import { describe, expect, it } from "vitest";
import { fillKeys, setKeys, shownKey } from "./keys";
import { ELSEWHERE } from "./progress";
import { TUTORIAL, ZEN_TUTORIAL, type TutorialStep } from "./steps";

const shortcuts = {
  search: { command: "open", fallback: "Alt+F" },
  nextSpace: { command: "next", fallback: "Alt+Shift+→" },
};

describe("keys in the tutorial", () => {
  it("shows the key that is set, and else the one it starts with", () => {
    const text = "Press `{search}` or `{nextSpace}`.";
    const keys = setKeys(shortcuts, [
      { name: "open", shortcut: "Ctrl+Shift+Left" },
      { name: "next", shortcut: "" },
    ]);
    expect(fillKeys(text, shortcuts, keys)).toBe("Press `Ctrl+Shift+←` or `Alt+Shift+→`.");
    expect(fillKeys(text, shortcuts, {})).toBe("Press `Alt+F` or `Alt+Shift+→`.");
  });

  it("writes arrows as Deck does", () => {
    expect(shownKey("Alt+Shift+Right")).toBe("Alt+Shift+→");
    expect(shownKey("Alt+Shift+Left Arrow")).toBe("Alt+Shift+←");
    expect(shownKey("Ctrl+Alt+E")).toBe("Ctrl+Alt+E");
  });

  const textsOf = (step: TutorialStep, app: "zen" | "chrome") =>
    [step.text, step.opened?.text ?? "", step.task?.text ?? ""].map((text) =>
      typeof text === "string" ? text : text[app],
    );

  it("never has one of Deck's keys written out, as the user can change those", () => {
    const all = [
      ...TUTORIAL.flatMap((step) => [...textsOf(step, "zen"), ...textsOf(step, "chrome")]),
      ...Object.values(ELSEWHERE).map(({ text }) => text),
    ];
    for (const text of all) expect(text).not.toMatch(/Alt\+/);
  });

  it("knows every key Zen's texts name", () => {
    for (const step of TUTORIAL.filter(({ id }) => !id.startsWith("panel"))) {
      for (const text of textsOf(step, "zen")) {
        expect(fillKeys(text, ZEN_TUTORIAL.shortcuts, {})).not.toMatch(/\{\w+\}/);
      }
    }
  });
});
