import { describe, expect, it } from "vitest";
import { answerCharacterLimit, appendAnswer } from "./auraOutputBudget";
describe("bounded provider output", () => {
  it("caps invalid or huge requested budgets", () => {
    expect(answerCharacterLimit(Infinity)).toBe(65_536);
    expect(answerCharacterLimit(1e9)).toBe(384_000);
    expect(answerCharacterLimit(-10)).toBe(4096);
  });
  it("counts accumulated chunks, preserving Unicode without splitting", () => {
    expect(appendAnswer("తెలుగు", " reply", 100)).toBe("తెలుగు reply");
    expect(() => appendAnswer("1234", "56", 5)).toThrow("incomplete");
    expect(appendAnswer("1234", "5", 5)).toBe("12345");
  });
});