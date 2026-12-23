import { hostnameOf } from "@browser-deck/deck/features/hosts/model/host-override";
import type { SeenHost } from "@browser-deck/deck/shared/types";

/** How long a request counts as recently seen; the same window as Zen Deck. */
const SEEN_HOSTS_WINDOW_MS = 5 * 60_000;

export interface PageRequest {
  url: string;
  at: number;
}

/** Runs in the page: Chrome serializes only this function, so it stands alone. */
function collectPageRequests(): PageRequest[] {
  return [
    ...performance.getEntriesByType("navigation"),
    ...performance.getEntriesByType("resource"),
  ].map((entry) => ({ url: entry.name, at: performance.timeOrigin + entry.startTime }));
}

/** Requests grouped by hostname, for the last five minutes. */
export function seenHostsFrom(requests: readonly PageRequest[], now: number): SeenHost[] {
  const hosts = new Map<string, SeenHost>();
  for (const { url, at } of requests) {
    const hostname = /^(https?|wss?):/i.test(url) ? hostnameOf(url) : "";
    if (!hostname || at < now - SEEN_HOSTS_WINDOW_MS) {
      continue;
    }
    const seen = hosts.get(hostname);
    hosts.set(hostname, {
      hostname,
      count: (seen?.count ?? 0) + 1,
      lastSeen: Math.max(seen?.lastSeen ?? 0, at),
    });
  }
  return [...hosts.values()];
}

/**
 * The hostnames a tab contacted recently, read from the page's own resource
 * timings when asked. That needs no `webRequest` permission and does not wake
 * the worker for every request.
 */
export async function getSeenHosts(tabId: number): Promise<SeenHost[]> {
  try {
    const frames = await browser.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: collectPageRequests,
    });
    return seenHostsFrom(
      frames.flatMap((frame) => frame.result ?? []),
      Date.now(),
    );
  } catch {
    // chrome:// pages, the Web Store and error pages allow no scripts.
    return [];
  }
}
