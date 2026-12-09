import { describe, expect, it } from "vitest";
import { parseDiagnosis } from "./bugDiagnose.server";
const valid = { summary: "Connection rejected", likelyCause: "HTTP 429 quota reply", userImpact: "Voice unavailable", fix: "Check quota and retest setup", severity: "critical", confidence: "high" };
describe("evidence-based diagnosis contract", () => {
  it("accepts only a complete diagnosis", () => {
    expect(parseDiagnosis(JSON.stringify(valid))).toEqual(valid);
  });
  it.each(["not JSON", "{}", '{"summary":"fine","fix":"none"}'])("rejects incomplete output %s", raw => {
    expect(parseDiagnosis(raw)).toBeNull();
  });
  it("rejects fabricated confidence labels and blank causes", () => {
    expect(parseDiagnosis(JSON.stringify({ ...valid, confidence: "certain" }))).toBeNull();
    expect(parseDiagnosis(JSON.stringify({ ...valid, likelyCause: " " }))).toBeNull();
  });
  it("redacts provider credentials from a valid diagnosis before saving", () => {
    const parsed = parseDiagnosis(JSON.stringify({ ...valid, fix: "Remove Bearer abc.token.secret and sk-1234567890" }));
    expect(parsed?.fix).not.toContain("abc.token.secret"); expect(parsed?.fix).not.toContain("sk-1234567890");
  });
});