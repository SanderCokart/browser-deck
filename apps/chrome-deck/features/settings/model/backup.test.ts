import { describe, expect, it, vi } from "vitest";
import { model, normal, pinned } from "@/features/deck-state/model/test-helpers";
import { importBackup } from "../background/backup";
import { importedSettings } from "@browser-deck/deck/features/settings/model/settings-file";
import { importedContent, parseBackup, serializeBackup } from "./backup";

const NOW = 1_000_000;
const tag = (id: string, name: string) => ({ id, name, color: "red" });
const route = (id: string, ip: string, enabled = true) => ({
  ...{ id, ip, enabled, description: "" },
  hostnames: [`${id}.example.com`],
});
const { state } = model({ tabs: [pinned("p", "s1"), normal("n", "s1")] });
const stored = {
  displaySettings: { fontSize: 16 },
  tagDefinitions: [tag("t1", "Work")],
  globalHostOverrides: [route("a", "10.0.0.1")],
  deckState: { ...state, closedTabs: [normal("gone", "s1")] },
  customTodos: [{ id: "c", title: "Call", createdAt: 1 }],
};
const text = (extra: Record<string, unknown> = {}) =>
  serializeBackup({ ...stored, ...extra }, new Date(NOW));

describe("an export", () => {
  it("leaves out what is given per browser, and tabs that were closed", () => {
    const { data } = parseBackup(
      text({
        mcpBridgeEnabled: true,
        hostCertificatesTrusted: ["a.example.com"],
        "deckTabValues:hostOverrides": {},
      }),
    );
    expect(Object.keys(data).sort()).toEqual(Object.keys(stored).sort());
    expect(data.deckState).toEqual({ ...state, closedTabs: [] });
  });

  it("refuses another file, and one from a newer version", () => {
    expect(() => parseBackup("{}")).toThrow("not a TabDeck export");
    expect(() => parseBackup("nope")).toThrow("not a TabDeck export");
    expect(() => parseBackup(text().replace('"version":1', '"version":2'))).toThrow("newer");
  });

  it("ignores keys a file should not have", () => {
    const forged = text().replace('"data":{', '"data":{"mcpBridgeEnabled":true,');
    expect(parseBackup(forged).data).not.toHaveProperty("mcpBridgeEnabled");
  });
});

describe("importing settings", () => {
  const { data } = parseBackup(text());

  it("adds routes turned off, and keeps the ones here", () => {
    const own = route("own", "10.0.0.9");
    expect(importedSettings({ globalHostOverrides: [own] }, data, "settings").routes).toEqual([
      own,
      { ...route("a", "10.0.0.1"), enabled: false },
    ]);
    const same = importedSettings(
      { globalHostOverrides: [route("b", "10.0.0.1")] },
      data,
      "settings",
    );
    expect(same).not.toHaveProperty("routes");
  });

  it("keeps the tags here, unless everything is replaced", () => {
    const current = { tagDefinitions: [tag("t2", "Home"), tag("t3", "work")] };
    const names = (mode: "settings" | "everything") =>
      importedSettings(current, data, mode).set.tagDefinitions;
    expect(names("settings")).toEqual([tag("t1", "Work"), tag("t2", "Home")]);
    expect(names("everything")).toEqual([tag("t1", "Work")]);
  });
});

describe("importing everything", () => {
  it("drops timers that ended meanwhile, not the todos they were on", () => {
    const todo = { id: "c", title: "Call", createdAt: 1 };
    const timer = (id: string, endAt: number) => ({ id, title: id, createdAt: 1, endAt });
    const { set, remove } = importedContent(
      {
        customTodos: [{ ...todo, endAt: NOW - 1 }],
        tablessTimers: [timer("old", NOW - 1), timer("new", NOW + 1)],
        "deckTabValues:timers": { p: { value: { endAt: 1 } }, n: { value: { endAt: NOW + 1 } } },
      },
      NOW,
    );
    expect(set.customTodos).toEqual([todo]);
    expect(set.tablessTimers).toEqual([timer("new", NOW + 1)]);
    expect(set["deckTabValues:timers"]).toEqual({ n: { value: { endAt: NOW + 1 } } });
    expect(remove).toContain("deckTabValues:labels");
  });

  it("changes nothing for a file without spaces and tabs", async () => {
    const local = { get: vi.fn(async () => ({})), set: vi.fn(async () => undefined) };
    const replaceState = vi.fn(async () => undefined);
    const deps = { local: local as never, replaceState, now: () => NOW };
    const settingsOnly = text({ deckState: undefined });
    await expect(importBackup({ text: settingsOnly, mode: "everything" }, deps)).rejects.toThrow(
      "no spaces and tabs",
    );
    expect(local.set).not.toHaveBeenCalled();
    await importBackup({ text: text(), mode: "settings" }, deps);
    expect(replaceState).not.toHaveBeenCalled();
    await importBackup({ text: text(), mode: "everything" }, deps);
    expect(replaceState).toHaveBeenCalledOnce();
  });
});
