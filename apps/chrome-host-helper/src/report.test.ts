import { describe, expect, it } from "vitest";
import type { Installation } from "./install";
import { describeInstall, describeStatus, describeUninstall } from "./report";

const nothing: Installation = { files: [], registryKeys: [], extensionIds: [] };
const made: Installation = {
  files: ["/x/helper.mjs", "/x/manifest.json"],
  registryKeys: ["HKCU\\Software\\Chromium"],
  extensionIds: ["abc"],
};
const certificate = {
  hostnames: ["a.test", "b.test"],
  thumbprint: "AB12",
  expires: Date.UTC(2027, 0, 31),
  trusted: true,
};

describe("what the helper prints", () => {
  it("names everything the installer made and how to undo it", () => {
    const text = describeInstall(made, "node x uninstall");
    for (const part of [...made.files, ...made.registryKeys, "abc", "node x uninstall"]) {
      expect(text).toContain(part);
    }
  });

  it("shows the certificates and until when they are valid", () => {
    expect(describeStatus(made, [certificate], "undo")).toContain(
      "a.test, b.test: trusted, valid until 2027-01-31",
    );
    expect(describeStatus(made, [], "undo")).toContain("Certificates: none.");
    expect(describeStatus(nothing, [], "undo")).toMatch(/not installed/);
  });

  it("says what could not be removed", () => {
    expect(describeUninstall(nothing, [])).toBe("Removed.");
    const text = describeUninstall({ ...nothing, files: ["/x/helper.mjs"] }, [certificate]);
    expect(text).toContain("/x/helper.mjs");
    expect(text).toContain("certutil -user -delstore Root AB12");
  });
});
