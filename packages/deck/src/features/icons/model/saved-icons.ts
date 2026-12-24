import * as v from "valibot";
import { imageRef, lucideRef } from "./icon-ref";

/** The Lucide drawings in use, by name: showing one does not load the whole set. Backed up. */
export const SAVED_ICONS_KEY = "savedIcons";
/** The user's own images, by id. Backed up. */
export const CUSTOM_ICONS_KEY = "customIcons";
/**
 * Zen Deck: the icons Zen itself offers for a space, by name, each one path on a
 * 512 grid. Read from the installed Zen at every start, so not backed up.
 */
export const ZEN_ICONS_KEY = "zenIcons";

/** Chrome gives an extension 10 MB in all; an image is a few KB. */
export const CUSTOM_ICONS_MAX = 100;
const IMAGE_DATA_MAX = 40_000;
const IMAGE_NAME_MAX = 60;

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

const customIconSchema = v.object({
  name: v.fallback(v.string(), ""),
  data: v.pipe(
    v.string(),
    v.maxLength(IMAGE_DATA_MAX),
    v.regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/),
  ),
});
export type CustomIcon = v.InferOutput<typeof customIconSchema>;

/** The valid entries of a stored map; one bad entry does not cost the others. */
function parseMap<T>(raw: unknown, schema: v.GenericSchema<unknown, T>): Record<string, T> {
  if (raw == null || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([id, value]) => {
      const parsed = v.safeParse(schema, value);
      return parsed.success ? [[id, parsed.output] as const] : [];
    }),
  );
}

export const parseSavedIcons = (raw: unknown) => parseMap(raw, iconNodesSchema);
const zenIconSchema = v.pipe(v.string(), v.regex(/^[\d\s,.eMLHVCSQTAZ+-]+$/i), v.maxLength(20_000));
export const parseZenIcons = (raw: unknown) => parseMap(raw, zenIconSchema);
export const parseCustomIcons = (raw: unknown) => parseMap(raw, customIconSchema);

async function readKey(key: string): Promise<unknown> {
  return (await browser.storage.local.get(key))[key];
}

/** Keeps the drawing of a picked Lucide icon. Resolves to what to store for it. */
export async function saveLucideIcon(name: string, nodes: IconNodes): Promise<string> {
  const saved = parseSavedIcons(await readKey(SAVED_ICONS_KEY));
  if (!saved[name]) {
    await browser.storage.local.set({ [SAVED_ICONS_KEY]: { ...saved, [name]: nodes } });
  }
  return lucideRef(name);
}

/** Adds an image. Throws with a message for the user when there is no room. */
export async function addCustomIcon(icon: CustomIcon): Promise<string> {
  const icons = parseCustomIcons(await readKey(CUSTOM_ICONS_KEY));
  if (Object.keys(icons).length >= CUSTOM_ICONS_MAX) {
    throw new Error(`You can keep ${CUSTOM_ICONS_MAX} images. Delete one first.`);
  }
  const parsed = v.safeParse(customIconSchema, {
    ...icon,
    name: icon.name.trim().slice(0, IMAGE_NAME_MAX),
  });
  if (!parsed.success) throw new Error("This image could not be turned into an icon.");
  const id = crypto.randomUUID();
  await browser.storage.local.set({ [CUSTOM_ICONS_KEY]: { ...icons, [id]: parsed.output } });
  return imageRef(id);
}

/** What still uses the image goes back to its plain icon. */
export async function removeCustomIcon(id: string): Promise<void> {
  const { [id]: _removed, ...rest } = parseCustomIcons(await readKey(CUSTOM_ICONS_KEY));
  await browser.storage.local.set({ [CUSTOM_ICONS_KEY]: rest });
}
