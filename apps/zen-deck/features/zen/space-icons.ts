import { debugWarn } from "@browser-deck/core/debug";
import { parseIconRef } from "@browser-deck/deck/features/icons/model/icon-ref";
import {
  CUSTOM_ICONS_KEY,
  parseCustomIcons,
  parseSavedIcons,
  parseZenIcons,
  SAVED_ICONS_KEY,
  ZEN_ICONS_KEY,
  type IconNodes,
} from "@browser-deck/deck/features/icons/model/saved-icons";
import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";
import { getZenTabsApi } from "@/features/zen/api";

const escapeXml = (value: string | number) =>
  String(value).replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Zen only tints its own icons. Its `context-fill` is ignored in ours, which then
 * vanish, so they follow light and dark by themselves.
 */
const LINE_STYLE =
  "<style>svg{color:#4a4a50}@media(prefers-color-scheme:dark){svg{color:#e6e6ea}}</style>";

function lucideSvg(nodes: IconNodes): string {
  const shapes = nodes.map(
    ([tag, attributes]) =>
      `<${tag} ${Object.entries(attributes)
        .map(([name, value]) => `${name}="${escapeXml(value)}"`)
        .join(" ")}/>`,
  );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE_STYLE}${shapes.join("")}</svg>`
  );
}

const imageSvg = (data: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="${escapeXml(data)}" width="24" height="24"/></svg>`;

/**
 * An icon as Zen keeps it. A drawing travels inside the value, so Zen shows it
 * without Zen Deck too; the end names it, for reading it back, and makes Zen
 * take it for an image.
 */
export async function zenIconValue(icon: string): Promise<string> {
  const ref = parseIconRef(icon);
  if (ref.kind === "text") return ref.text;
  if (ref.kind === "zen") return `chrome://browser/skin/zen-icons/selectable/${ref.name}.svg`;
  const stored = await browser.storage.local.get([SAVED_ICONS_KEY, CUSTOM_ICONS_KEY]);
  const nodes = ref.kind === "lucide" && parseSavedIcons(stored[SAVED_ICONS_KEY])[ref.name];
  const image = ref.kind === "image" && parseCustomIcons(stored[CUSTOM_ICONS_KEY])[ref.id];
  const svg = nodes ? lucideSvg(nodes) : image ? imageSvg(image.data) : undefined;
  if (!svg) throw new Error("That icon is no longer there.");
  return `data:image/svg+xml,${encodeURIComponent(svg)}#zen-deck=${icon.trim()}.svg`;
}

/** Keeps a copy of Zen's own icons for the search, which cannot read them itself. */
export async function storeZenIcons(): Promise<void> {
  try {
    const icons = parseZenIcons(await getZenTabsApi()?.listSpaceIcons?.());
    if (Object.keys(icons).length > 0) await browser.storage.local.set({ [ZEN_ICONS_KEY]: icons });
  } catch (error) {
    debugWarn(`${LOG_PREFIX} Could not read Zen's icons:`, formatError(error));
  }
}
