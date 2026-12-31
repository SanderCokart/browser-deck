import { describe, expect, it } from "vitest";
import type { TabInfo } from "@browser-deck/deck/shared/messaging/protocol";
import { rowLabels, rowTitle } from "./labels";

const row = (domId: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: null,
  domId,
  title: domId,
  url: `https://x.test/${domId}`,
  favIconUrl: "",
  windowId: 1,
  ...extra,
});
describe("rowTitle", () => {
  it("prefers the user's label, then the title, then the address", () => {
    expect(rowTitle(row("a", { customLabel: "Mine" }))).toBe("Mine");
    expect(rowTitle(row("a", { title: "" }))).toBe("https://x.test/a");
  });
});

describe("rowLabels", () => {
  const pin = row("p", {
    pinned: true,
    customLabel: "Tube",
    pinnedUrl: "https://x.test/p",
    title: "YouTube",
    loaded: true,
  });

  it("a named pin at its pinned page shows its name", () => {
    expect(rowLabels(pin)).toEqual({ main: "Tube" });
  });

  it("browsed elsewhere, it shows the live title and the name on hover", () => {
    expect(rowLabels({ ...pin, url: "https://google.test/", title: "Google" })).toEqual({
      main: "Google",
      hover: "Tube",
    });
  });

  it("an unnamed tab shows its title", () => {
    expect(rowLabels(row("n"))).toEqual({ main: "n" });
  });
});
