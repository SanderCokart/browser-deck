import { describe, expect, it, vi } from "vitest";
import type { ChromeBridgeCommand } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { applyPatchTree, type PatchSnapshot } from "./patch-tree";

const snapshot: PatchSnapshot = {
  spaces: [{ id: "s1", name: "Work" }],
  folders: [{ id: "f1", name: "Docs", spaceId: "s1", pinned: true }],
  tabs: [
    { deckId: "t1", title: "Alpha", spaceId: "s1", folderId: undefined, essential: false, pinned: false },
    { deckId: "t2", title: "Beta", spaceId: "s1", folderId: "f1", essential: false, pinned: true },
  ],
};

function fakeRequest() {
  const commands: ChromeBridgeCommand[] = [];
  const request = vi.fn(async (command: ChromeBridgeCommand) => {
    commands.push(command);
    if (command.type === "createSpace") return { spaceId: "s-new" };
    if (command.type === "createFolder") return { folderId: "f-new" };
    if (command.type === "openTab") return { deckTabId: "t-new", chromeTabId: 500 };
    return undefined;
  });
  return { request, commands };
}

describe("applyPatchTree (Chrome Deck)", () => {
  it("dry-run plans creates without calling the bridge", async () => {
    const { request } = fakeRequest();
    const { dryRun, results } = await applyPatchTree(
      [
        {
          type: "space",
          name: "Trips",
          children: [
            {
              type: "folder",
              name: "Inbox",
              children: [{ type: "tab", name: "Plan", url: "https://example.com/plan" }],
            },
          ],
        },
      ],
      { dryRun: true, snapshot, request },
    );
    expect(dryRun).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(results.map((r) => r.status)).toEqual(["created", "created", "created"]);
  });

  it("opens a root tab in the current space, without a name", async () => {
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree([{ type: "tab", url: "https://example.com/" }], {
      snapshot: { ...snapshot, activeSpaceId: "s1" },
      request,
    });
    expect(results).toEqual([{ path: "0", type: "tab", status: "created", id: "t-new" }]);
    expect(commands).toEqual([
      {
        type: "openTab",
        url: "https://example.com/",
        spaceId: "s1",
        active: false,
        pinned: false,
      },
    ]);
  });

  it("creates space, folder and tab in order, filing the tab into the new folder", async () => {
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree(
      [
        {
          type: "space",
          name: "Trips",
          children: [
            {
              type: "folder",
              name: "Inbox",
              children: [{ type: "tab", name: "Plan", url: "https://example.com/plan" }],
            },
          ],
        },
      ],
      { snapshot, request },
    );
    expect(commands.map((c) => c.type)).toEqual([
      "createSpace",
      "createFolder",
      "openTab",
      "renameTab",
    ]);
    expect(commands[2]).toMatchObject({ type: "openTab", spaceId: "s-new", folderId: "f-new" });
    expect(results.map((r) => [r.type, r.status, r.id])).toEqual([
      ["space", "created", "s-new"],
      ["folder", "created", "f-new"],
      ["tab", "created", "t-new"],
    ]);
  });

  it("renames and moves an existing tab into a folder", async () => {
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree(
      [{ type: "tab", id: "t1", name: "Alpha renamed", folderId: "f1" }],
      { snapshot, request },
    );
    expect(commands).toContainEqual({ type: "renameTab", deckTabId: "t1", label: "Alpha renamed" });
    expect(commands).toContainEqual({
      type: "moveTabsToFolder",
      deckTabIds: ["t1"],
      folderId: "f1",
    });
    expect(results[0]).toMatchObject({ status: "moved", id: "t1" });
  });

  it("fails unpinning a tab that stays in a pinned folder", async () => {
    const { request } = fakeRequest();
    const { results } = await applyPatchTree(
      [{ type: "tab", id: "t2", pinned: false }],
      { snapshot, request },
    );
    expect(results[0]).toMatchObject({ status: "failed" });
    expect(results[0]?.error).toMatch(/pinned folder/);
    expect(request).not.toHaveBeenCalled();
  });

  it("nests folders, and orders tabs and folders together", async () => {
    const { request, commands } = fakeRequest();
    await applyPatchTree(
      [
        {
          type: "folder",
          id: "f1",
          children: [
            { type: "tab", id: "t2" },
            { type: "folder", name: "Deep", children: [{ type: "tab", id: "t1" }] },
          ],
        },
      ],
      { snapshot, request },
    );
    expect(commands).toEqual([
      { type: "createFolder", name: "Deep", spaceId: "s1", parentId: "f1" },
      { type: "moveTabsToFolder", deckTabIds: ["t1"], folderId: "f-new" },
      { type: "moveItemAfter", id: "f-new", targetId: "t2" },
    ]);
  });

  it("moves an existing folder in and out of another, and leaves one that is there", async () => {
    const nested: PatchSnapshot = {
      ...snapshot,
      folders: [
        ...snapshot.folders,
        { id: "f2", name: "Loose", spaceId: "s1", pinned: true },
        { id: "f3", name: "Inner", spaceId: "s1", pinned: true, parentId: "f1" },
      ],
    };
    const { request, commands } = fakeRequest();
    const { results } = await applyPatchTree(
      [
        { type: "folder", id: "f1", children: [{ type: "folder", id: "f2" }] },
        { type: "space", id: "s1", children: [{ type: "folder", id: "f3" }] },
      ],
      { snapshot: nested, request },
    );
    expect(commands).toContainEqual({
      type: "moveFolder",
      folderId: "f2",
      spaceId: "s1",
      parentId: "f1",
    });
    expect(commands).toContainEqual({ type: "moveFolder", folderId: "f3", spaceId: "s1" });
    expect(results.map((result) => result.status)).toEqual(["patched", "moved", "patched", "moved"]);

    const again = fakeRequest();
    await applyPatchTree(
      [{ type: "folder", id: "f1", children: [{ type: "folder", id: "f3" }] }],
      { snapshot: nested, request: again.request },
    );
    expect(again.commands).toEqual([]);
  });
});
