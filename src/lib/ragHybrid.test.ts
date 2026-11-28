import { describe, expect, it } from "vitest";
import { expandPassage, fuseHits, keywordQuery } from "./ragHybrid";

describe("deep retrieval", () => {
  it("keeps exact IDs and names, drops filler words", () => {
    expect(keywordQuery("What is the due date of invoice INV-2041 for Pinnika Stores?")).toBe("due | date | invoice | inv | 2041 | pinnika | stores");
  });
  it("keeps Telugu words", () => {
    expect(keywordQuery("సెలవు policy")).toBe("సెలవు | policy");
  });
  it("ranks a piece found by both searches first", () => {
    const a = { id: "a", source: "d", index: 0, content: "A" };
    const b = { id: "b", source: "d", index: 1, content: "B" };
    const c = { id: "c", source: "d", index: 2, content: "C" };
    expect(fuseHits([[a, b], [c, b]], 3)[0]?.id).toBe("b");
  });
  it("stitches the pieces before and after a hit in order", () => {
    const hit = { id: "h", source: "doc", index: 5, content: "middle" };
    const out = expandPassage(hit, [
      { id: "n", source: "doc", index: 6, content: "after" },
      { id: "p", source: "doc", index: 4, content: "before" },
      { id: "x", source: "other", index: 4, content: "wrong doc" },
    ]);
    expect(out).toBe("before\nmiddle\nafter");
  });
});
