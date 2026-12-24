import * as v from "valibot";

/** `storage.session`, like the rules the tokens are in: both end with the browser. */
const STORAGE_KEY = "hostRouteTokens";
const tokensSchema = v.fallback(v.record(v.string(), v.string()), {});

/** The secret names under which the helper knows tabs, by Deck tab id. */
export interface RouteTokens {
  /** Makes the ones that do not exist yet, and forgets every other tab's. */
  of(deckIds: readonly string[]): Promise<Record<string, string>>;
}

export function sessionRouteTokens(): RouteTokens {
  return {
    async of(deckIds) {
      const stored = await browser.storage.session.get(STORAGE_KEY);
      const known = v.parse(tokensSchema, stored[STORAGE_KEY]);
      const tokens = Object.fromEntries(
        deckIds.map((id) => [id, known[id] ?? crypto.randomUUID()]),
      );
      if (JSON.stringify(tokens) !== JSON.stringify(known)) {
        await browser.storage.session.set({ [STORAGE_KEY]: tokens });
      }
      return tokens;
    },
  };
}
