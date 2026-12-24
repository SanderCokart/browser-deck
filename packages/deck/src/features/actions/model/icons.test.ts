import { describe, expect, it } from "vitest";
import { ACTION_ICONS, actionIconById, DEFAULT_ACTION_ICON_ID, isActionIconId } from "./icons";

describe("action icons", () => {
  it("keeps unique ids", () => {
    const ids = ACTION_ICONS.map((icon) => icon.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("falls back to the clock when the id is unknown", () => {
    expect(actionIconById("no-such-icon").id).toBe(DEFAULT_ACTION_ICON_ID);
    expect(isActionIconId("clock")).toBe(true);
    expect(isActionIconId("no-such-icon")).toBe(false);
  });

  it("also takes picked drawings, images and emoji", () => {
    for (const id of ["lucide:rocket", "image:a1-b2", "🚀"]) expect(isActionIconId(id)).toBe(true);
    expect(isActionIconId(`lucide:${"x".repeat(100)}`)).toBe(false);
  });
});
