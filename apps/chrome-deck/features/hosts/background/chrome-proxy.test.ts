import { describe, expect, it, vi } from "vitest";
import { chromeProxySetting } from "./chrome-proxy";

function mockProxy(levelOfControl: string, data?: string) {
  const set = vi.fn(async () => undefined);
  const clear = vi.fn(async () => undefined);
  const get = vi.fn(async () => ({
    levelOfControl,
    value: data ? { mode: "pac_script", pacScript: { data } } : { mode: "system" },
  }));
  Object.assign(globalThis, { browser: { proxy: { settings: { get, set, clear } } } });
  return { set, clear };
}

describe("chromeProxySetting", () => {
  it("installs a mandatory script, and only when it changed", async () => {
    const fresh = mockProxy("controllable_by_this_extension");
    await chromeProxySetting().set("A");
    expect(fresh.set).toHaveBeenCalledWith({
      scope: "regular",
      value: { mode: "pac_script", pacScript: { data: "A", mandatory: true } },
    });

    const same = mockProxy("controlled_by_this_extension", "A");
    await chromeProxySetting().set("A");
    expect(same.set).not.toHaveBeenCalled();
    await chromeProxySetting().set("B");
    expect(same.set).toHaveBeenCalledOnce();
  });

  it("clears only a setting that may be ours", async () => {
    const untouched = mockProxy("controllable_by_this_extension");
    await chromeProxySetting().set(undefined);
    expect(untouched.clear).not.toHaveBeenCalled();

    const ours = mockProxy("controlled_by_this_extension", "A");
    await chromeProxySetting().set(undefined);
    expect(ours.clear).toHaveBeenCalledOnce();
  });
});
