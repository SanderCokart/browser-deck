import * as v from "valibot";
import { hostOverrideListSchema, hostProxyStatusSchema } from "./protocol";

/**
 * Messages between Chrome Deck and its host helper (`apps/chrome-host-helper`),
 * a program Chrome itself starts through native messaging while a host override
 * is on. The extension sends its enabled groups; the helper answers each time
 * with the state of its loopback proxy.
 */
export const HOST_HELPER_NAME = "com.tabdeck.host_helper";

/**
 * Set in `storage.local` before the editor restarts the extension, so that the
 * worker opens the editor again afterwards.
 */
export const HOST_HELPER_REOPEN_KEY = "reopenHostOverrides";

/** Bump when a message changes, so an older installed helper is asked to be replaced. */
export const HOST_HELPER_PROTOCOL_VERSION = 1;

export const hostHelperRoutesSchema = v.object({
  type: v.literal("routes"),
  id: v.number(),
  /** Replaces the helper's whole table, so it is safe to send again at any time. */
  groups: hostOverrideListSchema,
});

export const hostHelperReportSchema = v.object({
  type: v.literal("report"),
  id: v.number(),
  protocolVersion: v.number(),
  /** The proxy's loopback port; absent while no route is on or when it could not listen. */
  port: v.optional(v.number()),
  proxies: v.array(hostProxyStatusSchema),
  error: v.optional(v.string()),
});

export type HostHelperRoutes = v.InferOutput<typeof hostHelperRoutesSchema>;
export type HostHelperReport = v.InferOutput<typeof hostHelperReportSchema>;
