import { describe, expect, it } from "vitest";
import { bm25Scores, normalizeEmbedding, rankEvidenceSources, reciprocalRankFusion, retrievalTokens } from "./auraRetrieval";

describe("retrieval foundations", () => {
  it("preserves Telugu combining marks and Unicode-equivalent IDs", () => {
    expect(retrievalTokens("సెలవు ＩＮＶ２０４１" )).toEqual(["సెలవు", "inv2041"]);
  });
  it("ranks rare exact words without substring matching", () => {
    const scores = bm25Scores("INV2041", ["INV20410 overdue", "INV2041 due Friday", "Friday invoice"]);
    expect(scores[0]).toBe(0); expect(scores[1]).toBeGreaterThan(scores[2] ?? 0);
  });
  it("saturates repeated terms rather than rewarding keyword stuffing linearly", () => {
    const scores = bm25Scores("solar", ["solar energy", Array(1000).fill("solar").join(" ")]);
    expect(scores[1]).toBeLessThan((scores[0] ?? 0) * 3);
  });
  it("never double-counts duplicates within one retrieval channel", () => {
    expect(reciprocalRankFusion([["a", "a", "a", "b"], ["b"]], row => row, 2)).toEqual(["b", "a"]);
    expect(reciprocalRankFusion([["a"]], row => row, -1)).toEqual([]);
  });
  it("normalizes shortened vectors and refuses NaN, zero, and wrong dimensions", () => {
    expect(normalizeEmbedding([3,4], 2)).toEqual([0.6,0.8]);
    for (const vector of [[0,0], [NaN,1], [Infinity,1], [1]]) expect(() => normalizeEmbedding(vector, 2)).toThrow();
  });
  it("deduplicates tracking URLs but retains different query documents", () => {
    const source = { title: "Study", snippet: "solar energy", url: "https://example.org/study" };
    const rows = rankEvidenceSources([source, { ...source, url: source.url + "?utm_source=ads#cover" }, { ...source, url: source.url + "?paper=2" }], "solar");
    expect(rows).toHaveLength(2);
  });
  it("does not give an unrelated government page automatic superiority", () => {
    const rows = rankEvidenceSources([
      { title: "Benefits", snippet: "tax forms", url: "https://agency.gov/benefits" },
      { title: "QUIC congestion control", snippet: "HTTP3 reliable streams", url: "https://ietf.org/quic" },
    ], "QUIC congestion");
    expect(rows[0]?.url).toBe("https://ietf.org/quic");
  });
  it("rejects unsafe schemes and credential-bearing source URLs", () => {
    const base = { title: "Study", snippet: "solar energy" };
    expect(rankEvidenceSources([{ ...base, url: "javascript:alert(1)" }, { ...base, url: "https://secret:password@example.org" }], "solar")).toEqual([]);
  });
  it("diversifies near-duplicate results while retaining the leading source", () => {
    const primary = { title: "Solar energy study", snippet: "solar energy storage efficiency", url: "https://one.org/a" };
    const copy = { ...primary, url: "https://one.org/b" };
    const other = { title: "Solar independent replication", snippet: "solar storage measurement methods", url: "https://two.org/a" };
    const rows = rankEvidenceSources([primary, copy, other], "solar energy", 2);
    expect(rows[0]).toEqual(primary); expect(rows[1]).toEqual(other);
  });
});