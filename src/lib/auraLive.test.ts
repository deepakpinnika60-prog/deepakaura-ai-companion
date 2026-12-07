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
    expect(LIVE_ACTIVITY_DETECTION.startOfSpeechSensitivity).toBe("START_SENSITIVITY_BALANCED");
    expect(LIVE_ACTIVITY_DETECTION.silenceDurationMs).toBeLessThanOrEqual(500);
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
  it("ends a spoken turn within half a second of silence", () => {
    expect(LIVE_TIMING.speechSettleMs).toBeLessThanOrEqual(500);
  });
});
