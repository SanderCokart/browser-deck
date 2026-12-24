import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { contrast, hexToHsv, hsvToHex, isLightColor, lighten } from "./color";
import { frameStyle, textureImage } from "./frame-style";
import { isPlainLook, PLAIN_LOOK, spaceLookSchema } from "./space-look";

const AUTO = { accentColor: "auto", chassisColor: "auto", panelColor: "auto", textColor: "auto" };

describe("colours", () => {
  it("survive the way to the wheel and back", () => {
    for (const hex of ["#000000", "#ffffff", "#ff0000", "#5b3fa6", "#12ab9c", "#fde047"]) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
    expect(hexToHsv("#0000ff")).toEqual({ h: 240, s: 1, v: 1 });
  });

  it("say which text reads on them", () => {
    expect(["#fde047", "#e8e8e5", "#12ab9c"].map(isLightColor)).toEqual([true, true, true]);
    expect(["#5b3fa6", "#000000", "#1e3a8a"].map(isLightColor)).toEqual([false, false, false]);
  });
});

describe("a space's look", () => {
  it("only takes a plain hex colour", () => {
    const look = { texture: "grain", strength: 10, scale: 100 };
    expect(v.is(spaceLookSchema, { ...look, color: "#5b3fa6" })).toBe(true);
    expect(v.is(spaceLookSchema, { ...look, color: "url(https://example.com)" })).toBe(false);
    expect(v.parse(spaceLookSchema, { texture: "fur", strength: 900, scale: 1 })).toEqual(
      PLAIN_LOOK,
    );
  });

  it("is plain without a colour or a visible texture", () => {
    expect(isPlainLook(PLAIN_LOOK)).toBe(true);
    expect(isPlainLook({ ...PLAIN_LOOK, texture: "dots", strength: 0 })).toBe(true);
    expect(isPlainLook({ ...PLAIN_LOOK, texture: "dots", strength: 5 })).toBe(false);
    expect(isPlainLook({ ...PLAIN_LOOK, color: "#5b3fa6" })).toBe(false);
  });

  it("leaves the theme alone without a colour", () => {
    const settings = { ...AUTO, chassisColor: "#123456" };
    expect(frameStyle("dark", settings, undefined).style["--zs-chassis"]).toBe("#123456");
    const textured = frameStyle("dark", settings, { ...PLAIN_LOOK, texture: "lines" });
    expect(textured.theme).toBe("dark");
    expect(textured.style["--zs-chassis"]).toBe("#123456");
    expect(textured.style["--zs-texture"]).toContain("data:image/svg+xml");
  });

  it("wins from the theme's frame, and picks light or dark to match", () => {
    const settings = {
      ...AUTO,
      chassisColor: "#123456",
      panelColor: "#222222",
      textColor: "#eeeeee",
    };
    const pale = frameStyle("dark", settings, { ...PLAIN_LOOK, color: "#fde047" });
    expect(pale.theme).toBe("light");
    expect(pale.style["--zs-chassis"]).toBe("#fde047");
    // The panels go along with the frame.
    expect(pale.style["--zs-card"]).toBe("#feec91");
    // Picked for a dark theme.
    expect(pale.style).not.toHaveProperty("--zs-ink-1");
    const deep = frameStyle("dark", settings, { ...PLAIN_LOOK, color: "#5b3fa6" });
    expect(deep.theme).toBe("dark");
    expect(deep.style["--zs-ink-1"]).toBe("#eeeeee");
  });

  it("keeps the accent readable as small text", () => {
    for (const accentColor of ["auto", "#7c3aed"]) {
      for (const color of ["#4c2f8f", "#1f5f5b", "#f2c46d", "#ffd9a0", "#777777"]) {
        const { style } = frameStyle("dark", { ...AUTO, accentColor }, { ...PLAIN_LOOK, color });
        const ink = style["--zs-red-ink"]!;
        expect(contrast(ink, color)).toBeGreaterThanOrEqual(4.4);
        expect(contrast(ink, style["--zs-card"]!)).toBeGreaterThanOrEqual(4.4);
      }
    }
    expect(contrast("#000000", lighten("#000000", 1))).toBeCloseTo(21);
  });

  it("draws the texture larger, and looks saved without a size at 100%", () => {
    const tile = (scale: number) =>
      decodeURIComponent(textureImage({ texture: "dots", strength: 50, scale }, "dark")!);
    expect(tile(100)).toContain('width="10" height="10" viewBox="0 0 10 10"');
    expect(tile(250)).toContain('width="25" height="25" viewBox="0 0 10 10"');
    expect(v.parse(spaceLookSchema, { texture: "dots", strength: 50 }).scale).toBe(100);
  });

  it("draws nothing at strength 0", () => {
    expect(textureImage({ ...PLAIN_LOOK, texture: "grit", strength: 0 }, "dark")).toBeUndefined();
    expect(textureImage(PLAIN_LOOK, "dark")).toBeUndefined();
  });
});
