import { SPACE_ICON_HELP, spaceIcon } from "@browser-deck/mcp-bridge/space-icon";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v4";
import * as v from "valibot";
import {
  chromeCustomTodoSchema,
  chromeForgeDetectionSchema,
  chromeTabSummarySchema,
  chromeTimerSummarySchema,
  chromeTodoSummarySchema,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import {
  overlayFolderInfoSchema,
  spaceInfoSchema,
  TRAFFIC_LIGHTS,
} from "@browser-deck/deck/shared/messaging/protocol";
import type { ChromeBridge } from "./bridge";
import { applyPatchTree, type PatchTreeNode } from "./patch-tree";
import { buildTabListView, TAB_FIELDS, TAB_GROUPINGS } from "./tab-view";

const deckTabId = z.string().min(1).describe("Deck tab ID from chrome_list_tabs");
const deckTabIds = z.array(deckTabId).min(1).max(200).describe("Deck tab IDs from chrome_list_tabs");
const spaceId = z.string().min(1).describe("Space ID from chrome_list_tabs");
const spaceIds = z.array(spaceId).min(1).max(200).describe("Space IDs from chrome_list_tabs");
const folderId = z.string().min(1).describe("Folder ID from chrome_list_folders or chrome_list_tabs");
const folderIds = z.array(folderId).min(1).max(200).describe("Folder IDs from chrome_list_folders");
const folderName = z.string().trim().min(1).max(120).describe("Folder name");
const spaceName = z.string().trim().min(1).max(120).describe("Space name");
const webUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((url) => /^https?:\/\//i.test(url), "Only http and https URLs can be opened.")
  .describe("http or https URL to open");

// Strict: a field Chrome Deck does not have fails instead of being ignored.
const tabPatch = z.strictObject({
  type: z.literal("tab"),
  id: deckTabId.optional().describe("Existing Deck tab to patch; omit to create"),
  name: z.string().trim().max(200).optional().describe("Set or overwrite the tab name"),
  url: webUrl.optional().describe("Required when creating a tab"),
  spaceId: spaceId.optional().describe("Explicit space; nested children inherit this"),
  folderId: folderId.optional().describe("Explicit folder; nested children inherit this"),
  essential: z.boolean().optional().describe("Mark or unmark the tab as essential after moving"),
  pinned: z
    .boolean()
    .optional()
    .describe("Pin or unpin the tab (move it across the divider). Tabs in a folder take the folder's section; essential overrides this"),
});

const folderPatch: z.ZodType<Extract<PatchTreeNode, { type: "folder" }>> = z.lazy(() =>
  z.strictObject({
    type: z.literal("folder"),
    id: folderId.optional().describe("Existing folder to patch; omit to create"),
    name: folderName.optional().describe("Set or overwrite the folder name"),
    spaceId: spaceId.optional(),
    pinned: z
      .boolean()
      .optional()
      .describe("Section for a new folder: pinned (default) or normal"),
    children: z.array(z.union([tabPatch, folderPatch])).optional(),
  }),
);

const spacePatch = z.strictObject({
  type: z.literal("space"),
  id: spaceId.optional().describe("Existing space to patch; omit to create"),
  name: spaceName.optional().describe("Set or overwrite the space name"),
  children: z.array(z.union([tabPatch, folderPatch])).optional(),
});

const patchTreeNode = z.union([spacePatch, tabPatch, folderPatch]);

const readOnly = { readOnlyHint: true };
const writes = { readOnlyHint: false, destructiveHint: false };
const destructive = { readOnlyHint: false, destructiveHint: true };
// Opening an existing space or folder again changes nothing.
const idempotentWrites = { ...writes, idempotentHint: true };

type Annotations = { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };

function asText(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function asError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

/**
 * Registers the MCP tools. Each tool validates its input with zod for the
 * agent, then forwards bridge commands; the extension validates them again
 * with valibot before touching Deck state. Tabs are addressed by Deck id
 * throughout, loaded or not.
 */
export function registerChromeTools(server: McpServer, bridge: ChromeBridge): void {
  /** A tool that runs several bridge commands and returns `run`'s result as JSON. */
  const workflow = <Shape extends z.ZodRawShape>(
    name: string,
    description: string,
    input: z.ZodObject<Shape>,
    annotations: Annotations,
    run: (args: z.output<z.ZodObject<Shape>>) => Promise<unknown>,
  ) => {
    // The SDK's callback type is conditional on the shape, which TypeScript
    // cannot resolve inside this generic helper; the concrete shape keeps it sound.
    server.registerTool(
      name,
      { description, inputSchema: input.shape as z.ZodRawShape, annotations },
      async (raw: unknown) => {
        try {
          return asText(await run(input.parse(raw)));
        } catch (error) {
          return asError(error);
        }
      },
    );
  };

  /** A tool that forwards exactly one bridge command. */
  const tool = <Shape extends z.ZodRawShape>(
    name: string,
    description: string,
    shape: Shape,
    annotations: Annotations,
    toCommand: (args: z.output<z.ZodObject<Shape>>) => ChromeBridgeCommand,
  ) =>
    workflow(name, description, z.object(shape), annotations, (args) =>
      bridge.request(toCommand(args)),
    );

  const fetchSpaces = async () =>
    v.parse(v.array(spaceInfoSchema), await bridge.request({ type: "listSpaces" }));
  const fetchFolders = async () =>
    v.parse(v.array(overlayFolderInfoSchema), await bridge.request({ type: "listFolders" }));
  const fetchTabs = async (filter: { spaceId?: string; folderId?: string }) =>
    v.parse(
      v.array(chromeTabSummarySchema),
      await bridge.request({ type: "listTabs", ...filter }),
    );

  server.registerTool(
    "chrome_status",
    {
      description:
        "Whether Chrome Deck is connected, and if not why (version, port held). Call first if other chrome_ tools fail.",
      annotations: readOnly,
    },
    async () => {
      try {
        return asText(await bridge.status());
      } catch (error) {
        return asError(error);
      }
    },
  );

  workflow(
    "chrome_list_tabs",
    'List Deck tabs, loaded and unloaded. Result always has totals (totalTabs, essentialTabs, tabsBySpace — empty spaces included). fields: "counts" | "titles" | "titles_urls" | "full". groupBy: "space" | "folder" | "none". Address tabs by deckId. Use latest IDs; they change if a tab is reopened.',
    z.object({
      spaceId: spaceId.optional(),
      folderId: folderId.optional(),
      fields: z
        .enum(TAB_FIELDS)
        .default("titles_urls")
        .describe(
          'Detail per tab: "counts" (no tabs, only totals per space and folder; a cheap first call), "titles", "titles_urls", or "full" (Deck and Chrome ids, name, loaded, pinned URL, folder path, window)',
        ),
      groupBy: z
        .enum(TAB_GROUPINGS)
        .default("space")
        .describe('"space" (default), "folder" (space, then folder), or "none" for a flat list'),
    }),
    readOnly,
    async (input) => {
      const [tabs, spaces] = await Promise.all([
        fetchTabs({ spaceId: input.spaceId, folderId: input.folderId }),
        fetchSpaces(),
      ]);
      return buildTabListView(tabs, spaces, {
        fields: input.fields,
        groupBy: input.groupBy,
        filtered: Boolean(input.spaceId || input.folderId),
      });
    },
  );

  workflow(
    "chrome_list_folders",
    'Folders (including empty), with space, section and parentId, in the order they are shown. path names the folders it is in, as "Work / Docs". beforeId is the tab or folder right after it in the same list.',
    z.object({}),
    readOnly,
    async () => {
      const folders = await fetchFolders();
      const byId = new Map(folders.map((folder) => [folder.id, folder]));
      const pathOf = (folder: (typeof folders)[number]): string => {
        const parent = folder.parentId ? byId.get(folder.parentId) : undefined;
        return parent ? `${pathOf(parent)} / ${folder.name}` : folder.name;
      };
      return folders.map((entry) => ({ ...entry, path: pathOf(entry) }));
    },
  );

  workflow(
    "chrome_open_tab",
    "Open a URL in a new tab and show it. Only url is needed: it lands in the current space. No other call is needed first. active: false opens it in the background.",
    z.object({
      url: webUrl,
      name: z.string().trim().min(1).max(200).optional().describe("Omit to keep the page title"),
      spaceId: spaceId.optional().describe("Omit for the current space"),
      folderId: folderId.optional(),
      pinned: z.boolean().default(false),
      active: z.boolean().default(true),
    }),
    writes,
    async (input) => {
      // A tab for another space is opened in the background and shown once it is there.
      const elsewhere = Boolean(input.spaceId || input.folderId);
      const opened = v.parse(
        v.object({ deckTabId: v.string(), chromeTabId: v.nullable(v.number()) }),
        await bridge.request({
          type: "openTab",
          url: input.url,
          ...(input.spaceId ? { spaceId: input.spaceId } : {}),
          ...(input.folderId ? { folderId: input.folderId } : {}),
          active: input.active && !elsewhere,
          pinned: input.pinned && !input.folderId,
        }),
      );
      if (input.name) {
        await bridge.request({ type: "renameTab", deckTabId: opened.deckTabId, label: input.name });
      }
      if (input.active && elsewhere) {
        await bridge.request({ type: "activateTab", deckTabId: opened.deckTabId });
      }
      return { deckId: opened.deckTabId, chromeTabId: opened.chromeTabId, url: input.url };
    },
  );

  tool(
    "chrome_activate_tab",
    "Focus a tab (loads it first if unloaded; switches space and window if needed).",
    { deckTabId },
    writes,
    (input) => ({ type: "activateTab", deckTabId: input.deckTabId }),
  );

  tool(
    "chrome_close_tab",
    "Delete Deck tabs entirely, loaded or not (pins and essentials included). To unload instead, use chrome_unload_tab.",
    { deckTabIds },
    destructive,
    (input) => ({ type: "closeTabs", deckTabIds: input.deckTabIds }),
  );

  tool(
    "chrome_unload_tab",
    "Unload tabs: the Chrome tab goes away and the Deck row stays (dimmed, keeping name, timers and todos).",
    { deckTabIds },
    writes,
    (input) => ({ type: "unloadTabs", deckTabIds: input.deckTabIds }),
  );

  tool(
    "chrome_delete_folder",
    "Delete folders AND every folder and tab in them (loaded tabs close too). This cannot be undone except via Reopen in Chrome Deck.",
    { folderIds },
    destructive,
    (input) => ({ type: "deleteFolder", folderIds: input.folderIds }),
  );

  tool(
    "chrome_delete_space",
    "Delete spaces and their tabs (essentials kept). Cannot delete the last space.",
    { spaceIds },
    destructive,
    (input) => ({ type: "deleteSpace", spaceIds: input.spaceIds }),
  );

  tool(
    "chrome_get_space_icon",
    "A space's icon, with its drawing where another browser would need it: pass all of it to the other Deck's set_space_icon to copy the icon.",
    { spaceId },
    readOnly,
    (input) => ({ type: "getSpaceIcon", spaceId: input.spaceId }),
  );

  tool(
    "chrome_set_space_icon",
    "Set a space's icon, or remove it with an empty one.",
    {
      spaceId,
      icon: z.string().max(64).describe(SPACE_ICON_HELP),
      path: z.string().max(20_000).optional().describe("With a zen: icon, its path"),
      image: z.string().max(40_000).optional().describe("With an image: icon, its data URL"),
    },
    idempotentWrites,
    ({ spaceId, ...icon }) => ({ type: "setSpaceIcon", spaceId, ...spaceIcon(icon) }),
  );

  tool(
    "chrome_move_tab",
    "Move a tab or folder directly after another tab or folder in the same space section or folder. To move it into a folder or to another space, use chrome_apply_patch.",
    {
      id: z.string().min(1).describe("Deck tab ID or folder ID to move"),
      targetId: z.string().min(1).describe("The tab or folder to end up after"),
    },
    idempotentWrites,
    (input) => ({
      type: "moveItemAfter",
      id: input.id,
      targetId: input.targetId,
    }),
  );

  tool(
    "chrome_get_pinned_url",
    "Stored restore URL of a pinned/essential tab, plus the page open now.",
    { deckTabId },
    readOnly,
    (input) => ({ type: "getPinnedUrl", deckTabId: input.deckTabId }),
  );

  tool(
    "chrome_set_pinned_url",
    "Set the restore URL of a pinned/essential tab. Does not navigate. http(s) only.",
    { deckTabId, url: webUrl },
    idempotentWrites,
    (input) => ({ type: "setPinnedUrl", deckTabId: input.deckTabId, url: input.url }),
  );

  tool(
    "chrome_replace_pinned_url_with_current",
    "Store the page the pinned/essential tab is showing now as its restore URL (title and icon included).",
    { deckTabId },
    idempotentWrites,
    (input) => ({ type: "replacePinnedUrlWithCurrent", deckTabId: input.deckTabId }),
  );

  workflow(
    "chrome_list_timers",
    "Running tab timers (tab, label, endsAt). Expired timers are omitted.",
    z.object({}),
    readOnly,
    async () =>
      v.parse(v.array(chromeTimerSummarySchema), await bridge.request({ type: "listTimers" })),
  );

  workflow(
    "chrome_set_timer",
    'Set the same timer on tabs. Omit "when" to clear. Same text as the timer field: "45m", "every 25 minutes", "tomorrow at 9am". 1 minute–31 days.',
    z.object({
      deckTabIds,
      when: z.string().trim().min(1).max(100).optional().describe("When it ends; omit to clear"),
    }),
    idempotentWrites,
    async (input) => {
      if (!input.when) {
        return bridge.request({ type: "clearTimer", deckTabIds: input.deckTabIds });
      }
      return bridge.request({ type: "setTimer", deckTabIds: input.deckTabIds, when: input.when });
    },
  );

  workflow(
    "chrome_list_todos",
    "Tabs marked as todo, with title and location.",
    z.object({}),
    readOnly,
    async () =>
      v.parse(v.array(chromeTodoSummarySchema), await bridge.request({ type: "listTodos" })),
  );

  tool(
    "chrome_set_todo",
    'Mark tabs as todo, or "done" to clear them.',
    {
      deckTabIds,
      status: z.enum(["todo", "done"]).default("todo"),
    },
    idempotentWrites,
    (input) => ({ type: "setTodo", deckTabIds: input.deckTabIds, status: input.status }),
  );

  workflow(
    "chrome_list_custom_todos",
    "Tabless todos stored in Chrome Deck (title, timer, status). Not the same as tabs marked todo.",
    z.object({}),
    readOnly,
    async () =>
      v.parse(v.array(chromeCustomTodoSchema), await bridge.request({ type: "listCustomTodos" })),
  );

  tool(
    "chrome_add_custom_todo",
    'Create a tabless todo. Optional "when" is the same timer language as the field: "20m", "every weekday at 9am".',
    {
      title: z.string().trim().min(1).max(200),
      when: z.string().trim().min(1).max(100).optional(),
    },
    writes,
    (input) => ({
      type: "addCustomTodo",
      title: input.title,
      ...(input.when ? { when: input.when } : {}),
    }),
  );

  tool(
    "chrome_delete_custom_todo",
    "Delete tabless todos by id from chrome_list_custom_todos.",
    { ids: z.array(z.string().min(1)).min(1).max(200) },
    destructive,
    (input) => ({ type: "deleteCustomTodo", ids: input.ids }),
  );

  tool(
    "chrome_set_color",
    "Traffic-light color on tabs: red, orange, green, or none to clear. Also shown on chrome_list_tabs.",
    {
      deckTabIds,
      color: z.enum([...TRAFFIC_LIGHTS, "none"]),
    },
    idempotentWrites,
    (input) =>
      input.color === "none"
        ? { type: "setStatus", deckTabIds: input.deckTabIds, light: "none" }
        : { type: "setStatus", deckTabIds: input.deckTabIds, light: input.color },
  );

  workflow(
    "chrome_list_tags",
    "Tag definitions (id, name, color) configured in Chrome Deck settings.",
    z.object({}),
    readOnly,
    async () =>
      v.parse(
        v.array(v.object({ id: v.string(), name: v.string(), color: v.string() })),
        await bridge.request({ type: "listTags" }),
      ),
  );

  tool(
    "chrome_set_tags",
    "Replace the tags on tabs with the given tag IDs from chrome_list_tags ([] clears).",
    {
      deckTabIds,
      tagIds: z.array(z.string().min(1)).max(100),
    },
    idempotentWrites,
    (input) => ({ type: "setTabTags", deckTabIds: input.deckTabIds, tagIds: input.tagIds }),
  );

  workflow(
    "chrome_detect_forge_tabs",
    "Label loaded GitHub/GitLab issue, PR and MR tabs. dryRun previews without renaming. Unloaded tabs are skipped.",
    z.object({
      deckTabIds: z
        .array(deckTabId)
        .max(500)
        .optional()
        .describe("Omit to check every loaded forge tab"),
      dryRun: z.boolean().default(false),
    }),
    writes,
    async (input) =>
      v.parse(
        v.array(chromeForgeDetectionSchema),
        await bridge.request({
          type: "detectForgeTabs",
          ...(input.deckTabIds ? { deckTabIds: input.deckTabIds } : {}),
          dryRun: input.dryRun,
        }),
      ),
  );

  workflow(
    "chrome_apply_patch",
    "Create, rename and move spaces, folders and tabs as a tree. Nested children inherit space/folder. Nodes with id are patched; without id are created (tabs need url; spaces and folders need name). Root nodes without a space land in the current one. Folders nest, five deep at most; children keep the given order, tabs and folders mixed. Does not close or delete. dryRun returns the plan. Use this for renaming, moving and layouts; to just open a page use chrome_open_tab.",
    z.object({
      nodes: z
        .array(patchTreeNode)
        .min(1)
        .max(200)
        .describe("Root nodes; nest folders and tabs under a space"),
      dryRun: z.boolean().default(false),
    }),
    writes,
    async (input) => {
      const [spaces, folders, tabs] = await Promise.all([
        fetchSpaces(),
        fetchFolders(),
        fetchTabs({}),
      ]);
      return applyPatchTree(input.nodes, {
        dryRun: input.dryRun,
        snapshot: {
          spaces: spaces.map((space) => ({ id: space.id, name: space.name })),
          activeSpaceId: spaces.find((space) => space.isActive)?.id,
          folders: folders.map((folder) => ({
            id: folder.id,
            name: folder.name,
            spaceId: folder.spaceId,
            pinned: folder.pinned !== false,
            parentId: folder.parentId,
          })),
          tabs: tabs.map((tab) => ({
            deckId: tab.deckId,
            title: tab.title,
            spaceId: tab.spaceId ?? undefined,
            folderId: tab.folderId ?? undefined,
            essential: tab.essential,
            pinned: tab.pinned,
          })),
        },
        request: (command) => bridge.request(command),
      });
    },
  );
}
