import { describe, it, expect } from "vitest";
import { buildCustomInstructions, DEFAULT_PREFS } from "../auraPrefs";

describe("buildCustomInstructions", () => {
  it("sends nothing when everything is default", () => {
    expect(buildCustomInstructions(DEFAULT_PREFS)).toBe("");
  });
  it("sends nothing when customization is turned off", () => {
    expect(buildCustomInstructions({ ...DEFAULT_PREFS, enabled: false, nickname: "Deepak", baseStyle: "Nerdy" })).toBe("");
  });
  it("keeps the chosen reply language even with customization off", () => {
    const s = buildCustomInstructions({ ...DEFAULT_PREFS, enabled: false, language: "Telugu", nickname: "Deepak" });
    expect(s).toContain("Always reply in Telugu");
    expect(s).not.toContain("Deepak");
  });
  it("asks for fewer visuals when Visual answers is Less", () => {
    expect(buildCustomInstructions({ ...DEFAULT_PREFS, visualAnswers: "less" })).toContain("Avoid tables, diagrams");
  });
  it("asks for detailed answers when Fast answers is off", () => {
    expect(buildCustomInstructions({ ...DEFAULT_PREFS, fastAnswers: false })).toContain("complete, detailed answers");
  });
  it("includes base style, nickname and emoji preference", () => {
    const s = buildCustomInstructions({ ...DEFAULT_PREFS, baseStyle: "Professional", nickname: "Deepak", traits: { ...DEFAULT_PREFS.traits, emoji: "less" } });
    expect(s).toContain("Base style and tone: Professional");
    expect(s).toContain('Call the user "Deepak"');
    expect(s).toContain("Do not use emoji.");
  });
});
