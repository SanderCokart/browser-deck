import { describe, expect, it } from "vitest";
import { helperCommand, helperCommandAt } from "./helper-command";

describe("the helper's install command", () => {
  it("asks Windows for the Downloads folder instead of guessing it", () => {
    expect(helperCommand("h.mjs", "abc", true)).toBe(
      "node \"$((New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path)\\h.mjs\" install abc",
    );
    expect(helperCommand("h.mjs", "abc", false)).toBe('node "$HOME/Downloads/h.mjs" install abc');
  });

  it("takes a path as Explorer copies it, or a folder", () => {
    expect(helperCommandAt(' "F:\\My files\\h (1).mjs" ', "h.mjs", "abc")).toBe(
      'node "F:\\My files\\h (1).mjs" install abc',
    );
    expect(helperCommandAt("F:\\Downloads\\", "h.mjs", "abc")).toBe(
      'node "F:\\Downloads\\h.mjs" install abc',
    );
    expect(helperCommandAt("/home/x/dl", "h.mjs", "abc")).toBe(
      'node "/home/x/dl/h.mjs" install abc',
    );
    expect(helperCommandAt("~/dl", "h.mjs", "abc")).toBe('node "$HOME/dl/h.mjs" install abc');
  });
});
