import * as v from "valibot";
import {
  hostCertificatesSchema,
  hostOverrideListSchema,
  hostPatternSchema,
  hostProxyStatusSchema,
} from "./protocol";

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
export const HOST_HELPER_PROTOCOL_VERSION = 2;

/**
 * Raise this when the helper itself changed and the messages did not. The
 * installed one keeps working, and the editor offers the new one.
 */
export const HOST_HELPER_RELEASE = 2;

/**
 * The header that names the tab a request comes from. The extension puts it on
 * the requests of tabs with their own routes, and the helper takes it off again
 * before anything leaves this computer.
 */
export const HOST_ROUTE_HEADER = "x-tabdeck-route";

export const hostHelperRoutesSchema = v.object({
  type: v.literal("routes"),
  id: v.number(),
  /** The routes for all tabs. Every message replaces the helper's whole table. */
  groups: hostOverrideListSchema,
  /** Open tabs with their own routes, which win over the ones for all tabs. */
  tabs: v.array(
    v.object({
      /** Random, so a page cannot name another tab. */
      token: v.pipe(v.string(), v.minLength(16)),
      groups: hostOverrideListSchema,
    }),
  ),
  /** Every hostname a tab routes, closed tabs included: these need a certificate for HTTPS. */
  certificateNames: v.array(hostPatternSchema),
});

/** Makes a certificate for `certificateNames` without one and asks the system to trust it. */
export const hostHelperTrustSchema = v.object({
  type: v.literal("trustCertificates"),
  id: v.number(),
});

/** Removes the certificates none of `certificateNames` uses. */
export const hostHelperRemoveSchema = v.object({
  type: v.literal("removeCertificates"),
  id: v.number(),
});

export const hostHelperMessageSchema = v.variant("type", [
  hostHelperRoutesSchema,
  hostHelperTrustSchema,
  hostHelperRemoveSchema,
]);

export const hostHelperReportSchema = v.object({
  type: v.literal("report"),
  id: v.number(),
  protocolVersion: v.number(),
  /** The proxy's loopback port; absent while no route is on or when it could not listen. */
  port: v.optional(v.number()),
  proxies: v.array(hostProxyStatusSchema),
  error: v.optional(v.string()),
  certificates: v.optional(hostCertificatesSchema),
  /** The helper's `HOST_HELPER_RELEASE`; the first ones did not say. */
  release: v.optional(v.number()),
});

export type HostHelperRoutes = v.InferOutput<typeof hostHelperRoutesSchema>;
export type HostHelperMessage = v.InferOutput<typeof hostHelperMessageSchema>;
export type HostHelperReport = v.InferOutput<typeof hostHelperReportSchema>;
