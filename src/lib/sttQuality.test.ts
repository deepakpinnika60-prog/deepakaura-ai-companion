import { describe, expect, it } from "vitest";
import { spokenDeepgramText, spokenWhisperText } from "./sttQuality";

describe("voice typing never invents words from silence or noise", () => {
  it("drops segments the model scores as no speech, in any language", () => {
    const body = { text: " धन्यवाद Thank you for watching", segments: [
      { text: " धन्यवाद", no_speech_prob: 0.92, avg_logprob: -1.3, compression_ratio: 1 },
      { text: " Thank you for watching", no_speech_prob: 0.81, avg_logprob: -1.1, compression_ratio: 1.1 },
    ] };
    expect(spokenWhisperText(body)).toBe("");
  });
  it("drops repetition loops", () => {
    expect(spokenWhisperText({ segments: [{ text: " ok ok ok ok ok ok ok ok", no_speech_prob: 0.1, avg_logprob: -0.4, compression_ratio: 3.2 }] })).toBe("");
  });
  it("keeps clear Telugu and Tenglish speech", () => {
    const body = { segments: [
      { text: " నాకు ఒక", no_speech_prob: 0.02, avg_logprob: -0.35, compression_ratio: 1.2 },
      { text: " summary cheppu", no_speech_prob: 0.05, avg_logprob: -0.6, compression_ratio: 1.1 },
    ] };
    expect(spokenWhisperText(body)).toBe("నాకు ఒక summary cheppu");
  });
  it("keeps plain text replies that carry no segment scores", () => {
    expect(spokenWhisperText({ text: " hello " })).toBe("hello");
  });
  it("trusts Deepgram only above its confidence gate", () => {
    const make = (confidence: number) => ({ results: { channels: [{ alternatives: [{ transcript: "haan ji", confidence }] }] } });
    expect(spokenDeepgramText(make(0.2))).toBe("");
    expect(spokenDeepgramText(make(0.9))).toBe("haan ji");
  });
});
