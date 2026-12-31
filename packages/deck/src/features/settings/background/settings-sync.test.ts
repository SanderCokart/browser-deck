import { describe, expect, it } from "vitest";
import {
  SETTINGS_SYNC_ENABLED_KEY,
  SHARED_SYNCED_SETTINGS,
  SYNCED_ICONS_KEY,
} from "../model/settings-sync";
import { reconcileSettings, type SyncAreas } from "./settings-sync";

const reconcile = (areas: SyncAreas) => reconcileSettings(areas, SHARED_SYNCED_SETTINGS);

function area(data: Record<string, unknown> = {}) {
  return {
    data,
    writes: 0,
    async get(keys: string[]) {
      return structuredClone(
        Object.fromEntries(keys.flatMap((k) => (k in data ? [[k, data[k]]] : []))),
      );
    },
    async set(items: Record<string, unknown>) {
      this.writes += 1;
      Object.assign(data, structuredClone(items));
    },
  };
}
const browserWith = (data: Record<string, unknown> = {}) =>
  area({ [SETTINGS_SYNC_ENABLED_KEY]: true, ...data });
const tag = (id: string, name: string) => ({ id, name, color: "red" });

describe("reconcileSettings", () => {
  it("does nothing while it is off", async () => {
    const local = area({ displaySettings: { fontSize: 12 } });
    const sync = area();
    await reconcile({ local, sync });
    expect([sync.data, local.writes]).toEqual([{}, 0]);
  });

  it("carries a change to another browser, and lets the account win for one that joins", async () => {
    const sync = area();
    const first = browserWith({ displaySettings: { fontSize: 12, theme: "dark" } });
    const second = browserWith({ displaySettings: { fontSize: 20 } });
    await reconcile({ local: first, sync });
    await reconcile({ local: second, sync });
    expect(second.data.displaySettings).toEqual({ fontSize: 12, theme: "dark" });

    second.data.displaySettings = { fontSize: 18, theme: "dark" };
    await reconcile({ local: second, sync });
    await reconcile({ local: first, sync });
    expect(first.data.displaySettings).toEqual({ fontSize: 18, theme: "dark" });
  });

  it("writes nothing to the account once they agree, whatever the order of keys", async () => {
    const sync = area();
    const local = browserWith({ displaySettings: { a: 1, b: 2 } });
    await reconcile({ local, sync });
    sync.data.displaySettings = { b: 2, a: 1 };
    await reconcile({ local, sync });
    expect(sync.writes).toBe(1);
  });

  it("puts the tags of a browser that joins with the account's", async () => {
    const sync = area({ tagDefinitions: [tag("1", "Work")] });
    const local = browserWith({ tagDefinitions: [tag("2", "Home")] });
    await reconcile({ local, sync });
    const both = [tag("1", "Work"), tag("2", "Home")];
    expect([local.data.tagDefinitions, sync.data.tagDefinitions]).toEqual([both, both]);
    // From here on a deleted tag stays deleted.
    local.data.tagDefinitions = [tag("2", "Home")];
    await reconcile({ local, sync });
    expect(sync.data.tagDefinitions).toEqual([tag("2", "Home")]);
  });

  it("sends the drawings quick actions use along, and no others", async () => {
    const drawing = [["path", { d: "M0 0" }]];
    const quickActions = {
      builtins: {},
      custom: [
        {
          id: "q",
          title: "Tea",
          tooltip: "",
          iconId: "lucide:coffee",
          command: { type: "openTimer" },
        },
      ],
    };
    const sync = area();
    const first = browserWith({ quickActions, savedIcons: { coffee: drawing, rocket: drawing } });
    const second = browserWith({ savedIcons: { heart: drawing } });
    await reconcile({ local: first, sync });
    expect(Object.keys(sync.data[SYNCED_ICONS_KEY] as object)).toEqual(["coffee"]);
    await reconcile({ local: second, sync });
    expect(Object.keys(second.data.savedIcons as object).sort()).toEqual(["coffee", "heart"]);
  });

  it("says what is too big, and tries again after Chrome refused", async () => {
    const tagDefinitions = Array.from({ length: 200 }, (_, i) => tag(`id-${i}`, `Tag number ${i}`));
    const big = browserWith({ tagDefinitions });
    const sync = area();
    await reconcile({ local: big, sync });
    expect(sync.data).toEqual({});
    expect(big.data.settingsSyncStatus).toEqual({
      error: "Too much to sync: tags. The browser allows 8 KB for each.",
    });

    const local = browserWith({ displaySettings: { fontSize: 12 } });
    const refusing = { ...area(), set: async () => Promise.reject(new Error("quota")) };
    await reconcile({ local, sync: refusing });
    expect(local.data.settingsSyncStatus).toEqual({ error: "The browser could not sync: quota" });
    await reconcile({ local, sync });
    expect(sync.data.displaySettings).toEqual({ fontSize: 12 });
    expect(local.data.settingsSyncStatus).toEqual({});
  });
});
