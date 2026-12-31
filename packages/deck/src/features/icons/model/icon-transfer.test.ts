import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepIcon, readIcon } from "./icon-transfer";

let stored: Record<string, unknown>;
const chrome = { isZen: false };
const image = "data:image/png;base64,AAAA";

beforeEach(() => {
  stored = {};
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (values: object) => void Object.assign(stored, values),
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("copying an icon from another browser", () => {
  it("takes one of Zen's icons with its drawing, and gives both back", async () => {
    await expect(keepIcon("zen:cart", { path: "M0 0L1 1" }, chrome)).resolves.toBe("zen:cart");
    await expect(readIcon("zen:cart")).resolves.toEqual({ icon: "zen:cart", path: "M0 0L1 1" });
    // Known by now, so the name is enough.
    await expect(keepIcon("zen:cart", undefined, chrome)).resolves.toBe("zen:cart");
  });

  it("refuses a name whose drawing nobody gave", async () => {
    await expect(keepIcon("zen:cart", undefined, chrome)).rejects.toThrow(/Pass its path/);
    await expect(keepIcon("image:abc", undefined, chrome)).rejects.toThrow(/Pass the image/);
    await expect(keepIcon("lucide:nope", undefined, chrome)).rejects.toThrow(/missing/);
    await expect(keepIcon("just words", undefined, chrome)).rejects.toThrow(/not an emoji/);
    expect(stored).toEqual({});
  });

  it("does not add an icon to Zen, which draws its own", async () => {
    await expect(keepIcon("zen:mine", { path: "M0 0" }, { isZen: true })).rejects.toThrow(
      /Zen has no icon/,
    );
  });

  it("keeps an image once", async () => {
    const first = await keepIcon("image:elsewhere", { image }, chrome);
    expect(first).toMatch(/^image:/);
    await expect(keepIcon("image:elsewhere", { image }, chrome)).resolves.toBe(first);
    await expect(readIcon(first)).resolves.toEqual({ icon: first, image });
  });

  it("takes an emoji, and an empty icon to remove it", async () => {
    await expect(keepIcon("🛒", undefined, chrome)).resolves.toBe("🛒");
    await expect(keepIcon("", undefined, chrome)).resolves.toBe("");
    await expect(readIcon(undefined)).resolves.toEqual({ icon: "" });
  });
});
