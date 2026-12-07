import { describe, expect, it } from "vitest";
import { assessVoiceTurn, voiceSignalMessage } from "../voiceQuality";

describe("voice quality signals", () => {
  it("flags a Hindi reply to Telugu speech", () => {
    const s = assessVoiceTurn({ user: "నాకు వాతావరణం చెప్పు", assistant: "आज मौसम अच्छा है" });
    expect(s.map((x) => x.kind)).toContain("script-drift");
  });
  it("flags Telugu speech that was transcribed as Hindi", () => {
    expect(assessVoiceTurn({ user: "मेरा नाम दीपक", assistant: "Hello Deepak" }).map((x) => x.kind)).toContain("heard-other-language");
  });
  it("accepts Telugu, Tenglish and English turns in any mix", () => {
    expect(assessVoiceTurn({ user: "naku oka summary cheppu", assistant: "Sure, ikkada summary undi" })).toEqual([]);
    expect(assessVoiceTurn({ user: "నాకు help కావాలి", assistant: "తప్పకుండా, చెప్పండి" })).toEqual([]);
    expect(assessVoiceTurn({ user: "What time is it?", assistant: "It's 9 AM." })).toEqual([]);
  });
  it("does not flag another language the user asked for", () => {
    expect(assessVoiceTurn({ user: "translate hello to Hindi", assistant: "नमस्ते" })).toEqual([]);
  });
  it("flags AURA speaking on silence, except during camera guidance check-ins", () => {
    expect(assessVoiceTurn({ user: "", assistant: "Hello?" }).map((x) => x.kind)).toEqual(["unprompted-reply"]);
    expect(assessVoiceTurn({ user: "", assistant: "Good, now tighten the screw.", guiding: true })).toEqual([]);
  });
  it("flags slow replies only past the threshold", () => {
    expect(assessVoiceTurn({ user: "hi", assistant: "hello", latencyMs: 1200 })).toEqual([]);
    expect(assessVoiceTurn({ user: "hi", assistant: "hello", latencyMs: 4200 }).map((x) => x.kind)).toEqual(["slow-reply"]);
  });
  it("never puts the user's words in the report", () => {
    const [s] = assessVoiceTurn({ user: "నా బ్యాంక్ పిన్ 1234", assistant: "ठीक है" });
    expect(voiceSignalMessage("Live", s!)).not.toMatch(/1234|బ్యాంక్/);
  });
});
