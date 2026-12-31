// The apps compile this file too, and only see the declaration through it.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./lucide.d.ts" />
import lucide from "lucide-static/icon-nodes.json";
import {
  lucideRef,
  parseIconRef,
  typedEmoji,
} from "@browser-deck/deck/features/icons/model/icon-ref";
import type { IconDrawing } from "@browser-deck/deck/features/icons/model/icon-drawing";

export const SPACE_ICON_HELP =
  'An emoji, a Lucide icon name such as "shopping-cart", or an icon as the get_space_icon tool of either Deck returned it. Empty removes the icon.';

export interface SpaceIconInput {
  icon: string;
  path?: string | undefined;
  image?: string | undefined;
}

/** What a set-icon command carries: the reference, with the drawing a Deck may lack. */
export function spaceIcon({ icon, path, image }: SpaceIconInput): {
  icon: string;
  drawing?: IconDrawing;
} {
  const text = icon.trim();
  const ref = parseIconRef(text);
  if (ref.kind === "zen") return { icon: text, ...(path ? { drawing: { path } } : {}) };
  if (ref.kind === "image") return { icon: text, ...(image ? { drawing: { image } } : {}) };
  if (ref.kind === "text" && (!text || typedEmoji(text))) return { icon: text };

  const name = ref.kind === "lucide" ? ref.name : text.toLowerCase().replace(/[\s_]+/g, "-");
  const nodes = Object.hasOwn(lucide, name) ? lucide[name] : undefined;
  if (!nodes) {
    const words = name.split("-").filter((word) => word.length > 2);
    const near = Object.keys(lucide)
      .filter((id) => words.some((word) => id.includes(word)))
      .slice(0, 12);
    throw new Error(
      `No Lucide icon is called "${name}".${near.length > 0 ? ` Close: ${near.join(", ")}.` : ""}`,
    );
  }
  return { icon: lucideRef(name), drawing: { nodes: nodes as never } };
}
