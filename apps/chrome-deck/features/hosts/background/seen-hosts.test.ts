import { describe, expect, it } from "vitest";
import { seenHostsFrom } from "./seen-hosts";

describe("seenHostsFrom", () => {
  it("counts recent web requests per hostname", () => {
    const now = 1_000_000;
    expect(
      seenHostsFrom(
        [
          { url: "https://app.acme.dev/", at: now - 1000 },
          { url: "https://cdn.acme.dev/a.js", at: now - 900 },
          { url: "https://cdn.acme.dev/b.js", at: now - 800 },
          { url: "https://old.acme.dev/", at: now - 6 * 60_000 },
          { url: "data:text/plain,x", at: now },
          { url: "chrome-extension://abc/x.js", at: now },
        ],
        now,
      ),
    ).toEqual([
      { hostname: "app.acme.dev", count: 1, lastSeen: now - 1000 },
      { hostname: "cdn.acme.dev", count: 2, lastSeen: now - 800 },
    ]);
  });
});
