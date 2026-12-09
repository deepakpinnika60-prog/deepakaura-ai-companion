import { describe, it, expect } from "vitest";
import { floatToInt16, bytesToBase64, base64ToInt16 } from "./auraLive";
import { liveVoiceFor, LIVE_TRANSCRIPTION_LANGS, LIVE_ACTIVITY_DETECTION, buildLiveInstruction } from "./auraLivePrompt";
import { VoiceActivity, StreamingResampler } from "./auraLiveSignal";
import { LIVE_TIMING } from "./auraLiveControl";

describe("AURA Live audio", () => {
  it("downsamples 48 kHz mic audio to the 16 kHz Gemini expects", () => {
    expect(new StreamingResampler().process(new Float32Array(4800), 48000, 16000).length).toBeGreaterThanOrEqual(1599);
  });
  it("round-trips PCM through base64 without changing samples", () => {
    const i16 = floatToInt16(new Float32Array([0, 0.5, -0.5, 1, -1]));
    const back = base64ToInt16(bytesToBase64(new Uint8Array(i16.buffer)));
    expect(Array.from(back)).toEqual(Array.from(i16));
  });
});

describe("Live persona selection", () => {
  it("preserves the selected voice and falls back for unknown personas", () => {
    expect(liveVoiceFor("friday")).toBe("Aoede");
    expect(liveVoiceFor("veronica")).toBe("Kore");
    expect(liveVoiceFor("edith")).toBe("Leda");
    expect(liveVoiceFor("unknown")).toBe("Charon");
  });
});

describe("Live language and turn-taking contract", () => {
  it("decodes only Indian English and Telugu so noise cannot drift into Hindi", () => {
    expect(LIVE_TRANSCRIPTION_LANGS).toEqual(["en-IN", "te-IN"]);
  });
  it("does not open a turn on breathing or room noise", () => {
    expect(LIVE_ACTIVITY_DETECTION.startOfSpeechSensitivity).toBe("START_SENSITIVITY_LOW");
    // Long enough not to split a sentence at a thinking pause, short enough to stay conversational.
    expect(LIVE_ACTIVITY_DETECTION.endOfSpeechSensitivity).toBe("END_SENSITIVITY_LOW");
    expect(LIVE_ACTIVITY_DETECTION.silenceDurationMs).toBeGreaterThanOrEqual(600);
    expect(LIVE_ACTIVITY_DETECTION.silenceDurationMs).toBeLessThanOrEqual(800);
  });
  it("tells the model to stay silent on silence, noise or unclear audio", () => {
    const text = buildLiveInstruction({ personaLabel: "AURA", personality: "", userName: "", memories: [], customInstructions: "", history: [] });
    expect(text).toMatch(/SILENCE AND NOISE/);
    expect(text).toMatch(/say nothing and keep listening/);
  });
  it("never treats five seconds of steady fan noise as speech or barge-in", () => {
    const vad = new VoiceActivity();
    let voiced = 0, interrupts = 0;
    for (let t = 0; t < 5000; t += 20) {
      const rms = 0.012 + Math.sin(t / 37) * 0.002; // steady fan with small ripple
      const o = vad.observe(rms, t, t > 2000);
      if (t > 1500 && o.voice) voiced++;
      if (o.interrupt) interrupts++;
    }
    expect(voiced).toBe(0);
    expect(interrupts).toBe(0);
  });
  it("uses the same 700 ms sentence-pause contract for Live and fallback recording", () => {
    expect(LIVE_TIMING.speechSettleMs).toBe(700);
    expect(LIVE_TIMING.speechSettleMs).toBe(LIVE_ACTIVITY_DETECTION.silenceDurationMs);
  });
});

describe("Live session setup matches Google's published contract", () => {
  // Regression: an undocumented START_SENSITIVITY_BALANCED value made Google reject every Live
  // session with HTTP 400, so AURA Live could not connect for anyone.
  it("uses only documented voice-detection values", async () => {
    const { buildLiveSetup } = await import("./auraLivePrompt");
    const aad = buildLiveSetup({ instruction: "x", voiceName: "Charon" }).realtimeInputConfig.automaticActivityDetection;
    expect(["START_SENSITIVITY_HIGH", "START_SENSITIVITY_LOW"]).toContain(aad.startOfSpeechSensitivity);
    expect(["END_SENSITIVITY_HIGH", "END_SENSITIVITY_LOW"]).toContain(aad.endOfSpeechSensitivity);
    expect(Number.isInteger(aad.silenceDurationMs)).toBe(true);
  });
  it("only carries a resume handle when one is given", async () => {
    const { buildLiveSetup } = await import("./auraLivePrompt");
    expect(buildLiveSetup({ instruction: "x", voiceName: "Charon" }).sessionResumption).toEqual({});
    expect(buildLiveSetup({ instruction: "x", voiceName: "Charon", handle: "h1" }).sessionResumption).toEqual({ handle: "h1" });
  });
});
