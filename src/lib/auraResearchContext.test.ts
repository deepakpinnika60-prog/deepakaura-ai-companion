import { describe, expect, it } from "vitest";
import { researchEvidenceContext } from "./auraResearchContext";
describe("shared research evidence contract", () => {
  it("keeps timestamps, gaps and source text without falsely certifying a source", () => {
    const context = researchEvidenceContext({sources:[{title:"Release record",url:"https://example.org/release",snippet:"Published 2025-01-01"}],outcome:"insufficient",searches:2,gaps:["Current version unknown"]},new Date("2026-12-13T00:00:00Z"));
    expect(context).toContain("2026-12-13");expect(context).toContain("2025-01-01");expect(context).toContain("Current version unknown");expect(context).toContain("not independent factual verification");
  });
  it("never claims a successful lookup when sources are absent", () => {
    expect(researchEvidenceContext({sources:[],outcome:"unavailable",searches:1,gaps:[]},new Date())).toContain("no reliable sources");
  });
});