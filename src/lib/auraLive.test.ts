import { describe, it, expect } from "vitest";
import { resampleFloat32, floatToInt16, bytesToBase64, base64ToInt16 } from "./auraLive";
import { liveVoiceFor, buildLiveInstruction, guideCheckDelay, LIVE_TRANSCRIPTION_LANGS } from "./auraLivePrompt";

describe("AURA Live audio", () => {
  it("downsamples 48 kHz mic audio to the 16 kHz Gemini expects", () => {
    expect(resampleFloat32(new Float32Array(4800), 48000, 16000).length).toBe(1600);
  });
  it("round-trips PCM through base64 without changing samples", () => {
    const i16 = floatToInt16(new Float32Array([0, 0.5, -0.5, 1, -1]));
    const back = base64ToInt16(bytesToBase64(new Uint8Array(i16.buffer)));
    expect(Array.from(back)).toEqual(Array.from(i16));
  });
});

describe("AURA Live behaviour", () => {
  const text = buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "Deepak K", memories: [], customInstructions: "", history: [] });
  it("never narrates the camera on its own", () => {
    expect(text).toContain("Do NOT describe or comment on the video on your own");
  });
  it("replies in Telugu / Tenglish when the user speaks it", () => {
    expect(text).toContain("Tenglish");
    expect(text).toContain("with Deepak");
  });
  it("gives each persona its own voice", () => {
    expect(liveVoiceFor("friday")).not.toBe(liveVoiceFor("jarvis"));
  });
});

describe("AURA Live step-by-step guidance", () => {
  const text = buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });
  it("gives one step at a time instead of the whole list", () => {
    expect(text).toContain("Never list all the steps at once");
  });
  it("guides any physical job from first principles, not a fixed task list", () => {
    expect(text).toContain("any physical job works the same way, whatever it is");
    expect(text).not.toMatch(/changing a bulb|guitar tuning|tying a shoe lace/);
  });
  it("is not limited to listed tasks: forms one field at a time, buttons located on screen", () => {
    expect(text).toContain("the examples here are only examples");
    expect(text).toContain("help with ONE field at a time");
    expect(text).toContain("never invent the user's personal details");
    expect(text).toContain("say exactly where it is on screen");
  });
  it("follows the universal four-phase loop for anything shown, not a fixed topic list", () => {
    expect(text).toContain("nothing is pre-taught");
    expect(text).toContain("1. ANCHOR & OBSERVE");
    expect(text).toContain("2. SINGLE ATOMIC ACTION");
    expect(text).toContain("3. VISUAL FEEDBACK LOOP");
    expect(text).toContain("4. COMPLETION");
  });
  it("stays quiet while the user is still working and corrects mistakes", () => {
    expect(text).toContain("still working, hands in the way or nothing changed → call stay_quiet");
    expect(text).toContain("step done wrong");
  });
  it("makes switching off the power the first step of electrical work", () => {
    expect(text).toContain("For electrical work the first step is always to switch off the power");
  });
  it("checks the camera again 4 s after a new step, slowing to at most 10 s", () => {
    expect(guideCheckDelay(0)).toBe(4000);
    expect(guideCheckDelay(1)).toBe(6000);
    expect(guideCheckDelay(10)).toBe(10000);
  });
});

describe("AURA Live language", () => {
  it("hears Tenglish as Indian English first, then Telugu (keeps Latin letters, not Hindi)", () => {
    expect(LIVE_TRANSCRIPTION_LANGS).toEqual(["en-IN", "te-IN"]);
  });
  it("never replies in Hindi unless the user clearly speaks Hindi", () => {
    const text = buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });
    expect(text).toContain("NOT Hindi");
    expect(text).toContain("never from single words");
    expect(text).not.toMatch(/naaku|cheppu|kavali/);
  });
});

describe("Live personalities know AURA", () => {
  it("every persona can explain AURA and never asks the user what it is", () => {
    for (const label of ["AURA", "FRIDAY", "VERONICA", "E.D.I.T.H."]) {
      const text = buildLiveInstruction({ personaLabel: label, personality: "", userName: "", memories: [], customInstructions: "", history: [] });
      expect(text).toContain("created by Deepak Pinnika");
      expect(text).toContain("never ask the user what AURA is");
      expect(text).toContain("MAX");
    }
  });
  it("tells VERONICA she is one of AURA's personalities", () => {
    const text = buildLiveInstruction({ personaLabel: "VERONICA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });
    expect(text).toContain("VERONICA is one of AURA's voice personalities");
  });
});
