/**
 * An icon as spaces and quick actions store it: an emoji as itself, or a short
 * name for a drawing kept elsewhere (`saved-icons.ts`), so that Deck's state,
 * which is written often, stays small.
 */
export type IconRef =
  | { kind: "lucide"; name: string }
  | { kind: "image"; id: string }
  /** One of Zen Browser's own space icons. */
  | { kind: "zen"; name: string }
  | { kind: "text"; text: string };

/** Room for the longest reference, and for one emoji with its sequences. */
export const ICON_REF_MAX = 64;

const NAMED = /^(lucide|image|zen):([a-z0-9-]+)$/;

export const lucideRef = (name: string) => `lucide:${name}`;
export const zenIconRef = (name: string) => `zen:${name}`;
export const imageRef = (id: string) => `image:${id}`;

export function parseIconRef(icon: string): IconRef {
  const text = icon.trim();
  const [, kind, name] = NAMED.exec(text) ?? [];
  if ((kind === "lucide" || kind === "zen") && name) return { kind, name };
  if (kind === "image" && name) return { kind, id: name };
  return { kind: "text", text };
}

/** Text that is (or starts with) an emoji: offered as-is, for one typed or pasted. */
export function typedEmoji(query: string): string | undefined {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 16) return undefined;
  return /^\p{Extended_Pictographic}/u.test(trimmed) || /^\p{Regional_Indicator}/u.test(trimmed)
    ? trimmed
    : undefined;
}

/** The words a search may find the icon by. */
export function iconSearchText(icon: string): string {
  const ref = parseIconRef(icon);
  if (ref.kind === "image") return "";
  return ref.kind === "text" ? ref.text : ref.name.replaceAll("-", " ");
}
