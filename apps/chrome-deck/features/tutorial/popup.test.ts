import { beforeEach, expect, it, vi } from "vitest";
import { closeTutorialPopup } from "./popup";

let open: string[] = [];
const sendMessage = vi.fn(async () => {
  setTimeout(() => (open = []), 30);
});
beforeEach(() => {
  sendMessage.mockClear();
  Object.assign(globalThis, {
    browser: {
      runtime: {
        getContexts: async () => open.map((documentUrl) => ({ documentUrl })),
        sendMessage,
      },
    },
  });
});

it("is done only when the tour's popup is gone", async () => {
  open = ["chrome-extension://x/popup.html?tutorial"];
  await closeTutorialPopup();
  expect(sendMessage).toHaveBeenCalledOnce();
  expect(open).toEqual([]);
});

it("leaves the search popup alone", async () => {
  open = ["chrome-extension://x/popup.html"];
  await closeTutorialPopup();
  expect(sendMessage).not.toHaveBeenCalled();
});
