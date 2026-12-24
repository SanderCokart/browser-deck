import type { ResolvedTheme } from "@browser-deck/ui/theme";
import { themeColorStyle, type ThemeColorSettings } from "../../settings/model/theme-colors";
import { customColor } from "../../settings/model/display-settings";
import { isLightColor, lighten, readableOn } from "./color";
import type { SpaceLook } from "./space-look";

/** A tile of `drawn` pixels, shown at `size`. */
const svgUrl = (size: number, body: string, drawn = size) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${drawn} ${drawn}">${body}</svg>`,
  )}")`;

/**
 * Specks of white and of black, each see-through elsewhere, so they work over any
 * colour. The browser draws the tile once and repeats it.
 */
function noise(size: number, frequency: number, contrast: number, alpha: number): string {
  const specks = (id: string, ink: 0 | 1, seed: number) => {
    const row = `0 0 0 0 ${ink} `;
    // Noise is mostly around a half: only what rises above it becomes a speck.
    const opacity = `${contrast * alpha} 0 0 0 ${-0.5 * contrast * alpha}`;
    return (
      `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="2" seed="${seed}" stitchTiles="stitch"/>` +
      `<feColorMatrix values="${row}${row}${row}${opacity}"/></filter>` +
      `<rect width="${size}" height="${size}" filter="url(#${id})"/>`
    );
  };
  return svgUrl(size, specks("w", 1, 3) + specks("b", 0, 11));
}

/** The texture as a CSS background image, or undefined for none. */
export function textureImage(
  { texture, strength, scale }: Omit<SpaceLook, "color">,
  theme: ResolvedTheme,
): string | undefined {
  if (strength === 0) return undefined;
  // Text lies right on it, so even the strongest texture stays faint.
  const alpha = strength / 100;
  const zoom = scale / 100;
  const ink = theme === "light" ? "#000" : "#fff";
  const opacity = (alpha * 0.4).toFixed(3);
  switch (texture) {
    case "none":
      return undefined;
    case "grain":
      return noise(200 * zoom, 0.8 / zoom, 3, alpha * 0.35);
    case "grit":
      return noise(300 * zoom, 0.4 / zoom, 4, alpha * 0.25);
    case "dots":
      return svgUrl(
        10 * zoom,
        `<circle cx="5" cy="5" r="1.1" fill="${ink}" fill-opacity="${opacity}"/>`,
        10,
      );
    case "lines":
      return svgUrl(
        8 * zoom,
        `<path d="M-2 2l4-4M0 8l8-8M6 10l4-4" stroke="${ink}" stroke-opacity="${opacity}"/>`,
        8,
      );
  }
}

/** `--zs-red-ink` in `styles.css`: the accent for small text. */
const ACCENT_INK: Record<ResolvedTheme, string> = { light: "#d4201a", dark: "#ff5a50" };

const mix = (color: string, percent: number, toward: string) =>
  `color-mix(in srgb, ${color} ${percent}%, ${toward})`;

/**
 * The theme and custom properties for a frame, with what its space changes. A
 * space's colour also decides between light and dark, or text could vanish in it.
 */
export function frameStyle(
  theme: ResolvedTheme,
  settings: ThemeColorSettings,
  look: SpaceLook | undefined,
): { theme: ResolvedTheme; style: Record<string, string> } {
  const color = look?.color;
  const shown = color ? (isLightColor(color) ? "light" : "dark") : theme;
  const panel = color && lighten(color, shown === "light" ? 0.4 : 0.08);
  const style = themeColorStyle(shown, {
    ...settings,
    // The panels, and rows right on the frame, are a lighter shade of it.
    ...(color && panel ? { chassisColor: color, panelColor: panel } : {}),
    // Picked to go with the other theme.
    ...(shown === theme ? {} : { textColor: "auto" }),
  });
  if (color && !style["--zs-ink-1"]) {
    const ink = shown === "light" ? "#000" : "#fff";
    style["--zs-ink-2"] = mix(ink, 80, color);
    style["--zs-ink-3"] = mix(ink, 66, color);
  }
  if (color && panel) {
    // On whichever of the two surfaces it is hardest to read.
    style["--zs-red-ink"] = readableOn(
      customColor(settings.accentColor) ?? ACCENT_INK[shown],
      shown === "light" ? color : panel,
    );
  }
  const image = look && textureImage(look, shown);
  if (image) style["--zs-texture"] = image;
  return { theme: shown, style };
}
