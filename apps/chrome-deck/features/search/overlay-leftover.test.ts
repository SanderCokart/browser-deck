import { afterEach, describe, expect, it, vi } from "vitest";
import { OVERLAY_HOST_ID } from "./overlay-host";
import { removeLeftoverOverlays } from "./overlay-leftover";

afterEach(() => vi.unstubAllGlobals());

describe("searches left open by a reload", () => {
  it("are removed from every loaded tab, past pages that allow no scripts", async () => {
    const remove = vi.fn();
    const getElementById = vi.fn(() => ({ remove }));
    vi.stubGlobal("document", { getElementById });
    const visited: number[] = [];
    await removeLeftoverOverlays({
      tabs: async () => [{ id: 1 }, { id: 2 }, { id: 3, discarded: true }, {}, { id: 4 }],
      execute: async ({ target, func, args }) => {
        visited.push(target.tabId);
        if (target.tabId === 1) throw new Error("Cannot access a chrome:// URL");
        func(...args);
      },
    });
    expect(visited).toEqual([1, 2, 4]);
    expect(getElementById).toHaveBeenCalledWith(OVERLAY_HOST_ID);
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
