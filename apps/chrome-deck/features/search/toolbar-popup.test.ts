import { beforeEach, expect, it, vi } from "vitest";
import { openSearchPopup } from "./toolbar-popup";

const calls: unknown[] = [];
const openPopup = vi.fn();
beforeEach(() => {
  calls.length = 0;
  openPopup.mockReset().mockImplementation(async () => void calls.push("open"));
  Object.assign(globalThis, {
    browser: {
      action: { setPopup: async (details: unknown) => void calls.push(details), openPopup },
    },
  });
});

it("gives the button its popup only while opening it", async () => {
  await openSearchPopup(4);
  expect(calls).toEqual([{ tabId: 4, popup: "popup.html" }, "open", { tabId: 4, popup: "" }]);
});

it("can open another page there", async () => {
  await openSearchPopup(4, "popup.html?tutorial");
  expect(calls[0]).toEqual({ tabId: 4, popup: "popup.html?tutorial" });
});

it("frees the button for Settings again when Chrome refuses", async () => {
  openPopup.mockRejectedValue(new Error("no window"));
  await expect(openSearchPopup(undefined)).rejects.toThrow("no window");
  expect(calls.at(-1)).toEqual({ popup: "" });
});
