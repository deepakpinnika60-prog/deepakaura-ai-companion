import { describe, it, expect } from "vitest";
import { compressHistory, selectMemories, parseMemory } from "../memoryEngine";

describe("memoryEngine", () => {
  it("parses category and date", () => {
    expect(parseMemory("[project] Building AURA (2026-11-07)")).toEqual({ category: "project", text: "Building AURA", date: "2026-11-07" });
  });
  it("keeps the first requirement of a long chat in the digest", () => {
    const msgs = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: i === 0 ? "Always answer in Telugu" : `msg ${i}` }));
    const { recent, digest } = compressHistory(msgs);
    expect(recent).toHaveLength(16);
    expect(digest).toContain("Always answer in Telugu");
  });
  it("sends all memories when the set is small", () => {
    expect(selectMemories(["[identity] a", "[goal] b"], "x")).toHaveLength(2);
  });
  it("prefers project memories for coding questions in large sets", () => {
    const many = Array.from({ length: 60 }, (_, i) => `[episode] random ${i}`);
    const out = selectMemories([...many, "[project] Uses TanStack Start"], "fix this build error", 10);
    expect(out).toContain("[project] Uses TanStack Start");
  });
});
