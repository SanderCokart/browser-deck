import { expect, it, vi } from "vitest";
import { fillKeys } from "@browser-deck/deck/features/tutorial/model/keys";
import { TUTORIAL } from "@browser-deck/deck/features/tutorial/model/steps";

vi.mock("@/features/deck-state/split-view", () => ({ canSplitTabs: () => true }));
const { chromeTutorial } = await import("./app");

it("has a key for everything the texts name", () => {
  const { shortcuts } = chromeTutorial();
  expect(shortcuts.nextSpace).toEqual({ command: "4-next-space", fallback: "Alt+Shift+→" });
  for (const { text, opened } of TUTORIAL) {
    for (const part of [text, opened?.text ?? ""]) {
      const filled = fillKeys(typeof part === "string" ? part : part.chrome, shortcuts, {});
      expect(filled).not.toMatch(/\{\w+\}|``/);
    }
  }
});
