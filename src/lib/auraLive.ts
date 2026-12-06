import { authHeaders } from "@/lib/authHeaders";
import { MicCleaner, StreamingResampler, VoiceActivity, PlaybackClock, reconnectDelay, RECONNECT_WINDOW_MS } from "./auraLiveSignal";
/**
 * AURA Live — real-time voice + camera over the Gemini Live API.
 *
 * One WebSocket carries everything: the mic is streamed as 16 kHz PCM, camera
 * or screen frames are streamed once a second (so AURA always sees *now*),
 * and Gemini streams its voice back as 24 kHz PCM. Gemini's own voice
 * detection decides when the user finished and sends `interrupted` when the
 * user talks over AURA, so barge-in is instant and playback stops at once.
 */

import { GUIDE_CHECK_TEXT, guideCheckDelay } from "./auraLivePrompt";

export type LiveState = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "error" | "closed";

export type LiveConfig = {
  persona?: string;
  userName?: string;
  memories?: string[];
  customInstructions?: string;
  history?: { role: "user" | "assistant"; content: string }[];
};

export type LiveCallbacks = {
  onState: (s: LiveState) => void;
  /** Everything the user has said in the current sentence; `fresh` = a new sentence began. */
  onUserText: (text: string, fresh: boolean) => void;
  onAuraText: (text: string) => void;
  onTurn: (user: string, aura: string) => void;
  onError: (msg: string) => void;
  onLevel?: (lvl: number) => void;
  /** AURA started / stopped guiding a step-by-step task through the camera. */
  onGuide?: (task: string | null) => void;
};

const WS_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

// ---------- PCM helpers (pure, unit-tested) ----------

/** Linear resample of mono float audio. */
export function resampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const f = pos - i0;
    out[i] = input[i0] * (1 - f) + input[i1] * f;
  }
  return out;
}

export function floatToInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToInt16(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
}

/** Mic loudness (after echo cancellation) that counts as the user talking over AURA. */
export const BARGE_RMS = 0.045;
export const BARGE_HOLD_MS = 200;

const WORKLET = `class AuraMic extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('aura-mic',AuraMic);`;

type ServerMsg = {
  setupComplete?: unknown;
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data: string; mimeType?: string } }[] };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    interrupted?: boolean;
    turnComplete?: boolean;
    generationComplete?: boolean;
  };
  sessionResumptionUpdate?: { newHandle?: string; resumable?: boolean };
  goAway?: unknown;
  toolCall?: { functionCalls?: { id?: string; name?: string; args?: { task?: string } }[] };
};

export class AuraLiveSession {
  private ws: WebSocket | null = null;
  private micStream: MediaStream | null = null;
  private micCtx: AudioContext | null = null;
  private micNode: AudioWorkletNode | null = null;
  private outCtx: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private playbackClock = new PlaybackClock();
  private resampler = new StreamingResampler();
  private cleaner = new MicCleaner();
  private activity = new VoiceActivity();
  private pending: Float32Array[] = [];
  private pendingLen = 0;
  private ready = false;
  private closed = false;
  private micOn = true;
  private handle: string | undefined;
  private retries = 0;
  private dropSince = 0;
  private userAcc = "";
  private auraAcc = "";
  private state: LiveState = "connecting";
  private raf = 0;
  private lastLoud = 0;
  private dropAudio = false;
  // What the user said, shown on screen. Kept across turn boundaries because
  // Gemini's transcript often arrives a little after AURA starts replying.
  private heardLine = "";
  private heardAt = 0;
  private auraSpoke = false;
  private flushTimer = 0;
  // Instant barge-in: duck AURA's voice the moment the user talks over it.
  private duckedAt = 0;
  // Step-by-step guidance: AURA watches the camera and checks in on its own.
  private guiding = false;
  private guideStarted = 0;
  private quietStreak = 0;
  private idleSince = 0;
  private lastFrameAt = 0;
  private checkPending = 0;
  private guideTimer = 0;

  constructor(private getConfig: () => LiveConfig, private cb: LiveCallbacks) {}

  private set(s: LiveState) {
    if (this.state === s) return;
    this.state = s;
    if (s === "listening") this.idleSince = performance.now();
    this.cb.onState(s);
  }

