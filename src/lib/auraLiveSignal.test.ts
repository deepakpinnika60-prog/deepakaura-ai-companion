import { describe, expect, it } from "vitest";
import {
  StreamingResampler,
  MicCleaner,
  VoiceActivity,
  FrameSampler,
  PlaybackClock,
} from "./auraLiveSignal";
describe("dependency-free live signal processing", () => {
  it("preserves the resampling timeline across worklet chunks", () => {
    const input = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 20));
    const whole = new StreamingResampler().process(input, 48000);
    const stream = new StreamingResampler();
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 128)
      parts.push(...stream.process(input.slice(i, i + 128), 48000));
    expect(parts.length).toBe(1600);
    expect(parts).toEqual(Array.from(whole));
  });
  it("attenuates steady DC hum after filter settling", () => {
    const cleaner = new MicCleaner();
    for (let i = 0; i < 30; i++) cleaner.process(new Float32Array(128).fill(0.2), 16000);
    const cleaned = cleaner.process(new Float32Array(128).fill(0.2), 16000);
    expect(Math.max(...cleaned.map(Math.abs))).toBeLessThan(0.001);
  });
  it("preserves audible speech rather than gating it away", () => {
    const signal = Float32Array.from(
      { length: 1600 },
      (_, i) => 0.2 * Math.sin((2 * Math.PI * 400 * i) / 16000),
    );
    const cleaned = new MicCleaner().process(signal, 16000);
    const rms = Math.sqrt(cleaned.reduce((sum, v) => sum + v * v, 0) / cleaned.length);
    expect(rms).toBeGreaterThan(0.1);
  });
  it("ignores a short impulse when deciding barge-in", () => {
    const activity = new VoiceActivity();
    expect(activity.observe(0.1, 100, true).interrupt).toBe(false);
    expect(activity.observe(0.1, 150, true).interrupt).toBe(false);
    expect(activity.observe(0.001, 200, true).interrupt).toBe(false);
  });
  it("ducks sustained speech after the hold threshold", () => {
    const activity = new VoiceActivity();
    activity.observe(0.1, 100, true);
    expect(activity.observe(0.1, 300, true).interrupt).toBe(true);
  });
  it("sends changed frames but keeps a two-second freshness heartbeat", () => {
    const sampler = new FrameSampler(),
      black = new Uint8ClampedArray(32 * 24 * 4),
      white = new Uint8ClampedArray(32 * 24 * 4).fill(255);
    expect(sampler.shouldSend(black, 100)).toBe(true);
    expect(sampler.shouldSend(black, 1100)).toBe(false);
    expect(sampler.shouldSend(black, 2100)).toBe(true);
    expect(sampler.shouldSend(white, 2200)).toBe(false); // one-FPS protocol ceiling
    expect(sampler.shouldSend(white, 3100)).toBe(true);
  });
  it("schedules playback without overlapping audio chunks", () => {
    const clock = new PlaybackClock();
    const first = clock.schedule(1, 0.2),
      second = clock.schedule(1.05, 0.2);
    expect(second).toBeCloseTo(first + 0.2);
    clock.reset();
    expect(clock.schedule(2, 0.2)).toBeGreaterThan(2);
  });
  it("does not insert a fresh jitter buffer between short audio chunks", () => {
    const clock = new PlaybackClock();
    const first = clock.schedule(1, 0.02);
    expect(clock.schedule(1.05, 0.02)).toBeCloseTo(first + 0.02);
  });
  it("never uploads empty frames or exceeds one FPS, even when forced", () => {
    const sampler = new FrameSampler();
    expect(sampler.shouldSend(new Uint8ClampedArray(), 0)).toBe(false);
    const pixels = new Uint8ClampedArray(16).fill(120);
    expect(sampler.shouldSend(pixels, 0)).toBe(true);
    expect(sampler.shouldSend(pixels, 500, true)).toBe(false);
    expect(sampler.shouldSend(pixels, 1000, true)).toBe(true);
    expect(sampler.changed).toBe(false);
  });
});

import { VoiceActivity as VA, reconnectDelay as rd } from "./auraLiveSignal";
describe("noise-relative voice activity", () => {
  it("treats a steady loud fan as background, then hears speech above it", () => {
    const v = new VA();
    let t = 0;
    for (let i = 0; i < 400; i++) v.observe(0.03, (t += 20), false);
    expect(v.observe(0.03, (t += 20), false).voice).toBe(false);
    expect(v.observe(0.15, (t += 20), false).voice).toBe(true);
  });
  it("hears a soft voice in a quiet room", () => {
    const v = new VA();
    let t = 0;
    for (let i = 0; i < 400; i++) v.observe(0.001, (t += 20), false);
    expect(v.observe(0.012, (t += 20), false).voice).toBe(true);
  });
  it("interrupts AURA only after sustained clear speech", () => {
    const v = new VA();
    expect(v.observe(0.2, 0, true).interrupt).toBe(false);
    expect(v.observe(0.2, 250, true).interrupt).toBe(true);
  });
});
describe("reconnect backoff", () => {
  it("grows exponentially and stays capped", () => {
    expect(rd(1, () => 0.5)).toBe(400);
    expect(rd(3, () => 0.5)).toBe(1600);
    expect(rd(20, () => 0.5)).toBe(8000);
  });
});
