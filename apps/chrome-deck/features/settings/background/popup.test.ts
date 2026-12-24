import { beforeEach, describe, expect, it, vi } from "vitest";
import { openSettingsPopup } from "./popup";

const create = vi.fn(async (_options: Record<string, unknown>) => ({ id: 7 }));
const update = vi.fn(async (_id: number, _options: Record<string, unknown>) => ({}));
let open: { windowId: number }[];

beforeEach(() => {
  create.mockClear();
  update.mockClear();
  open = [];
  Object.assign(globalThis, {
    browser: {
      runtime: { getURL: (path: string) => `chrome-extension://x${path}` },
      tabs: { query: async () => open },
      windows: { create, update },
    },
  });
});

describe("openSettingsPopup", () => {
  it("opens settings.html as a sized popup window, not Chrome's options dialog", async () => {
    await openSettingsPopup();
    expect(create).toHaveBeenCalledWith({
      ...{ url: "chrome-extension://x/settings.html", type: "popup", focused: true },
      ...{ width: 940, height: 820 },
    });
  });

  it("brings back the window that is open, also after the worker slept", async () => {
    open = [{ windowId: 7 }];
    await openSettingsPopup();
    expect(update).toHaveBeenCalledWith(7, { focused: true, width: 940, height: 820 });
    expect(create).not.toHaveBeenCalled();
  });
});
