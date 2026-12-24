import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpaceLook } from "@browser-deck/deck/features/spaces/model/space-look";
import {
  mergeSpaceLooks,
  parseSpaceLooks,
  readSpaceLooks,
  saveSpaceLook,
  SPACE_LOOKS_STORAGE_KEY,
} from "@/features/zen/space-looks";

const look: SpaceLook = { color: "#5b3fa6", texture: "dots", strength: 40, scale: 100 };

describe("space looks", () => {
  let store: Record<string, unknown>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("browser", {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (values: Record<string, unknown>) => {
            Object.assign(store, values);
          }),
        },
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("drops only the entries that are not a look", () => {
    expect(parseSpaceLooks({ a: look, b: { ...look, color: "red" }, c: null })).toEqual({
      a: look,
    });
    expect(parseSpaceLooks(undefined)).toEqual({});
    expect(parseSpaceLooks("nonsense")).toEqual({});
  });

  it("puts each look on its own space", () => {
    const work = { id: "a", name: "Work", isActive: true };
    const home = { id: "b", name: "Home", isActive: false };
    expect(mergeSpaceLooks([work, home], { a: look, gone: look })).toEqual([
      { ...work, look },
      home,
    ]);
  });

  it("saves and forgets one look without touching the others", async () => {
    await saveSpaceLook("a", look);
    await saveSpaceLook("b", { ...look, texture: "none" });
    await saveSpaceLook("a", undefined);
    expect(store[SPACE_LOOKS_STORAGE_KEY]).toEqual({ b: { ...look, texture: "none" } });
  });

  it("keeps both of two looks saved at once", async () => {
    await Promise.all([saveSpaceLook("a", look), saveSpaceLook("b", look)]);
    expect(await readSpaceLooks()).toEqual({ a: look, b: look });
  });

  it("still saves after a write failed", async () => {
    vi.mocked(browser.storage.local.set).mockRejectedValueOnce(new Error("full"));
    await expect(saveSpaceLook("a", look)).rejects.toThrow("full");
    await saveSpaceLook("b", look);
    expect(await readSpaceLooks()).toEqual({ b: look });
  });
});
