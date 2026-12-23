import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";

/** Nothing listens on port 1, so what is sent here fails to load. */
const REFUSED = "PROXY 127.0.0.1:1";

/**
 * The PAC script that routes the enabled groups' hostnames and sends everything
 * else straight out. Undefined when no group is on.
 *
 * With the helper running, all routed traffic goes to its loopback port. Without
 * it, Chrome itself can only do plain HTTP: naming the group's IP as the "proxy"
 * makes Chrome connect there and ask for the original address, which web servers
 * accept. HTTPS and WebSockets would send such a server a `CONNECT` it does not
 * know, so they need the helper.
 *
 * There is no `DIRECT` fallback for a routed name: when a route cannot work the
 * page fails to load instead of silently reaching the server the user meant to
 * avoid.
 */
export function buildHostOverridePac(
  groups: readonly HostOverrideGroup[],
  helperPort?: number,
): string | undefined {
  const routes = groups
    .filter((group) => group.enabled)
    .flatMap(({ ip, hostnames }) => {
      const address = ip.includes(":") ? `[${ip}]` : ip;
      return hostnames.map((name): [string, string] => [name, address]);
    });
  if (routes.length === 0) {
    return undefined;
  }
  // Exact names win over wildcards, and the first group wins, as in `findHostOverride`.
  const exact = Object.fromEntries(routes.filter(([name]) => !name.startsWith("*.")).reverse());
  // "*.example.com" is kept as ".example.com", which its subdomains end with.
  const suffixes = routes
    .filter(([name]) => name.startsWith("*."))
    .map(([name, address]) => [name.slice(1), address]);
  return `var helper = ${helperPort ? `"PROXY 127.0.0.1:${helperPort}"` : '""'};
var exact = ${JSON.stringify(exact)};
var suffixes = ${JSON.stringify(suffixes)};
function addressOf(host) {
  if (Object.prototype.hasOwnProperty.call(exact, host)) return exact[host];
  for (var i = 0; i < suffixes.length; i++) {
    if (host.slice(-suffixes[i][0].length) === suffixes[i][0]) return suffixes[i][1];
  }
  return "";
}
function FindProxyForURL(url, host) {
  var address = addressOf(host.toLowerCase().replace(/\\.$/, ""));
  if (!address) return "DIRECT";
  if (helper) return helper;
  var http = /^http:\\/\\/[^\\/?#]*?(?::(\\d+))?(?:[\\/?#]|$)/i.exec(url);
  return http ? "PROXY " + address + ":" + (http[1] || "80") : "${REFUSED}";
}
`;
}
