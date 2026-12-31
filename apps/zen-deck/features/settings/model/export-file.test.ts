import { describe, expect, it } from "vitest";
import { describeExport, exportFile, importChanges } from "./export-file";

const NOW = 1_000_000;
const todo = { id: "c", title: "Call", createdAt: 1 };
const look = { color: "#112233" };
const route = { id: "a", ip: "10.0.0.1", enabled: true, description: "", hostnames: ["a.test"] };
const text = (stored: Record<string, unknown>) => exportFile.serialize(stored, new Date(NOW));

describe("Zen Deck's export", () => {
  it("leaves out the AI agent switch, and refuses a TabDeck file", () => {
    const { data } = exportFile.parse(text({ mcpBridgeEnabled: true, customTodos: [todo] }));
    expect(data).toEqual({ customTodos: [todo] });
    expect(() => exportFile.parse(text({}).replace("zendeck", "tabdeck"))).toThrow(
      "This is not a Zen Deck export file.",
    );
  });

  it("offers everything only for a file with todos or timers", () => {
    const has = (stored: Record<string, unknown>) =>
      describeExport(exportFile.parse(text(stored))).hasEverything;
    expect([has({ displaySettings: {} }), has({ customTodos: [todo] })]).toEqual([false, true]);
  });

  it("adds space themes and turned-off routes, and touches todos only for everything", () => {
    const current = { spaceLooks: { here: look }, customTodos: [{ ...todo, id: "own" }] };
    const data = {
      spaceLooks: { there: look },
      globalHostOverrides: [route],
      customTodos: [{ ...todo, endAt: NOW - 1 }],
    };
    const settings = importChanges(current, data, "settings", NOW);
    expect(settings.routes).toEqual([{ ...route, enabled: false }]);
    expect(Object.keys(settings.set)).toEqual(["spaceLooks"]);
    expect(Object.keys(settings.set.spaceLooks as object)).toEqual(["here", "there"]);
    // The timer ended meanwhile; the todo stays.
    expect(importChanges(current, data, "everything", NOW).set.customTodos).toEqual([todo]);
  });
});
