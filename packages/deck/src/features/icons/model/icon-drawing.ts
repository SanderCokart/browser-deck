import * as v from "valibot";

/** What an icon's drawing may hold. No browser APIs: the MCP servers use it too. */

const IMAGE_DATA_MAX = 40_000;

// prettier-ignore
const DRAWING_ATTRIBUTES = [
  "d", "points", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r",
  "x1", "x2", "y1", "y2", "fill",
] as const;
const drawingValue = v.union([v.number(), v.pipe(v.string(), v.maxLength(4_000))]);

/** Only shapes and their sizes, since a backup or another program can write storage too. */
export const iconNodesSchema = v.pipe(
  v.array(
    v.tuple([
      v.picklist(["path", "rect", "circle", "line", "ellipse", "polyline", "polygon"]),
      v.record(v.picklist(DRAWING_ATTRIBUTES), drawingValue),
    ]),
  ),
  v.minLength(1),
);
export type IconNodes = v.InferOutput<typeof iconNodesSchema>;

/** One of Zen's own icons: a path on a 512 grid. */
export const zenIconSchema = v.pipe(
  v.string(),
  v.regex(/^[\d\s,.eMLHVCSQTAZ+-]+$/i),
  v.maxLength(20_000),
);

export const imageDataSchema = v.pipe(
  v.string(),
  v.maxLength(IMAGE_DATA_MAX),
  v.regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/),
);

/**
 * An icon that comes from outside, by MCP. A reference (`icon-ref.ts`) only names a
 * drawing, so the drawing comes with it wherever this browser may not have it.
 */
export const iconDrawingSchema = v.union([
  v.strictObject({ nodes: iconNodesSchema }),
  v.strictObject({ path: zenIconSchema }),
  v.strictObject({ image: imageDataSchema }),
]);
export type IconDrawing = v.InferOutput<typeof iconDrawingSchema>;
