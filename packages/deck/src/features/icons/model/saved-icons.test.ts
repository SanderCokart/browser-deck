import { beforeEach, describe, expect, it } from "vitest";
import {
  addCustomIcon,
  CUSTOM_ICONS_KEY,
  CUSTOM_ICONS_MAX,
  parseCustomIcons,
  parseSavedIcons,
  removeCustomIcon,
  SAVED_ICONS_KEY,
  saveLucideIcon,
} from "./saved-icons";

const PNG = "data:image/png;base64,AAAA";
let stored: Record<string, unknown>;

beforeEach(() => {
  stored = {};
  Object.assign(globalThis, {
    browser: {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => void Object.assign(stored, values),
        },
      },
    },
  });
});

describe("saved icons", () => {
  it("keeps the drawing of each picked icon", async () => {
    expect(await saveLucideIcon("x", [["path", { d: "M1 1" }]])).toBe("lucide:x");
    await saveLucideIcon("y", [["circle", { cx: 1, cy: 1, r: 1 }]]);
    expect(Object.keys(parseSavedIcons(stored[SAVED_ICONS_KEY]))).toEqual(["x", "y"]);
  });

  it("drops drawings with anything but shapes", () => {
    expect(
      parseSavedIcons({
        ok: [["path", { d: "M1 1" }]],
        script: [["script", {}]],
        handler: [["path", { onload: "alert(1)" }]],
        empty: [],
      }),
    ).toEqual({ ok: [["path", { d: "M1 1" }]] });
  });
});

describe("the user's own images", () => {
  it("are added and removed", async () => {
    const ref = await addCustomIcon({ name: " logo ", data: PNG });
    const [[id, icon]] = Object.entries(parseCustomIcons(stored[CUSTOM_ICONS_KEY])) as [
      [string, unknown],
    ];
    expect(ref).toBe(`image:${id}`);
    expect(icon).toEqual({ name: "logo", data: PNG });
    await removeCustomIcon(id);
    expect(stored[CUSTOM_ICONS_KEY]).toEqual({});
  });

  it("are only small PNG or WebP data", async () => {
    await expect(
      addCustomIcon({ name: "x", data: "data:image/svg+xml;base64,AAAA" }),
    ).rejects.toThrow("could not be turned into an icon");
    await expect(addCustomIcon({ name: "x", data: "https://example.com/a.png" })).rejects.toThrow();
  });

  it("stop at the limit", async () => {
    stored[CUSTOM_ICONS_KEY] = Object.fromEntries(
      Array.from({ length: CUSTOM_ICONS_MAX }, (_, index) => [
        `i${index}`,
        { name: "", data: PNG },
      ]),
    );
    await expect(addCustomIcon({ name: "x", data: PNG })).rejects.toThrow("Delete one first");
  });
});
