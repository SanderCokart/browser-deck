/**
 * How an extension finds its MCP server on this computer. An MCP client waits for
 * the connection, so while no server runs the extension looks every second, and
 * backs off only from one that is there but refuses it.
 */
const LOOK_EVERY_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const LOOK_TIMEOUT_MS = 3_000;

/** @param refusals connections in a row that ended without a welcome. */
export function serverRetryDelay(refusals: number): number {
  return Math.min(MAX_BACKOFF_MS, LOOK_EVERY_MS * 2 ** Math.min(refusals, 5));
}

/**
 * Whether anything listens on the port. Browsers delay new WebSockets by seconds
 * after repeated failed ones, so a plain request does the looking. Any answer
 * counts; the MCP server's is 426 Upgrade Required.
 */
export async function serverIsListening(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/`, {
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(LOOK_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}
