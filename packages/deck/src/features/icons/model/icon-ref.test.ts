import { describe, expect, it } from "vitest";
import { iconSearchText, imageRef, lucideRef, parseIconRef } from "./icon-ref";

describe("icon references", () => {
  it("tells drawings and images from emoji", () => {
    expect(parseIconRef(lucideRef("git-branch"))).toEqual({ kind: "lucide", name: "git-branch" });
    expect(parseIconRef(imageRef("a1-b2"))).toEqual({ kind: "image", id: "a1-b2" });
    expect(parseIconRef(" 🚀 ")).toEqual({ kind: "text", text: "🚀" });
    expect(parseIconRef("lucide:")).toEqual({ kind: "text", text: "lucide:" });
  });

  it("is searched by what it shows, not by an image's id", () => {
    expect(iconSearchText("lucide:git-branch")).toBe("git branch");
    expect(iconSearchText("image:a1-b2")).toBe("");
    expect(iconSearchText("🚀")).toBe("🚀");
  });
});
