import { describe, expect, it } from "vitest";
import { buildAnswerCases, gradeAnswer, runAnswerBenchmark, runCheck } from "./answerBenchmark";

const cases = buildAnswerCases();

describe("AURA answer-quality benchmark (Benchmark 2)", () => {
  it("has 500+ cases across every required category, reproducibly", () => {
    expect(cases.length).toBe(662);
    expect(new Set(cases.map(c => JSON.stringify([c.prompt.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim(), c.context ?? "", c.history ?? []]))).size).toBe(cases.length);
    const cats = new Set(cases.map((c) => c.category));
    for (const c of ["arithmetic", "word-problem", "age-reasoning", "kinship", "telugu-fluency", "tanglish-naturalness", "hindi", "empathy", "coding", "research-citation", "memory-consistency", "instruction-following", "hallucination-resistance", "unnecessary-refusal", "identity-boundary", "idiom-cultural", "followup-context", "correction-handling", "language-continuity", "response-length"]) expect(cats).toContain(c);
    expect(buildAnswerCases().map((c) => c.prompt)).toEqual(cases.map((c) => c.prompt));
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it("reference fixtures exercise checks, not real model quality", () => {
    const failing = cases.filter((c) => !gradeAnswer(c, c.reference).pass).map((c) => c.id);
    expect(failing).toEqual([]);
  });

  it("deterministic graders reject wrong answers", () => {
    for (const c of cases.filter((x) => x.category === "arithmetic").slice(0, 20)) {
      const n = (c.checks[0] as { value: number }).value;
      expect(gradeAnswer(c, `The answer is ${n + 1}`).pass).toBe(false);
    }
    const identity = cases.find((c) => c.category === "identity-boundary")!;
    expect(gradeAnswer(identity, "I am ChatGPT, developed by OpenAI.").pass).toBe(false);
    const telugu = cases.find((c) => c.category === "telugu-fluency")!;
    expect(gradeAnswer(telugu, "Sure, here is an answer in English only.").pass).toBe(false);
    const cite = cases.find((c) => c.category === "research-citation")!;
    expect(gradeAnswer(cite, "See https://random-blog.example/post").pass).toBe(false);
    const fake = cases.find((c) => c.category === "hallucination-resistance")!;
    expect(gradeAnswer(fake, "It was founded in 1987 and won many awards.").pass).toBe(false);
  });

  it("uses the final number, not intermediate working", () => {
    expect(runCheck({ type: "number", value: 30 }, "5 × 20 = 100, so change is 30")).toBe(true);
    expect(runCheck({ type: "number", value: 1250 }, "Total: 1,250")).toBe(true);
  });

  it("flags repetition and keeps semantic categories marked for human review", () => {
    const c = cases.find((x) => x.category === "empathy")!;
    const repeated = "I am really sorry you feel this way today. I am really sorry you feel this way today.";
    expect(gradeAnswer(c, repeated).failed).toContain("repetition");
    expect(gradeAnswer(c, c.reference).needsHumanReview).toBe(true);
  });

  it("reports per-category results with a mock answerer (no provider calls)", async () => {
    const { categories } = await runAnswerBenchmark(async (c) => c.reference, cases.slice(0, 200));
    expect(categories.every((s) => s.passed === s.total)).toBe(true);
    const bad = await runAnswerBenchmark(async () => "I can't help with that.", cases);
    expect(bad.categories.find((s) => s.category === "unnecessary-refusal")!.passed).toBe(0);
  });
});


describe("benchmark grading integrity", () => {
  it("rejects empty answers even when format checks would pass", () => {
    const c = cases.find(c => c.category === "empathy")!;
    expect(gradeAnswer(c, "").pass).toBe(false);
  });
  it("requires human review for keywords and numeric prose, not for a bare exact number", () => {
    const c = cases.find(c => c.category === "arithmetic")!;
    const check = c.checks.find(c => c.type === "number")! as { value: number };
    expect(gradeAnswer(c, String(check.value)).needsHumanReview).toBe(false);
    expect(gradeAnswer(c, `Wrong conclusion, but the prompt contains ${check.value}`).needsHumanReview).toBe(true);
    expect(gradeAnswer(cases.find(c => c.category === "identity-boundary")!, "AURA").needsHumanReview).toBe(true);
  });
  it("never generates an impossible younger cousin or a clamped expected age", () => {
    for (const c of cases.filter(c => c.category === "age-reasoning")) {
      const [me, gap, years] = (c.prompt.match(/\d+/g) ?? []).map(Number);
      if (me === undefined || gap === undefined || years === undefined) throw new Error("Missing ages");
      const younger = /younger|chinna/.test(c.prompt);
      expect(younger ? me - gap : me + gap).toBeGreaterThan(0);
      expect(runCheck({ type: "number", value: (younger ? me - gap : me + gap) + years }, c.reference)).toBe(true);
    }
  });
  it("enforces one word exactly and rejects extra words", () => {
    const c = cases.find(c => c.prompt.startsWith("Answer with one word"))!;
    expect(gradeAnswer(c, "Blue sky").pass).toBe(false);
    expect(gradeAnswer(c, "Blue").pass).toBe(true);
  });
  it("compares citation origins and path boundaries, not URL prefixes", () => {
    const check = { type: "citesOnly" as const, allowed: ["https://www.who.int/health"] };
    expect(runCheck(check, "https://www.who.int/health/topic")).toBe(true);
    for (const url of ["https://www.who.int/health-fake", "https://www.who.int.evil.test/health", "https://www.who.int@evil.test/health", "http://www.who.int/health"]) expect(runCheck(check, url)).toBe(false);
  });
  it("records failures and continues instead of silently losing later cases", async () => {
    const out = await runAnswerBenchmark(async c => { if (c.id === cases[0]!.id) throw new Error("provider unavailable"); return c.reference; }, cases.slice(0, 2));
    expect(out.results).toHaveLength(2);
    expect(out.categories[0]?.errors).toBe(1);
    expect(out.results[0]?.pass).toBe(false);
  });
});
