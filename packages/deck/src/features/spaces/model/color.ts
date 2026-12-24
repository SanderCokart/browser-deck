/** Hue in degrees, saturation and value from 0 to 1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const sixth =
    range === 0
      ? 0
      : max === r
        ? ((g - b) / range + 6) % 6
        : max === g
          ? (b - r) / range + 2
          : (r - g) / range + 4;
  return { h: sixth * 60, s: max === 0 ? 0 : range / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (offset: number) => {
    const at = (offset + h / 60) % 6;
    const value = v - v * s * Math.max(0, Math.min(at, 4 - at, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

/** WCAG relative luminance, from 0 to 1. */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whether black text reads better on the colour than white (WCAG contrast). */
export function isLightColor(hex: string): boolean {
  return luminance(hex) > 0.179;
}

/** WCAG contrast of two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** The colour, with only as much black or white as text needs on `background` (4.5:1). */
export function readableOn(hex: string, background: string): string {
  const end = isLightColor(background) ? 0 : 1;
  for (let share = 0; share < 1; share += 0.05) {
    const color = mixToward(end, hex, share);
    if (contrast(color, background) >= 4.5) return color;
  }
  return mixToward(end, hex, 1);
}

/** The colour with a share (0 to 1) of black (0) or white (1) in it. */
function mixToward(end: 0 | 1, hex: string, share: number): string {
  return `#${channels(hex)
    .map((value) =>
      Math.round((value + (end - value) * share) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** The colour with a share (0 to 1) of white in it. */
export function lighten(hex: string, share: number): string {
  return mixToward(1, hex, share);
}
