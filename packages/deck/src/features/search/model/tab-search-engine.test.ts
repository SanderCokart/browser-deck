import { describe, expect, it } from "vitest";
import type { TabInfo } from "../../../shared/types";
import { engineFor, mergeTabSearchEngines } from "./tab-search-engine";

const tab = (id: number, more: Partial<TabInfo> = {}): TabInfo => ({
  id,
  title: "Page",
  url: "https://example.com/",
  favIconUrl: "",
  windowId: 1,
  ...more,
});

describe("the search engine of a tab", () => {
  it("is its own, then the one whose page it shows, then the default", () => {
    const results = { url: "https://duckduckgo.com/?q=rabbits" };
    expect(engineFor(tab(1, { ...results, searchEngine: "kagi" }), "google")).toBe("kagi");
    expect(engineFor(tab(1, results), "google")).toBe("duckduckgo");
    expect(engineFor(tab(1), "bing")).toBe("bing");
    expect(engineFor(undefined, "bing")).toBe("bing");
  });

  it("goes by the Deck id for a tab that is not loaded", () => {
    const merged = mergeTabSearchEngines(
      [tab(5), tab(0, { domId: "deck-a" }), tab(0, { domId: "deck-b" })],
      [
        { tabId: 5, engineId: "bing" },
        { tabId: 0, domId: "deck-b", engineId: "kagi" },
      ],
    );
    expect(merged.map((row) => row.searchEngine)).toEqual(["bing", undefined, "kagi"]);
  });
});
