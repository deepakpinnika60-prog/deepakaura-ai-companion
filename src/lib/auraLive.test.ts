import { describe, it, expect } from "vitest";
import { resampleFloat32, floatToInt16, bytesToBase64, base64ToInt16 } from "./auraLive";
import { liveVoiceFor, LIVE_TRANSCRIPTION_LANGS } from "./auraLivePrompt";
import { LIVE_TIMING } from "./auraLiveControl";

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

describe("Live persona selection", () => {
  it("preserves the selected voice and falls back for unknown personas", () => {
    expect(liveVoiceFor("friday")).toBe("Aoede");
    expect(liveVoiceFor("veronica")).toBe("Kore");
    expect(liveVoiceFor("edith")).toBe("Leda");
    expect(liveVoiceFor("unknown")).toBe("Charon");
  });
});

describe("Live language and turn-taking contract", () => {
  it("hears Telugu and Indian English first and keeps other Indian languages in the pool", () => {
    expect(LIVE_TRANSCRIPTION_LANGS.slice(0, 2)).toEqual(["en-IN", "te-IN"]);
    for (const code of ["hi-IN", "ta-IN", "kn-IN", "ml-IN"]) expect(LIVE_TRANSCRIPTION_LANGS).toContain(code);
  });
  it("ends a spoken turn within half a second of silence", () => {
    expect(LIVE_TIMING.speechSettleMs).toBeLessThanOrEqual(500);
  });
});
