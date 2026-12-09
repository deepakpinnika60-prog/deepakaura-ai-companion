import { authHeaders } from "./authHeaders";
import { withAbort } from "./auraAsync";
import { VoiceActivity } from "./auraLiveSignal";
import { LIVE_ACTIVITY_DETECTION } from "./auraLivePrompt";

/** Ordered, bounded STT work while the microphone keeps capturing the next sentence. */
export class AuraTranscriptQueue {
  private tail: Promise<void> = Promise.resolve();
  private pending = 0;
  private controller = new AbortController();
  private failure: Error | null = null;
  constructor(private transcribe: (audio: Blob, signal: AbortSignal) => Promise<string>, private onText: (text: string) => void, private onError: (error: Error) => void) {}
  push(audio: Blob): void {
    if (this.controller.signal.aborted || this.failure) return;
    if (this.pending >= 4) { this.fail(new Error("Transcription is falling behind. Recording stopped; your completed transcript is saved.")); return; }
    this.pending++;
    this.tail = this.tail.then(async () => {
      this.controller.signal.throwIfAborted();
      const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(25_000)]);
      const text = await withAbort(this.transcribe(audio, signal), signal);
      signal.throwIfAborted();
      if (typeof text !== "string") throw new Error("Invalid transcription response");
      if (text.trim()) this.onText(text.trim());
    }).catch(error => { if (!this.controller.signal.aborted) this.fail(error instanceof Error ? error : new Error("Transcription failed")); }).finally(() => { this.pending--; });
  }
  private fail(error: Error) { if (this.failure) return; this.failure = error; this.controller.abort(error); this.onError(error); }
  async drain() { await this.tail; if (this.failure) throw this.failure; }
  cancel() { this.controller.abort(new DOMException("Recording closed", "AbortError")); }
}

async function transcribe(audio: Blob, signal: AbortSignal): Promise<string> {
  const form = new FormData();
  form.append("file", audio, audio.type.includes("mp4") ? "meeting.mp4" : "meeting.webm");
  const response = await fetch("/api/stt", { method: "POST", headers: await authHeaders(), body: form, signal });
  const result: unknown = await response.json();
  if (!result || typeof result !== "object") throw new Error("Invalid transcription response");
  if (!response.ok || !("text" in result) || typeof result.text !== "string") throw new Error("Meeting transcription is unavailable. Recording stopped; your completed transcript is saved.");
  return result.text;
}

/** Browser-only resources are acquired only after an explicit Record/Listen click. No camera. */
export class AuraMeetingCapture {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private recorder: MediaRecorder | null = null;
  private frame = 0;
  private recording = false;
  private closed = false;
  private voiced = false;
  private lastVoice = 0;
  private startedAt = 0;
  private stopPromise: Promise<void> | null = null;
  private queue: AuraTranscriptQueue;
  private activity = new VoiceActivity();
  constructor(onText: (text: string) => void, private onError: (error: Error) => void) {
    this.queue = new AuraTranscriptQueue(transcribe, onText, error => { this.release(); this.onError(error); });
  }
  async start() {
    if (this.closed || this.recording) return;
    try {
      if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new Error("Audio recording is not supported on this browser.");
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (this.closed) { this.release(); return; }
      this.context = new AudioContext();
      await this.context.resume();
      if (this.closed) { this.release(); return; }
      const analyser = this.context.createAnalyser(); analyser.fftSize = 1024;
      this.context.createMediaStreamSource(this.stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      this.recording = true; this.beginChunk();
      const meter = () => {
        if (!this.recording || this.closed) return;
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        const now = performance.now();
        if (this.activity.observe(rms, now, false).voice) { this.voiced = true; this.lastVoice = now; }
        if (this.recorder?.state === "recording" && ((this.voiced && now - this.lastVoice >= LIVE_ACTIVITY_DETECTION.silenceDurationMs) || now - this.startedAt >= 30_000)) this.recorder.stop();
        this.frame = requestAnimationFrame(meter);
      };
      meter();
    } catch (error) { this.close(); throw error; }
  }
  private beginChunk() {
    if (!this.stream || !this.recording || this.closed) return;
    this.voiced = false; this.lastVoice = 0; this.startedAt = performance.now();
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(this.stream, mime ? { mimeType: mime } : {});
    const chunks: Blob[] = []; this.recorder = recorder;
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    this.stopPromise = new Promise(resolve => {
      recorder.onstop = () => {
        const speech = this.voiced;
        if (this.recorder === recorder) this.recorder = null;
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (!this.closed && speech && blob.size >= 512) this.queue.push(blob);
        if (this.recording && !this.closed) this.beginChunk();
        resolve();
      };
    });
    recorder.onerror = () => { this.close(); this.onError(new Error("Microphone recording stopped unexpectedly.")); };
    recorder.start(250);
  }
  private release() {
    this.recording = false; cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach(track => track.stop()); this.stream = null;
    void this.context?.close().catch(() => {}); this.context = null;
  }
  async stop() {
    this.recording = false; cancelAnimationFrame(this.frame);
    const stopped = this.stopPromise;
    if (this.recorder?.state === "recording") this.recorder.stop();
    // The final dataavailable/onstop must enqueue speech before waiting for transcription.
    try { if (stopped) await withAbort(stopped, AbortSignal.timeout(3000)); }
    finally { this.release(); }
    await this.queue.drain();
  }
  close() {
    this.closed = true; this.queue.cancel();
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.release();
  }
}