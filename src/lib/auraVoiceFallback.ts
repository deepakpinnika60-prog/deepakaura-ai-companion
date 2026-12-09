import { authHeaders } from "./authHeaders";
import type { LiveCallbacks, LiveConfig, LiveState } from "./auraLive";
import { VoiceActivity } from "./auraLiveSignal";
import { LIVE_TIMING } from "./auraLiveControl";
import { speechLocaleFor } from "./voiceLanguage";

/** Audio-only fallback: existing authenticated STT → chat → TTS, no Gemini Live socket. */
export class AuraVoiceFallback {
  private closed = false;
  private enabled = true;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private voiced = false;
  private lastVoice = 0;
  private startedAt = 0;
  /** When the user talked over AURA: the next recording starts already voiced so their words are kept. */
  private bargedAt: number | null = null;
  private frame = 0;
  private busy = false;
  private activity = new VoiceActivity();
  private abort: AbortController | null = null;
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private endPlayback: (() => void) | null = null;
  private history: { role: "user" | "assistant"; content: string }[] = [];
  private state: LiveState = "connecting";

  constructor(private getConfig: () => LiveConfig, private cb: LiveCallbacks) {}
  private set(state: LiveState) { this.state = state; this.cb.onState(state); }
  async start() {
    try {
      if (typeof MediaRecorder === "undefined") throw new Error("Voice Chat isn't supported on this browser. Please continue in chat.");
      this.history = [...(this.getConfig().history ?? [])];
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (this.closed) { this.stream.getTracks().forEach(t => t.stop()); return; }
      this.context = new AudioContext();
      await this.context.resume();
      if (this.closed) return;
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 1024;
      this.context.createMediaStreamSource(this.stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const meter = () => {
        if (this.closed) return;
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        const now = performance.now();
        const observation = this.activity.observe(rms, now, this.state === "speaking");
        if (this.enabled && observation.interrupt) { this.bargedAt = now; this.interrupt(); }
        if (this.enabled && !this.busy && this.recorder?.state === "recording") {
          if (observation.voice) { this.voiced = true; this.lastVoice = now; this.set("hearing"); }
          // A request has a bounded recording size; silence alone never sends a paid request.
          if ((this.voiced && now - this.lastVoice > LIVE_TIMING.speechSettleMs) || now - this.startedAt > 30000) this.recorder.stop();
        }
        this.cb.onLevel?.(Math.min(1, rms * 3));
        this.frame = requestAnimationFrame(meter);
      };
      this.listen(); meter();
    } catch (error) { this.fail(error instanceof Error ? error.message : "Microphone access failed. Please continue in chat."); }
  }
  private listen() {
    if (this.closed || !this.enabled || !this.stream || this.busy) return;
    this.startedAt = performance.now();
    this.chunks = [];
    this.voiced = this.bargedAt !== null && this.startedAt >= this.bargedAt && this.startedAt - this.bargedAt < 1000;
    this.lastVoice = this.voiced ? this.startedAt : 0;
    this.bargedAt = null;
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : {});
    this.recorder = recorder;
    recorder.ondataavailable = event => { if (event.data.size) this.chunks.push(event.data); };
    recorder.onstop = () => {
      if (this.closed || this.recorder !== recorder || !this.enabled) return;
      const audio = new Blob(this.chunks, { type: recorder.mimeType });
      this.chunks = []; this.recorder = null;
      if (!this.voiced || audio.size < 512) { this.listen(); return; }
      void this.answer(audio);
    };
    recorder.onerror = () => this.fail("Recording stopped unexpectedly. Please continue in chat.");
    recorder.start(250); this.set("listening");
  }
  /** Also supports a complete utterance supplied by an accessibility input or recorded-audio eval. */
  async answer(audio: Blob) {
    if (this.closed || this.busy) return;
    this.busy = true; this.set("thinking");
    const controller = new AbortController(); this.abort = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]);
    try {
      const headers = await authHeaders();
      const form = new FormData(); form.append("file", audio, audio.type.includes("mp4") ? "voice.mp4" : "voice.webm");
      const transcript = await fetch("/api/stt", { method: "POST", headers, body: form, signal });
      const input = await transcript.json() as { text?: string; error?: string };
      if (!transcript.ok) throw new Error(input.error || "Voice transcription is temporarily unavailable.");
      const text = input.text?.trim();
      if (!text || this.closed || signal.aborted) return;
      this.cb.onUserText(text, true);
      const config = this.getConfig();
      const response = await fetch("/api/jarvis-chat", {
        method: "POST", signal, headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ ...config, messages: [...this.history.slice(-12), { role: "user", content: text }], voice: true, stream: false }),
      });
      const output = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !output.reply?.trim()) throw new Error(output.error || "Voice Chat couldn't answer. Please continue in chat.");
      if (this.closed || signal.aborted) return;
      const reply = output.reply.trim();
      this.history.push({ role: "user", content: text }, { role: "assistant", content: reply });
      this.cb.onAuraText(reply); this.cb.onTurn(text, reply);
      this.set("speaking");
      const speech = await fetch("/api/tts", { method: "POST", signal, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ text: reply, persona: config.persona }) });
      if (this.closed || signal.aborted) return;
      if (speech.ok) {
        const blob = await speech.blob();
        if (this.closed || signal.aborted) return;
        this.objectUrl = URL.createObjectURL(blob);
        const player = new Audio(this.objectUrl); this.audio = player;
        await new Promise<void>((resolve, reject) => {
          this.endPlayback = resolve;
          player.onended = () => resolve(); player.onerror = () => reject(new Error("Audio playback failed. Your answer is available in chat."));
          signal.addEventListener("abort", () => { player.pause(); resolve(); }, { once: true });
          void player.play().catch(() => reject(new Error("Tap to allow audio playback, or continue in chat.")));
        });
      } else if (typeof speechSynthesis !== "undefined") {
        await new Promise<void>(resolve => {
          this.endPlayback = resolve;
          const utterance = new SpeechSynthesisUtterance(reply);
          utterance.lang = speechLocaleFor(reply);
          utterance.onend = () => resolve(); utterance.onerror = () => resolve();
          signal.addEventListener("abort", () => { speechSynthesis.cancel(); resolve(); }, { once: true });
          speechSynthesis.speak(utterance);
        });
      } else throw new Error("Spoken audio is unavailable. Your answer is available in chat.");
    } catch (error) {
      if (!this.closed && !controller.signal.aborted) this.fail(error instanceof Error ? error.message : "Voice Chat is unavailable. Please continue in chat.");
    } finally {
      this.stopAudio(); this.busy = false;
      if (this.abort === controller) this.abort = null;
      this.listen();
    }
  }
  private stopAudio() {
    this.audio?.pause(); this.audio = null;
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.endPlayback?.(); this.endPlayback = null;
  }
  private fail(message: string) { this.close(); this.cb.onError(message); this.set("error"); }
  interrupt() { this.abort?.abort(); this.stopAudio(); this.activity.reset(); }
  resume() { void this.context?.resume().catch(() => {}); }
  setMic(enabled: boolean) {
    this.enabled = enabled;
    this.stream?.getAudioTracks().forEach(track => { track.enabled = enabled; });
    if (!enabled) {
      const recorder = this.recorder; this.recorder = null; this.chunks = [];
      if (recorder?.state === "recording") recorder.stop();
    } else if (!this.recorder) this.listen();
  }
  // Audio-only fallback deliberately cannot accept camera/screen frames.
  setVideoAvailable(_on: boolean) {}
  sendFrame(_frame: string, _changed = true) {}
  close() {
    if (this.closed) return;
    this.closed = true; this.abort?.abort(); cancelAnimationFrame(this.frame);
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = null; this.chunks = []; this.stopAudio();
    this.stream?.getTracks().forEach(track => track.stop());
    void this.context?.close().catch(() => {});
    this.cb.onLevel?.(0); this.set("closed");
  }
}