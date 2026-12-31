import { describe, expect, it } from "vitest";
import { wipeExtensionData } from "./wipe";

async function wipe(synced: boolean, clearSynced = async () => undefined as void) {
  const calls: string[] = [];
  await wipeExtensionData({
    isSynced: async () => synced,
    clearStorage: async () => void calls.push("local"),
    clearSynced: async () => {
      calls.push("account");
      await clearSynced();
    },
    reload: () => void calls.push("reload"),
  });
  return calls;
}

describe("wipeExtensionData", () => {
  it("clears storage then reloads, and leaves an account it does not sync with alone", async () => {
    expect(await wipe(false)).toEqual(["local", "reload"]);
  });

  it("clears the account's copy while syncing, and reloads even if that fails", async () => {
    expect(await wipe(true)).toEqual(["local", "account", "reload"]);
    const failing = async () => Promise.reject(new Error("offline"));
    expect(await wipe(true, failing)).toEqual(["local", "account", "reload"]);
  });
});