  /** Call from a user tap: creates audio contexts while the gesture is fresh. */
  async start() {
    this.closed = false;
    const AC: typeof AudioContext =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.outCtx = new AC();
    this.outGain = this.outCtx.createGain();
    this.analyser = this.outCtx.createAnalyser();
    this.analyser.fftSize = 256;
    this.outGain.connect(this.analyser);
    this.analyser.connect(this.outCtx.destination);
    void this.outCtx.resume().catch(() => {});
    this.tickLevel();
    this.guideTimer = window.setInterval(() => this.guideTick(), 500);
    try {
      await this.startMic(AC);
    } catch {
      this.close();
      this.cb.onError("Microphone access denied. Enable it in your settings.");
      this.set("error");
      return;
    }
    await this.connect();
  }

  resume() {
    void this.outCtx?.resume().catch(() => {});
    void this.micCtx?.resume().catch(() => {});
  }

  private async startMic(AC: typeof AudioContext) {
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    if (this.closed) { this.micStream.getTracks().forEach((t) => t.stop()); return; }
    let ctx: AudioContext;
    try { ctx = new AC({ sampleRate: 16000 }); } catch { ctx = new AC(); }
    this.micCtx = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    const src = ctx.createMediaStreamSource(this.micStream);
    const node = new AudioWorkletNode(ctx, "aura-mic");
    this.micNode = node;
    const rate = ctx.sampleRate;
    node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onMicChunk(e.data, rate);
    src.connect(node);
    // Keep the graph pulling without making any sound.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute);
    mute.connect(ctx.destination);
    void ctx.resume().catch(() => {});
  }

  private onMicChunk(chunk: Float32Array, rate: number) {
    if (!this.micOn || this.closed) return;
    chunk = this.cleaner.process(chunk, rate);
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
    const rms = Math.sqrt(sum / chunk.length);
    const now = performance.now();
    this.localBargeIn(rms, now);
    if (!this.ready) return;
    const pcm = this.resampler.process(chunk, rate, 16000);
    this.pending.push(pcm);
    this.pendingLen += pcm.length;
    if (this.pendingLen < 1600) return; // ~100 ms per message
    const all = new Float32Array(this.pendingLen);
    let o = 0;
    for (const p of this.pending) { all.set(p, o); o += p.length; }
    this.pending = [];
    this.pendingLen = 0;
    const i16 = floatToInt16(all);
    this.send({ realtimeInput: { audio: { data: bytesToBase64(new Uint8Array(i16.buffer)), mimeType: "audio/pcm;rate=16000" } } });
    if (this.state === "listening" && performance.now() - this.lastLoud < 300) this.set("hearing");
  }

  /**
   * Like Gemini: as soon as the user's own voice (echo-cancelled mic) stays loud
   * for ~0.2 s while AURA talks, AURA's voice drops right away; Gemini's
   * `interrupted` then stops it fully. If it was only noise, volume comes back.
   */
  private localBargeIn(rms: number, now: number) {
    const observation = this.activity.observe(rms, now, this.state === "speaking");
    if (observation.voice) this.lastLoud = now;
    if (observation.interrupt) this.duck(now);
    if (this.duckedAt && now - this.duckedAt > 1600 && now - this.lastLoud > 400) this.unduck();
  }

  private duck(now: number) {
    if (this.duckedAt || !this.outGain || !this.outCtx) return;
    this.duckedAt = now;
    this.outGain.gain.setTargetAtTime(0.1, this.outCtx.currentTime, 0.03);
  }

  private unduck() {
    this.duckedAt = 0;
    this.activity.reset();
    if (this.outGain && this.outCtx) {
      this.outGain.gain.cancelScheduledValues(this.outCtx.currentTime);
      this.outGain.gain.setValueAtTime(1, this.outCtx.currentTime);
    }
  }

