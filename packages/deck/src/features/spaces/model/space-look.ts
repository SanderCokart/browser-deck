import * as v from "valibot";

export const FRAME_TEXTURES = ["none", "grain", "grit", "dots", "lines"] as const;
export const SCALE_MIN = 50;
export const SCALE_MAX = 400;
export type FrameTexture = (typeof FRAME_TEXTURES)[number];

/** How a Deck space paints the frame of the windows that show it. */
export const spaceLookSchema = v.object({
  /** Replaces the theme's Frame colour; absent leaves that in charge. */
  color: v.optional(v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i))),
  texture: v.fallback(v.picklist(FRAME_TEXTURES), "none"),
  /** How strongly the texture shows, in percent. */
  strength: v.fallback(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100)), 40),
  /** How large the texture is drawn, in percent. */
  scale: v.fallback(
    v.pipe(v.number(), v.integer(), v.minValue(SCALE_MIN), v.maxValue(SCALE_MAX)),
    100,
  ),
});
export type SpaceLook = v.InferOutput<typeof spaceLookSchema>;

export const PLAIN_LOOK: SpaceLook = { texture: "none", strength: 40, scale: 100 };

/** Whether the look changes nothing, so there is nothing to keep. */
export const isPlainLook = (look: SpaceLook) =>
  !look.color && (look.texture === "none" || look.strength === 0);

export const sameLook = (a: SpaceLook | undefined, b: SpaceLook | undefined) =>
  a?.color === b?.color &&
  a?.texture === b?.texture &&
  a?.strength === b?.strength &&
  a?.scale === b?.scale;
