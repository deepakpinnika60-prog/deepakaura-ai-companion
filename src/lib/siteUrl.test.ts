import { describe, expect, it } from "vitest";
import { shareUrl } from "./siteUrl";

describe("shareUrl", () => {
  it("uses the auramax.space domain", () => {
    expect(shareUrl("/max/share/abc")).toBe("https://auramax.space/max/share/abc");
  });
  it("never produces a lovable.app address", () => {
    expect(shareUrl("?c=1")).not.toContain("lovable.app");
  });
});
