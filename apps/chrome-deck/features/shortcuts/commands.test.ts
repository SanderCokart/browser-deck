import { describe, expect, it } from "vitest";
import { DECK_COMMANDS, manifestCommands } from "./commands";

describe("Deck commands", () => {
  it("sorts by id in the order listed, as Chrome's shortcuts page sorts them", () => {
    const ids = DECK_COMMANDS.map((command) => command.id);
    expect([...ids].sort()).toEqual(ids);
  });

  it("names its key in every description on Chrome's shortcuts page", () => {
    const manifest = manifestCommands();
    for (const command of DECK_COMMANDS) {
      expect(manifest[command.id]?.description).toMatch(
        new RegExp(`\\(${escape(command.key)}\\)$`),
      );
    }
  });

  it("suggests at most four keys, Chrome's limit", () => {
    const suggested = Object.values(manifestCommands()).filter((entry) => entry.suggested_key);
    expect(suggested.length).toBeLessThanOrEqual(4);
  });

  it("uses Chrome's key names in suggestions", () => {
    expect(manifestCommands()["4-next-space"]?.suggested_key).toEqual({
      default: "Alt+Shift+Right",
    });
    expect(manifestCommands()["3-close-or-unload"]?.suggested_key).toBeUndefined();
  });
});

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
