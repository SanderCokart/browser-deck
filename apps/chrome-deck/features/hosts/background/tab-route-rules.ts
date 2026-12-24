import { HOST_ROUTE_HEADER } from "@browser-deck/deck/shared/messaging/host-helper-protocol";

type Rule = Browser.declarativeNetRequest.Rule;
type ResourceType = `${Browser.declarativeNetRequest.ResourceType}`;

/** An open tab with its own routes. */
export interface TaggedTab {
  tabId: number;
  token: string;
  hostnames: string[];
}

/** Without a list, Chrome leaves the page itself out. */
const RESOURCE_TYPES: ResourceType[] = [
  "main_frame",
  "sub_frame",
  "stylesheet",
  "script",
  "image",
  "font",
  "object",
  "xmlhttprequest",
  "ping",
  "csp_report",
  "media",
  "websocket",
  "webtransport",
  "webbundle",
  "other",
];

/** Exactly the hostnames a route matches: `requestDomains` alone also takes subdomains. */
function urlPattern(hostname: string, scheme: string): string {
  const escaped = (name: string) => name.replaceAll(".", "\\.");
  const host = hostname.startsWith("*.")
    ? `[^/:]+\\.${escaped(hostname.slice(2))}`
    : escaped(hostname);
  return `^${scheme}://${host}[:/]`;
}

/**
 * What Chrome does to the requests of tabs with their own routes: put the tab's
 * token on them for the helper, or block them while the helper could not route
 * them. Blocking keeps a tab from quietly showing the server its route avoids.
 *
 * @param blocked What cannot be routed now: everything without a helper, or
 *   HTTPS to the names without a trusted certificate.
 */
export function tabRouteRules(
  tabs: readonly TaggedTab[],
  blocked: "everything" | readonly string[],
): Rule[] {
  const rules: Omit<Rule, "id">[] = tabs.flatMap(({ tabId, token, hostnames }) =>
    hostnames.flatMap((hostname): Omit<Rule, "id">[] => {
      const condition = (scheme: string): Rule["condition"] => ({
        tabIds: [tabId],
        requestDomains: [hostname.replace(/^\*\./, "")],
        regexFilter: urlPattern(hostname, scheme),
        resourceTypes: RESOURCE_TYPES,
      });
      if (blocked === "everything") {
        return [{ action: { type: "block" }, condition: condition("[a-z]+") }];
      }
      return [
        {
          action: {
            type: "modifyHeaders",
            requestHeaders: [{ header: HOST_ROUTE_HEADER, operation: "set", value: token }],
          },
          condition: condition("[a-z]+"),
        },
        ...(blocked.includes(hostname)
          ? [
              {
                priority: 2,
                action: { type: "block" as const },
                condition: condition("(https|wss)"),
              },
            ]
          : []),
      ];
    }),
  );
  return rules.map((rule, index) => ({ ...rule, id: index + 1 }));
}

/** Replaces every rule at once. Session rules last until Chrome closes. */
export async function setTabRouteRules(rules: Rule[]): Promise<void> {
  const current = await browser.declarativeNetRequest.getSessionRules();
  if (JSON.stringify(current) === JSON.stringify(rules)) {
    return;
  }
  await browser.declarativeNetRequest.updateSessionRules({
    removeRuleIds: current.map((rule) => rule.id),
    addRules: rules,
  });
}
