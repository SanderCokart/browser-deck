import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { CHROME_DECK_EXTENSION_ID } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { STORE_PUBLIC_KEY } from "./extension-key";

it("gives the extension the id the MCP server trusts", () => {
  // Chrome's rule: the first 32 hex digits of the key's SHA-256, written as a-p.
  const hex = createHash("sha256").update(Buffer.from(STORE_PUBLIC_KEY, "base64")).digest("hex");
  const id = [...hex.slice(0, 32)].map((digit) => "abcdefghijklmnop"[parseInt(digit, 16)]).join("");
  expect(id).toBe(CHROME_DECK_EXTENSION_ID);
});
