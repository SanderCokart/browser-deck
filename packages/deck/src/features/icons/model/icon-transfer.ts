import type { IconDrawing } from "./icon-drawing";
import { lucideRef, parseIconRef, typedEmoji } from "./icon-ref";
import {
  addCustomIcon,
  CUSTOM_ICONS_KEY,
  parseCustomIcons,
  parseSavedIcons,
  parseZenIcons,
  SAVED_ICONS_KEY,
  saveLucideIcon,
  ZEN_ICONS_KEY,
} from "./saved-icons";

async function readMap<T>(key: string, parse: (raw: unknown) => Record<string, T>) {
  return parse((await browser.storage.local.get(key))[key]);
}

/**
 * Keeps the drawing if this browser lacks it. Resolves to the reference to store;
 * throws, with a message for the agent, when the icon could not be shown.
 */
export async function keepIcon(
  icon: string,
  drawing: IconDrawing | undefined,
  /** Zen draws its own icons from its own files, so one it lacks cannot be added. */
  { isZen }: { isZen: boolean },
): Promise<string> {
  const ref = parseIconRef(icon);
  if (ref.kind === "text") {
    if (ref.text && !typedEmoji(ref.text)) {
      throw new Error(`"${ref.text}" is not an emoji or an icon name.`);
    }
    return ref.text;
  }
  if (ref.kind === "lucide") {
    if (drawing && "nodes" in drawing) return saveLucideIcon(ref.name, drawing.nodes);
    if ((await readMap(SAVED_ICONS_KEY, parseSavedIcons))[ref.name]) return lucideRef(ref.name);
    throw new Error(`The drawing of ${icon} is missing.`);
  }
  if (ref.kind === "zen") {
    const icons = await readMap(ZEN_ICONS_KEY, parseZenIcons);
    if (icons[ref.name]) return icon.trim();
    if (isZen) throw new Error(`Zen has no icon called ${ref.name}.`);
    if (!drawing || !("path" in drawing)) {
      throw new Error(`${icon} is Zen's own icon. Pass its path too, from zen_get_space_icon.`);
    }
    await browser.storage.local.set({ [ZEN_ICONS_KEY]: { ...icons, [ref.name]: drawing.path } });
    return icon.trim();
  }
  const images = await readMap(CUSTOM_ICONS_KEY, parseCustomIcons);
  if (drawing && "image" in drawing) {
    const same = Object.entries(images).find(([, image]) => image.data === drawing.image);
    return same ? `image:${same[0]}` : addCustomIcon({ name: "", data: drawing.image });
  }
  if (images[ref.id]) return icon.trim();
  throw new Error("This browser does not have that image. Pass the image itself too.");
}

/** The icon with the drawing another browser needs to show it. Lucide's are known by name. */
export async function readIcon(
  icon: string | undefined,
): Promise<{ icon: string; path?: string; image?: string }> {
  if (!icon) return { icon: "" };
  const ref = parseIconRef(icon);
  if (ref.kind === "zen") {
    const path = (await readMap(ZEN_ICONS_KEY, parseZenIcons))[ref.name];
    return { icon, ...(path ? { path } : {}) };
  }
  if (ref.kind === "image") {
    const image = (await readMap(CUSTOM_ICONS_KEY, parseCustomIcons))[ref.id]?.data;
    return { icon, ...(image ? { image } : {}) };
  }
  return { icon };
}
