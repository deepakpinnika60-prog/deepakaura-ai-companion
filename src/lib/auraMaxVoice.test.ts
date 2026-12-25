import { describe, expect, it } from "vitest";
import { buildMaxVoiceInstruction, buildMaxVoiceSetup } from "./auraMaxVoice";
import { parseLiveConfig } from "./auraLiveConfig";
import { buildLiveSetup } from "./auraLivePrompt";
describe("MAX voice authority", () => {
  it("keeps MAX identity separate and provides no account/desktop action tools", () => {
    expect(parseLiveConfig({ surface: "max" }).surface).toBe("max");
    expect(buildMaxVoiceInstruction()).toContain("You are MAX");
    expect(buildMaxVoiceInstruction()).toContain("discussion only");
    expect(buildMaxVoiceSetup().tools).toEqual([]);
    expect(
      buildLiveSetup({ instruction: "AURA", voiceName: "Charon" }).tools.length,
    ).toBeGreaterThan(0);
  });
  it("preserves existing Live and Shadow surface parsing", () => {
    expect(parseLiveConfig({ surface: "skycloud" }).surface).toBe("skycloud");
    expect(parseLiveConfig({ surface: "pretend-admin" }).surface).toBe("live");
  });
});
