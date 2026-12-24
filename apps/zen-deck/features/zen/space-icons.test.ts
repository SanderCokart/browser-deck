import { beforeEach, describe, expect, it } from "vitest";
import {
  CUSTOM_ICONS_KEY,
  SAVED_ICONS_KEY,
  ZEN_ICONS_KEY,
} from "@browser-deck/deck/features/icons/model/saved-icons";
import { storeZenIcons, zenIconValue } from "./space-icons";

let stored: Record<string, unknown>;
let zenTabs: { listSpaceIcons?: () => Promise<Record<string, string>> };

beforeEach(() => {
  stored = {};
  zenTabs = {};
  Object.assign(globalThis, {
    browser: {
      zenTabs,
      storage: {
        local: {
          get: async () => stored,
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    },
  });
});

describe("zenIconValue", () => {
  it("keeps an emoji and points to Zen's own drawings", async () => {
    expect(await zenIconValue(" 🚀 ")).toBe("🚀");
    expect(await zenIconValue("")).toBe("");
    expect(await zenIconValue("zen:globe-1")).toBe(
      "chrome://browser/skin/zen-icons/selectable/globe-1.svg",
    );
  });

  it("puts other drawings in the value, named so they can be read back", async () => {
    stored[SAVED_ICONS_KEY] = { x: [["path", { d: "M1 1", fill: '"><script>' }]] };
    stored[CUSTOM_ICONS_KEY] = { a1: { name: "", data: "data:image/png;base64,AAAA" } };
    const line = await zenIconValue("lucide:x");
    expect(line).toMatch(/^data:image\/svg\+xml,.*#zen-deck=lucide:x\.svg$/);
    const svg = decodeURIComponent(line);
    expect(svg).toContain('d="M1 1"');
    expect(svg).not.toContain("<script>");
    const image = await zenIconValue("image:a1");
    expect(decodeURIComponent(image)).toContain('href="data:image/png;base64,AAAA"');
    expect(image.endsWith("#zen-deck=image:a1.svg")).toBe(true);
  });

  it("refuses a drawing that is gone", async () => {
    await expect(zenIconValue("image:gone")).rejects.toThrow("no longer there");
  });
});

describe("storeZenIcons", () => {
  it("keeps paths only, and what there was when Zen gives none", async () => {
    zenTabs.listSpaceIcons = async () => ({ bell: "M1 1 2 2z", odd: "javascript:1" });
    await storeZenIcons();
    expect(stored[ZEN_ICONS_KEY]).toEqual({ bell: "M1 1 2 2z" });
    zenTabs.listSpaceIcons = async () => ({});
    await storeZenIcons();
    expect(stored[ZEN_ICONS_KEY]).toEqual({ bell: "M1 1 2 2z" });
  });
});
