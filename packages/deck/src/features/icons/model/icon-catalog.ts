// The apps compile this file too, and only see the declarations through it.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./icon-data.d.ts" />
import type { IconNodes } from "./saved-icons";
import { typedEmoji } from "./icon-ref";

/** Something the picker finds by words: its own name first, then the extra ones. */
export interface Named {
  name: string;
  extra: readonly string[];
}

export interface EmojiEntry extends Named {
  emoji: string;
}

export interface LucideEntry extends Named {
  id: string;
  nodes: IconNodes;
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s:&_-]+/)
    .filter(Boolean);

/**
 * Entries whose words each start with a word of the query, in the given order.
 * The exact name comes first, then names that start with the query, then other
 * names, then those only an extra word finds. An empty query lists everything.
 */
export function searchNamed<T extends Named>(entries: readonly T[], query: string): readonly T[] {
  const words = wordsOf(query);
  if (words.length === 0) return entries;
  const phrase = words.join(" ");
  const ranked: T[][] = [[], [], [], []];
  for (const entry of entries) {
    const inName = wordsOf(entry.name);
    const starts = (parts: readonly string[]) => (word: string) =>
      parts.some((part) => part.startsWith(word));
    if (words.every(starts(inName))) {
      const name = inName.join(" ");
      ranked[name === phrase ? 0 : name.startsWith(phrase) ? 1 : 2]!.push(entry);
    } else if (words.every(starts([...inName, ...entry.extra.flatMap(wordsOf)]))) {
      ranked[3]!.push(entry);
    }
  }
  return ranked.flat();
}

/** A typed or pasted emoji is offered as-is, known or not. */
export function searchEmoji(entries: readonly EmojiEntry[], query: string): readonly EmojiEntry[] {
  const emoji = typedEmoji(query);
  return emoji ? [{ emoji, name: emoji, extra: [] }] : searchNamed(entries, query);
}

/** Unicode's emoji list. Like the drawings, only loaded once a picker opens. */
export async function loadEmoji(): Promise<EmojiEntry[]> {
  const { default: data } = await import("unicode-emoji-json/data-by-emoji.json");
  return Object.entries(data).map(([emoji, { name, group }]) => ({ emoji, name, extra: [group] }));
}

/** Every Lucide icon (ISC licence, `public/licenses/lucide.txt` in each app). */
export async function loadLucide(): Promise<LucideEntry[]> {
  const [{ default: nodes }, { default: tags }] = await Promise.all([
    import("lucide-static/icon-nodes.json"),
    import("lucide-static/tags.json"),
  ]);
  return Object.entries(nodes).map(([id, drawing]) => ({
    id,
    name: id.replaceAll("-", " "),
    extra: tags[id] ?? [],
    nodes: drawing as IconNodes,
  }));
}
