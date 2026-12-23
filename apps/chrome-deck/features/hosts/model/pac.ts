import { CHROME_HOST_PROXY_PORT } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";

/**
 * The PAC script that sends the enabled groups' hostnames to the local
 * host-override proxy and everything else straight out. There is no `DIRECT`
 * fallback for a routed name: while the proxy is down the page fails to load
 * instead of silently reaching the server the user meant to avoid.
 *
 * Which IP a name goes to is the proxy's to know. The script changes only when
 * the set of routed names does. Undefined when no group is on.
 */
export function buildHostOverridePac(
  groups: readonly HostOverrideGroup[],
  port = CHROME_HOST_PROXY_PORT,
): string | undefined {
  const names = [
    ...new Set(groups.filter((group) => group.enabled).flatMap((group) => group.hostnames)),
  ].sort();
  if (names.length === 0) {
    return undefined;
  }
  const exact = Object.fromEntries(
    names.filter((name) => !name.startsWith("*.")).map((name) => [name, 1]),
  );
  // "*.example.com" is kept as ".example.com", which its subdomains end with.
  const suffixes = names.filter((name) => name.startsWith("*.")).map((name) => name.slice(1));
  return `var exact = ${JSON.stringify(exact)};
var suffixes = ${JSON.stringify(suffixes)};
function FindProxyForURL(url, host) {
  host = host.toLowerCase().replace(/\\.$/, "");
  var routed = Object.prototype.hasOwnProperty.call(exact, host);
  for (var i = 0; !routed && i < suffixes.length; i++) {
    routed = host.slice(-suffixes[i].length) === suffixes[i];
  }
  return routed ? "PROXY 127.0.0.1:${port}" : "DIRECT";
}
`;
}
