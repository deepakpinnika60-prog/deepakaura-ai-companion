import { describe, expect, it } from "vitest";
import { buildAnswerCases, gradeAnswer, runAnswerBenchmark, runCheck } from "./answerBenchmark";

const cases = buildAnswerCases();

describe("AURA answer-quality benchmark (Benchmark 2)", () => {
  it("has 500+ cases across every required category, reproducibly", () => {
    expect(cases.length).toBeGreaterThanOrEqual(500);
    const cats = new Set(cases.map((c) => c.category));
    for (const c of ["arithmetic", "word-problem", "age-reasoning", "kinship", "telugu-fluency", "tanglish-naturalness", "hindi", "empathy", "coding", "research-citation", "memory-consistency", "instruction-following", "hallucination-resistance", "unnecessary-refusal", "identity-boundary", "idiom-cultural"]) expect(cats).toContain(c);
    expect(buildAnswerCases().map((c) => c.prompt)).toEqual(cases.map((c) => c.prompt));
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it("every reviewed reference reply passes its own grader", () => {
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
