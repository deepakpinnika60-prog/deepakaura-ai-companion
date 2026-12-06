/** Pure signal/control helpers. No neural model, SDK or extra provider. */
export class MicCleaner {
  private previousInput = 0;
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
    // Conservative gate: attenuate only near-silence, never clip speech onset.
    if (Math.sqrt(energy / Math.max(1, input.length)) < 0.003)
      for (let i = 0; i < output.length; i++) output[i] = (output[i] ?? 0) * 0.25;
    return output;
  }
  reset() {
    this.previousInput = 0;
    this.previousOutput = 0;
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
export class VoiceActivity {
  private floor = 0.006;
  private held = 0;
  observe(rms: number, now: number, speaking: boolean): { voice: boolean; interrupt: boolean } {
    if (!speaking && rms < this.floor * 2) this.floor = this.floor * 0.98 + rms * 0.02;
    const voice = rms > Math.max(0.02, this.floor * 3);
    if (!speaking || rms < Math.max(0.045, this.floor * 4)) {
      this.held = 0;
      return { voice, interrupt: false };
    }
    if (!this.held) this.held = now;
    return { voice, interrupt: now - this.held >= 200 };
  }
  reset() {
    this.held = 0;
  }
}
export class FrameSampler {
  private previous: Uint8ClampedArray | null = null;
  private last = 0;
  shouldSend(pixels: Uint8ClampedArray, now: number, force = false): boolean {
    let difference = 0;
    if (this.previous?.length === pixels.length)
      for (let i = 0; i < pixels.length; i += 4)
        difference +=
          Math.abs((pixels[i] ?? 0) - (this.previous[i] ?? 0)) +
          Math.abs((pixels[i + 1] ?? 0) - (this.previous[i + 1] ?? 0)) +
          Math.abs((pixels[i + 2] ?? 0) - (this.previous[i + 2] ?? 0));
    const change = difference / Math.max(1, (pixels.length / 4) * 3);
    if (force || !this.previous || change > 7 || now - this.last >= 2000) {
      this.previous = new Uint8ClampedArray(pixels);
      this.last = now;
      return true;
    }
    return false;
  }
  reset() {
    this.previous = null;
    this.last = 0;
  }
}
export class PlaybackClock {
  private next = 0;
  private delay = 0.1;
  private arrived = 0;
  schedule(now: number, duration: number): number {
    if (this.arrived && now > this.next) this.delay = Math.min(0.2, this.delay + 0.015);
    else this.delay = Math.max(0.08, this.delay - 0.002);
    const start = Math.max(this.next, now + this.delay);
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
