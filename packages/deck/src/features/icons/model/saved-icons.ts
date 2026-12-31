import * as v from "valibot";
import { iconNodesSchema, imageDataSchema, zenIconSchema, type IconNodes } from "./icon-drawing";
import { imageRef, lucideRef } from "./icon-ref";

export { iconNodesSchema, type IconNodes };

/** The Lucide drawings in use, by name: showing one does not load the whole set. Backed up. */
export const SAVED_ICONS_KEY = "savedIcons";
/** The user's own images, by id. Backed up. */
export const CUSTOM_ICONS_KEY = "customIcons";
/**
 * The icons Zen itself offers for a space, by name, each one path on a 512 grid.
 * Zen Deck reads them from the installed Zen at every start, so they are not backed
 * up. Chrome Deck keeps those that came with a space copied from Zen.
 */
export const ZEN_ICONS_KEY = "zenIcons";

/** Chrome gives an extension 10 MB in all; an image is a few KB. */
export const CUSTOM_ICONS_MAX = 100;
const IMAGE_NAME_MAX = 60;

const customIconSchema = v.object({
  name: v.fallback(v.string(), ""),
  data: imageDataSchema,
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
