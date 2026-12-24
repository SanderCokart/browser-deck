import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { loadEmoji, loadLucide, searchEmoji, searchNamed, type EmojiEntry } from "./icon-catalog";
import { ICON_REF_MAX, lucideRef, parseIconRef, typedEmoji } from "./icon-ref";
import { iconNodesSchema } from "./saved-icons";

const entries: EmojiEntry[] = [
  { emoji: "😀", name: "grinning face", extra: ["Smileys & Emotion"] },
  { emoji: "🚀", name: "rocket", extra: ["Travel & Places"] },
  { emoji: "🐶", name: "dog face", extra: ["Animals & Nature"] },
  { emoji: "🐕", name: "dog", extra: ["Animals & Nature"] },
  { emoji: "🏠", name: "house", extra: ["Travel & Places"] },
];
const found = (query: string) => searchEmoji(entries, query).map((entry) => entry.emoji);

describe("searching icons", () => {
  it("lists everything in order for an empty query", () => {
    expect(found("  ")).toEqual(entries.map((entry) => entry.emoji));
  });

  it("matches word starts, exact names first", () => {
    expect(found("dog")).toEqual(["🐕", "🐶"]);
    expect(found("fa")).toEqual(["😀", "🐶"]);
    expect(found("og")).toEqual([]);
  });

  it("falls back to the extra words, after name matches", () => {
    expect(found("travel")).toEqual(["🚀", "🏠"]);
    expect(found("places house")).toEqual(["🏠"]);
  });

  it("offers a typed or pasted emoji as-is", () => {
    expect(typedEmoji(" 🦊 ")).toBe("🦊");
    expect(typedEmoji("fox")).toBeUndefined();
    expect(found("🦊")).toEqual(["🦊"]);
  });

  it("finds real emoji in Unicode's list", async () => {
    const all = await loadEmoji();
    expect(all.length).toBeGreaterThan(1000);
    expect(searchEmoji(all, "rocket")[0]?.emoji).toBe("🚀");
  });

  it("finds Lucide's icons by name and by what they stand for", async () => {
    const all = await loadLucide();
    expect(all.length).toBeGreaterThan(2000);
    expect(searchNamed(all, "git branch")[0]?.id).toBe("git-branch");
    expect(searchNamed(all, "deploy").map((icon) => icon.id)).toContain("rocket");
  });

  it("can save and name every Lucide icon", async () => {
    for (const { id, nodes } of await loadLucide()) {
      expect(v.is(iconNodesSchema, nodes), id).toBe(true);
      expect(parseIconRef(lucideRef(id))).toEqual({ kind: "lucide", name: id });
      expect(lucideRef(id).length).toBeLessThanOrEqual(ICON_REF_MAX);
    }
  });
});