  private async connect() {
    this.ready = false;
    this.pending = [];
    this.pendingLen = 0;
    this.resampler.reset();
    this.set("connecting");
    let token: string;
    try {
      const res = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ ...this.getConfig(), handle: this.handle }),
      });
      const d = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !d.token) throw new Error(d.error || `Live ${res.status}`);
      token = d.token;
    } catch (e) {
      this.close();
      this.cb.onError(e instanceof Error && e.message === "GEMINI_NOT_CONFIGURED" ? "AURA Live needs the Gemini key." : "Couldn't connect to AURA Live. Check your internet.");
      this.set("error");
      return;
    }
    if (this.closed) return;
    const ws = new WebSocket(`${WS_URL}?access_token=${encodeURIComponent(token)}`);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ setup: {} }));
    ws.onmessage = async (e) => {
      const raw = typeof e.data === "string" ? e.data : await (e.data as Blob).text();
      if (this.closed || this.ws !== ws) return;
      let m: ServerMsg;
      try { m = JSON.parse(raw) as ServerMsg; } catch { return; }
      this.onServer(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ready = false;
      this.ws = null;
      if (this.closed) return;
      // Gemini sessions end after a while (goAway) — resume seamlessly.
      const now = Date.now();
      if (!this.dropSince) this.dropSince = now;
      if (now - this.dropSince < RECONNECT_WINDOW_MS) {
        this.retries++;
        setTimeout(() => { if (!this.closed) void this.connect(); }, reconnectDelay(this.retries));
      } else {
        this.cb.onError("AURA Live disconnected. Close and open again.");
        this.set("error");
      }
    };
  }

  private onServer(m: ServerMsg) {
    if (m.setupComplete) {
      this.ready = true;
      this.retries = 0;
      this.dropSince = 0;
      this.set("listening");
      return;
    }
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) {
      this.handle = m.sessionResumptionUpdate.newHandle;
    }
    if (m.goAway) { try { this.ws?.close(); } catch { /* noop */ } return; }
    if (m.toolCall?.functionCalls?.length) this.onToolCall(m.toolCall.functionCalls);
    const sc = m.serverContent;
    if (!sc) return;
    if (sc.interrupted || sc.turnComplete) this.dropAudio = false;
    if (sc.interrupted) {
      // Barge-in: user spoke over AURA — cut playback immediately.
      this.stopPlayback();
      this.flushTurn();
      this.set("hearing");
    }
    if (sc.inputTranscription?.text) {
      const t = sc.inputTranscription.text;
      const now = performance.now();
      const fresh = !this.heardLine || (this.auraSpoke && now - this.heardAt > 1500);
      if (fresh) { this.heardLine = ""; this.auraSpoke = false; }
      this.heardLine += t;
      this.heardAt = now;
      this.userAcc += t;
      this.cb.onUserText(this.heardLine.trim(), fresh);
      if (this.state !== "speaking") this.set("thinking");
    }
    if (sc.outputTranscription?.text) {
      this.auraSpoke = true;
      this.auraAcc += sc.outputTranscription.text;
      this.cb.onAuraText(this.auraAcc.trim());
    }
    for (const p of sc.modelTurn?.parts ?? []) {
      if (p.inlineData?.data && (p.inlineData.mimeType ?? "").startsWith("audio/")) this.play(p.inlineData.data);
    }
    if (sc.turnComplete) {
      this.checkPending = 0;
      // Late transcript pieces still belong to this turn: save it a moment later.
      window.clearTimeout(this.flushTimer);
      this.flushTimer = window.setTimeout(() => this.flushTurn(), 1000);
      if (!this.sources.size) this.set("listening");
    }
  }

  private onToolCall(calls: { id?: string; name?: string; args?: { task?: string } }[]) {
    for (const c of calls) {
      if (c.name === "start_guidance") this.setGuide(true, c.args?.task ?? "");
      else if (c.name === "end_guidance") this.setGuide(false);
      else if (c.name === "stay_quiet") this.quietStreak++;
    }
    // Answer silently so AURA does not talk about the tool itself.
    this.send({
      toolResponse: {
        functionResponses: calls.map((c) => ({ id: c.id, name: c.name, response: { result: "ok", scheduling: "SILENT" } })),
      },
    });
  }

  private setGuide(on: boolean, task = "") {
    this.guiding = on;
    this.quietStreak = 0;
    this.checkPending = 0;
    this.guideStarted = performance.now();
    this.cb.onGuide?.(on ? task || "Guiding" : null);
  }

  /** While guiding, look at the camera again once the user has had time to do the step. */
  private guideTick() {
    if (!this.guiding || !this.ready || this.state !== "listening") return;
    const now = performance.now();
    if (now - this.guideStarted > 20 * 60_000) { this.setGuide(false); return; }
    if (this.checkPending && now - this.checkPending < 12000) return;
    if (now - this.lastFrameAt > 2500) return; // camera off: nothing to watch
    if (now - this.lastLoud < 1500) return; // user is talking
    if (now - this.idleSince < guideCheckDelay(this.quietStreak)) return;
    this.checkPending = now;
    this.idleSince = now;
    this.send({ realtimeInput: { text: GUIDE_CHECK_TEXT } });
  }

  private flushTurn() {
    window.clearTimeout(this.flushTimer);
    this.flushTimer = 0;
    const u = this.userAcc.trim();
    const a = this.auraAcc.trim();
    this.userAcc = "";
    this.auraAcc = "";
    if (u || a) this.cb.onTurn(u, a);
  }

  private play(b64: string) {
    const ctx = this.outCtx;
    if (!ctx || !this.outGain || this.dropAudio) return;
    const i16 = base64ToInt16(b64);
    if (!i16.length) return;
    const buf = ctx.createBuffer(1, i16.length, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < i16.length; i++) ch[i] = i16[i] / 0x8000;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.outGain);
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    // Small jitter buffer: when a reply starts (or the network fell behind),
    // start slightly ahead so late chunks don't cause choppy, stuck-sounding voice.
    const t = this.playbackClock.schedule(ctx.currentTime, buf.duration);
    this.quietStreak = 0;
    src.start(t);
    this.sources.add(src);
    this.set("speaking");
    src.onended = () => {
      this.sources.delete(src);
      if (!this.sources.size && this.state === "speaking") { this.unduck(); this.set("listening"); }
    };
  }

  private stopPlayback() {
    for (const s of this.sources) { try { s.stop(); } catch { /* noop */ } }
    this.sources.clear();
    this.playbackClock.reset();
    this.unduck();
  }

  private tickLevel() {
    const a = this.analyser;
    if (!a || !this.cb.onLevel) return;
    const data = new Uint8Array(a.frequencyBinCount);
    const loop = () => {
      if (this.closed) return;
      a.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
      this.cb.onLevel?.(Math.min(1, Math.sqrt(sum / data.length) * 3));
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  private send(obj: unknown) {
    if (this.ws && this.ready && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  /** Stream one camera/screen JPEG (base64, no data: prefix). */
  sendFrame(b64Jpeg: string) {
    this.lastFrameAt = performance.now();
    this.send({ realtimeInput: { video: { data: b64Jpeg, mimeType: "image/jpeg" } } });
  }

  sendText(text: string) {
    this.stopPlayback();
    this.send({ realtimeInput: { text } });
  }

  setMic(on: boolean) {
    this.micOn = on;
    this.micStream?.getAudioTracks().forEach((t) => { t.enabled = on; });
    if (!on) {
      this.activity.reset();
      this.cleaner.reset();
      this.resampler.reset();
      this.pending = [];
      this.pendingLen = 0;
      this.send({ realtimeInput: { audioStreamEnd: true } });
    }
  }

  /** Stop AURA talking right now (e.g. tapping the capsule). */
  interrupt() {
    this.dropAudio = true;
    this.stopPlayback();
    this.flushTurn();
    if (this.state === "speaking") this.set("listening");
  }

  close() {
    this.closed = true;
    this.ready = false;
    this.pending = [];
    this.pendingLen = 0;
    this.resampler.reset();
    this.cleaner.reset();
    this.flushTurn();
    cancelAnimationFrame(this.raf);
    window.clearInterval(this.guideTimer);
    this.stopPlayback();
    try { this.ws?.close(); } catch { /* noop */ }
    this.ws = null;
    this.micNode?.disconnect();
    this.micStream?.getTracks().forEach((t) => t.stop());
    void this.micCtx?.close().catch(() => {});
    void this.outCtx?.close().catch(() => {});
    this.micCtx = this.outCtx = null;
    this.set("closed");
  }
}
