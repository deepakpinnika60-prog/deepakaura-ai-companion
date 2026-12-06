/** Pure signal/control helpers. No neural model, SDK or extra provider. */
export class MicCleaner {
  private previousInput = 0;
  /** Running estimate of the room's background level, learned from the quietest frames. */
  private noise = 0.004;
  private previousOutput = 0;
  process(input: Float32Array, rate: number): Float32Array {
    const output = new Float32Array(input.length),
      alpha = Math.exp((-2 * Math.PI * 65) / rate);
    let energy = 0;
    for (let i = 0; i < input.length; i++) {
      const sample = input[i] ?? 0;
      const filtered = alpha * (this.previousOutput + sample - this.previousInput);
      this.previousInput = sample;
      this.previousOutput = filtered;
      output[i] = filtered;
      energy += filtered * filtered;
    }
    // Noise-relative gate: soften only frames at the room's own floor, never speech onset.
    const rms = Math.sqrt(energy / Math.max(1, input.length));
    this.noise = rms < this.noise ? this.noise * 0.9 + rms * 0.1 : this.noise * 0.999 + rms * 0.001;
    if (rms < this.noise * 1.5)
      for (let i = 0; i < output.length; i++) output[i] = (output[i] ?? 0) * 0.25;
    return output;
  }
  reset() {
    this.previousInput = 0;
    this.previousOutput = 0;
    this.noise = 0.004;
  }
}
export class StreamingResampler {
  private tail: number[] = [];
  private position = 0;
  process(input: Float32Array, fromRate: number, toRate = 16000): Float32Array {
    if (fromRate <= 0 || toRate <= 0) throw new Error("Invalid sample rate");
    if (fromRate === toRate) return input;
    const samples = [...this.tail, ...input],
      out: number[] = [],
      step = fromRate / toRate;
    while (this.position + 1 < samples.length) {
      const at = Math.floor(this.position),
        fraction = this.position - at;
      out.push((samples[at] ?? 0) * (1 - fraction) + (samples[at + 1] ?? 0) * fraction);
      this.position += step;
    }
    const used = Math.min(Math.floor(this.position), samples.length);
    this.tail = samples.slice(used);
    this.position -= used;
    return Float32Array.from(out);
  }
  reset() {
    this.tail = [];
    this.position = 0;
  }
}
/**
 * Voice activity relative to the room's measured noise floor (signal-to-noise),
 * not fixed loudness numbers: a fan or AC raises the floor, a quiet room lowers it,
 * and soft voices still count as speech.
 */
export class VoiceActivity {
  private floor = 0.006;
  private held: number | null = null;
  /** Minimum level ever treated as voice (absolute silence guard). */
  static readonly MIN_LEVEL = 0.008;
  /** Speech must be this many times above the room floor (~10 dB). */
  static readonly VOICE_SNR = 3;
  /** Barge-in over AURA's own voice needs a clearer margin (~14 dB). */
  static readonly BARGE_SNR = 5;
  static readonly BARGE_HOLD_MS = 200;
  get noiseFloor() { return this.floor; }
  observe(rms: number, now: number, speaking: boolean): { voice: boolean; interrupt: boolean } {
    // Learn the floor only from frames that are not clearly speech; fall fast, rise slowly.
    // Minimum tracking: fall fast to quieter frames, creep up slowly so a steady
    // fan or AC becomes background while short bursts of speech barely move it.
    const rate = rms < this.floor ? 0.1 : speaking ? 0.001 : 0.005;
    this.floor = Math.max(0.0005, this.floor * (1 - rate) + rms * rate);
    const voice = rms > Math.max(VoiceActivity.MIN_LEVEL, this.floor * VoiceActivity.VOICE_SNR);
    if (!speaking || rms < Math.max(VoiceActivity.MIN_LEVEL * 2, this.floor * VoiceActivity.BARGE_SNR)) {
      this.held = null;
      return { voice, interrupt: false };
    }
    if (this.held === null) this.held = now;
    return { voice, interrupt: now - this.held >= VoiceActivity.BARGE_HOLD_MS };
  }
  reset() {
    this.held = null;
  }
}
/** Reconnect wait: exponential backoff with jitter, capped, so brief network drops recover silently. */
export function reconnectDelay(attempt: number, random = Math.random): number {
  const base = Math.min(8000, 400 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.75 + random() * 0.5));
}
/** Total time Live keeps trying to resume before telling the user. */
export const RECONNECT_WINDOW_MS = 30000;
export class FrameSampler {
  private previous: Uint8ClampedArray | null = null;
  private last = 0;
  private noise = 1;
  changed = false;
  shouldSend(pixels: Uint8ClampedArray, now: number, force = false): boolean {
    this.changed = false;
    if (!pixels.length || (this.previous && now - this.last < 1000)) return false;
    let difference = 0;
    if (this.previous?.length === pixels.length)
      for (let i = 0; i < pixels.length; i += 4)
        difference +=
          Math.abs((pixels[i] ?? 0) - (this.previous[i] ?? 0)) +
          Math.abs((pixels[i + 1] ?? 0) - (this.previous[i + 1] ?? 0)) +
          Math.abs((pixels[i + 2] ?? 0) - (this.previous[i + 2] ?? 0));
    const change = difference / Math.max(1, (pixels.length / 4) * 3);
    // Learn camera sensor noise from low-change observations; compare against
    // the last sent image, so small cumulative movement is not lost.
    this.changed = !this.previous || pixels.length !== this.previous.length || change > Math.max(2, this.noise * 3);
    if (!this.changed) this.noise = this.noise * 0.9 + change * 0.1;
    if (force || this.changed || now - this.last >= 2000) {
      this.previous = new Uint8ClampedArray(pixels);
      this.last = now;
      return true;
    }
    return false;
  }
  reset() {
    this.previous = null;
    this.last = 0;
    this.noise = 1;
    this.changed = false;
  }
}
export class PlaybackClock {
  private next = 0;
  private delay = 0.1;
  private arrived = 0;
  schedule(now: number, duration: number): number {
    if (this.arrived && now > this.next) this.delay = Math.min(0.2, this.delay + 0.015);
    else this.delay = Math.max(0.08, this.delay - 0.002);
    // Buffer only at start/underrun, not before every chunk in an active turn.
    const start = this.next > now ? this.next : now + this.delay;
    this.next = start + duration;
    this.arrived = now;
    return start;
  }
  reset() {
    this.next = 0;
    this.arrived = 0;
    this.delay = 0.1;
  }
}
