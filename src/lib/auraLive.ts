import { authHeaders } from "@/lib/authHeaders";
import { MicCleaner, StreamingResampler, VoiceActivity, PlaybackClock, reconnectDelay, RECONNECT_WINDOW_MS } from "./auraLiveSignal";
import { LIVE_TIMING, LiveTurnBuffer, VisualGuidance, liveDisconnectError } from "./auraLiveControl";
import { liveServerMessage, type LiveServerMessage } from "./auraLiveProtocol";
import { LIVE_RECOVERY, liveFailureKind } from "./auraLiveRecovery";
/**
 * AURA Live — real-time voice + camera over the Gemini Live API.
 *
 * One WebSocket carries everything: the mic is streamed as 16 kHz PCM, camera
 * or screen frames are streamed once a second (so AURA always sees *now*),
 * and Gemini streams its voice back as 24 kHz PCM. Gemini's own voice
 * detection decides when the user finished and sends `interrupted` when the
 * user talks over AURA, so barge-in is instant and playback stops at once.
 */

import { GUIDE_CHECK_TEXT } from "./auraLivePrompt";

export type LiveState = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "error" | "closed";

export type LiveConfig = {
  persona?: string;
  userName?: string;
  memories?: string[];
  customInstructions?: string;
  history?: { role: "user" | "assistant"; content: string }[];
  /** Which product opens the session; Sky Cloud gets its own instructions and tools from the server. */
  surface?: "live" | "skycloud" | "max";
};

/** What a product-specific tool handler gives back to the model. `silent` keeps the model from talking about it. */
export type LiveToolResult = { response: Record<string, unknown>; silent?: boolean };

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
  /** Tools the session itself does not know (Sky Cloud's ink and actions). Answered when the promise settles. */
  onTool?: (name: string, args: Record<string, unknown>) => Promise<LiveToolResult> | LiveToolResult;
  /** The user talked over AURA: anything still queued for this turn should stop. */
  onInterrupted?: () => void;
  /** The model finished its turn and is waiting again. */
  onTurnEnd?: () => void;
  /** Facts about the session the server granted (for example whether it may drive). */
  onSession?: (info: { drive: boolean }) => void;
};

const WS_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

// ---------- PCM helpers (pure, unit-tested) ----------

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

const WORKLET = `class AuraMic extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('aura-mic',AuraMic);`;

export class AuraLiveSession {
  private ws: WebSocket | null = null;
  private micStream: MediaStream | null = null;
  private micCtx: AudioContext | null = null;
  private micNode: AudioWorkletNode | null = null;
  private outCtx: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private speaker: GainNode | null = null;
  private speakerOn = true;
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
  /** Answers to product tool calls by id; null while one is still running. */
  private answered = new Map<string, LiveToolResult | null>();
  private micOn = true;
  private handle: string | undefined;
  private sessionTicket: string | undefined;
  private failover = false;
  private credentialFailures = 0;
  private connecting = false;
  private retries = 0;
  private dropSince = 0;
  private turns: LiveTurnBuffer;
  private responseActive = false;
  private state: LiveState = "connecting";
  private raf = 0;
  private lastLoud = 0;
  private dropAudio = false;
  // Reply latency for the bug detector: last heard user words → first audio of the answer.
  private heardAt = 0;
  private replyLatency: number | undefined;
  // Instant barge-in: duck AURA's voice the moment the user talks over it.
  private duckedAt = 0;
  // Step-by-step guidance: AURA watches the camera and checks in on its own.
  private guidance = new VisualGuidance();
  private videoAvailable = false;
  private reconnectTimer = 0;
  private setupTimer = 0;
  private tokenAbort: AbortController | null = null;

  constructor(private getConfig: () => LiveConfig, private cb: LiveCallbacks) {
    this.turns = new LiveTurnBuffer((user, assistant) => this.cb.onTurn(user, assistant));
  }

  /** Milliseconds from the user's last heard words to AURA's first audio in the latest turn. */
  lastReplyLatencyMs(): number | undefined {
    return this.replyLatency;
  }

  private set(s: LiveState) {
    if (this.state === s) return;
    this.state = s;
    this.cb.onState(s);
  }

  /** Call from a user tap: creates audio contexts while the gesture is fresh. */
  async start(opts: { mic?: boolean } = {}) {
    this.closed = false;
    const withMic = opts.mic !== false;
    if (!withMic) this.micOn = false;
    try {
    const AC: typeof AudioContext =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.outCtx = new AC();
    this.outGain = this.outCtx.createGain();
    this.analyser = this.outCtx.createAnalyser();
    this.analyser.fftSize = 256;
    this.outGain.connect(this.analyser);
    this.speaker = this.outCtx.createGain();
    this.speaker.gain.value = this.speakerOn ? 1 : 0;
    this.analyser.connect(this.speaker);
    this.speaker.connect(this.outCtx.destination);
    void this.outCtx.resume().catch(() => {});
    this.tickLevel();
    try {
      if (withMic) await this.startMic(AC);
    } catch {
      this.close();
      this.cb.onError("Microphone access denied. Enable it in your settings.");
      this.set("error");
      return;
    }
    await this.connect();
    } catch {
      this.fail("Audio couldn't start on this device. Please continue in chat.");
    }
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
    if (this.closed) { void ctx.close().catch(() => {}); return; }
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
    this.guideTick();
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
    if (this.duckedAt && !observation.voice && now - this.lastLoud >= LIVE_TIMING.speechSettleMs) this.unduck();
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
    if (this.closed || this.connecting) return;
    this.connecting = true;
    window.clearTimeout(this.reconnectTimer);
    this.ready = false;
    this.pending = [];
    this.pendingLen = 0;
    this.resampler.reset();
    this.set("connecting");
    let token: string;
    const abort = new AbortController();
    this.tokenAbort = abort;
    this.setupTimer = window.setTimeout(() => abort.abort(), LIVE_TIMING.setupMs);
    try {
      const res = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ ...this.getConfig(), handle: this.handle, sessionTicket: this.sessionTicket, failover: this.failover }),
        signal: abort.signal,
      });
      if (this.closed) return;
      const d = (await res.json().catch(() => ({}))) as { token?: string; error?: string; message?: string; sessionTicket?: string; resumed?: boolean; drive?: boolean };
      if (d.sessionTicket) this.sessionTicket = d.sessionTicket;
      if (!res.ok || !d.token) {
        if (res.status === 401 || res.status === 403 || d.error === "GEMINI_NOT_CONFIGURED") {
          this.fail(res.status === 401 || res.status === 403 ? "Sign in again to use AURA Live." : "AURA Live needs the Gemini key.");
          return;
        }
        if (res.status === 429 || res.status === 409 || d.error === "LIVE_PROVIDER_LIMIT" || d.error === "LIVE_SETUP_FAILED" || d.error === "LIVE_DISABLED" || d.error === "LIVE_RECOVERY_EXHAUSTED") { this.fail(d.message || "AURA Live is unavailable right now. Please continue in chat."); return; }
        throw new Error(d.error || `Live ${res.status}`);
      }
      token = d.token;
      this.cb.onSession?.({ drive: d.drive === true });
      if (d.resumed === false) this.handle = undefined;
      this.failover = false;
    } catch {
      if (!this.closed) this.reconnect();
      return;
    } finally {
      window.clearTimeout(this.setupTimer);
      if (this.tokenAbort === abort) this.tokenAbort = null;
      this.connecting = false;
    }
    if (this.closed) return;
    const ws = new WebSocket(`${WS_URL}?access_token=${encodeURIComponent(token)}`);
    this.ws = ws;
    this.setupTimer = window.setTimeout(() => { if (this.ws === ws && !this.ready) ws.close(); }, LIVE_TIMING.setupMs);
    ws.onopen = () => { if (!this.closed && this.ws === ws) ws.send(JSON.stringify({ setup: {} })); };
    ws.onmessage = async (e) => {
      let raw: string;
      try { raw = typeof e.data === "string" ? e.data : await (e.data as Blob).text(); } catch { return; }
      if (this.closed || this.ws !== ws) return;
      try {
        const parsed = liveServerMessage.safeParse(JSON.parse(raw));
        if (parsed.success) this.onServer(parsed.data);
      } catch { return; }
    };
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      window.clearTimeout(this.setupTimer);
      this.ready = false;
      this.ws = null;
      if (this.closed) return;
      if (liveFailureKind(event.code, event.reason) === "quota" && this.sessionTicket && ++this.credentialFailures < LIVE_RECOVERY.credentialAttempts) {
        this.handle = undefined;
        this.failover = true;
        this.responseActive = false;
        this.stopPlayback();
        void this.connect();
        return;
      }
      const error = liveDisconnectError(event.code, event.reason);
      if (error) { this.fail(error); return; }
      this.reconnect();
    };
  }

  private fail(message: string) {
    this.close();
    this.cb.onError(message);
    this.set("error");
  }

  private reconnect() {
    if (this.closed) return;
    this.ready = false;
    this.responseActive = false;
    this.stopPlayback();
    this.guidance.resume();
    const now = Date.now();
    if (!this.dropSince) this.dropSince = now;
    const remaining = RECONNECT_WINDOW_MS - (now - this.dropSince);
    if (remaining <= 0 || this.retries >= LIVE_RECOVERY.maxReconnects) { this.fail("AURA Live couldn't reconnect. Please continue in chat or try again later."); return; }
    this.set("connecting");
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      if (Date.now() - this.dropSince >= RECONNECT_WINDOW_MS) this.fail("AURA Live disconnected. Close and open again.");
      else void this.connect();
    }, Math.min(remaining, reconnectDelay(++this.retries)));
  }

  private onServer(m: LiveServerMessage) {
    if (m.setupComplete) {
      window.clearTimeout(this.setupTimer);
      this.ready = true;
      this.retries = 0;
      this.dropSince = 0;
      this.set("listening");
      return;
    }
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) {
      this.handle = m.sessionResumptionUpdate.newHandle;
    }
    if (m.sessionResumptionUpdate?.resumable === false) this.handle = undefined;
    if (m.goAway) { try { this.ws?.close(); } catch { /* noop */ } return; }
    if (m.toolCall?.functionCalls?.length) this.onToolCall(m.toolCall.functionCalls);
    if (m.toolCallCancellation) { this.guidance.complete(); this.cb.onInterrupted?.(); }
    const sc = m.serverContent;
    if (!sc) return;
    if (sc.interrupted || sc.turnComplete) this.dropAudio = false;
    if (sc.interrupted) {
      // Barge-in: user spoke over AURA — cut playback immediately.
      this.stopPlayback();
      this.responseActive = false;
      this.turns.complete();
      this.cb.onInterrupted?.();
      this.set("hearing");
    }
    if (sc.inputTranscription?.text) {
      const t = sc.inputTranscription.text;
      this.guidance.resume();
      this.heardAt = performance.now();
      this.replyLatency = undefined;
      const line = this.turns.input(t);
      this.cb.onUserText(line.text, line.fresh);
      if (this.state !== "speaking") this.set("thinking");
    }
    if (sc.outputTranscription?.text) {
      this.responseActive = !sc.turnComplete;
      this.cb.onAuraText(this.turns.output(sc.outputTranscription.text));
    }
    for (const p of sc.modelTurn?.parts ?? []) {
      if (p.inlineData?.data && (p.inlineData.mimeType ?? "").startsWith("audio/")) {
        if (this.heardAt) { this.replyLatency = performance.now() - this.heardAt; this.heardAt = 0; }
        this.play(p.inlineData.data);
      }
    }
    if (sc.turnComplete) {
      this.responseActive = false;
      this.guidance.complete();
      this.turns.complete();
      if (!this.sources.size) this.set("listening");
      this.cb.onTurnEnd?.();
    }
  }

  private onToolCall(calls: NonNullable<NonNullable<LiveServerMessage["toolCall"]>["functionCalls"]>) {
    const own: typeof calls = [];
    for (const c of calls) {
      const task = c.args?.["task"];
      if (c.name === "start_guidance") this.setGuide(true, typeof task === "string" ? task : "");
      else if (c.name === "end_guidance") this.setGuide(false);
      else if (c.name === "stay_quiet") this.guidance.complete();
      else if (c.name && this.cb.onTool) {
        // The same call again (a reconnect that resends it) is never a second click: it gets the answer it already had.
        if (c.id && this.answered.has(c.id)) { const r = this.answered.get(c.id); if (r) this.answer(c.id, c.name, r); continue; }
        void this.runTool(c.id, c.name, c.args ?? {});
        continue;
      }
      own.push(c);
    }
    if (!own.length) return;
    // Answer silently so AURA does not talk about the tool itself.
    this.send({
      toolResponse: {
        functionResponses: own.map((c) => ({ id: c.id, name: c.name, scheduling: "SILENT", response: { result: "ok" } })),
      },
    });
  }

  /** A product tool: the handler may take seconds (an approval, a click), so each call is answered on its own. */
  private async runTool(id: string | undefined, name: string, args: Record<string, unknown>) {
    const ws = this.ws;
    if (id) this.answered.set(id, null);
    let result: LiveToolResult;
    try { result = await this.cb.onTool!(name, args); } catch { result = { response: { result: "failed" } }; }
    if (id) {
      this.answered.set(id, result);
      // The newest 64 are enough: a resent call is one that was just made.
      for (const old of this.answered.keys()) { if (this.answered.size <= 64) break; this.answered.delete(old); }
    }
    // A reply for a connection that is gone would answer a call the new session never made; if it asks again, it is answered then.
    if (this.closed || this.ws !== ws) return;
    this.answer(id, name, result);
  }

  private answer(id: string | undefined, name: string, result: LiveToolResult) {
    this.send({ toolResponse: { functionResponses: [{ id, name, ...(result.silent ? { scheduling: "SILENT" } : {}), response: result.response }] } });
  }

  private setGuide(on: boolean, task = "") {
    if (on) this.guidance.start(); else this.guidance.stop();
    this.cb.onGuide?.(on ? task || "Guiding" : null);
  }

  /** While guiding, look at the camera again once the user has had time to do the step. */
  private guideTick() {
    if (!this.videoAvailable || !this.ready) return;
    const now = performance.now();
    const action = this.guidance.poll(now, this.state === "listening" && !this.sources.size && !this.responseActive, this.lastLoud);
    if (action === "check") this.send({ realtimeInput: { text: GUIDE_CHECK_TEXT } });
    if (action === "timeout") this.cb.onError("Visual guidance paused. Ask me to continue when you're ready.");
  }

  private flushTurn() {
    this.turns.flush();
  }

  private play(b64: string) {
    const ctx = this.outCtx;
    if (!ctx || !this.outGain || this.dropAudio) return;
    if (b64.length > LIVE_RECOVERY.maxAudioBytes * 4 / 3) return;
    let i16: Int16Array;
    try { i16 = base64ToInt16(b64); } catch { return; }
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
    this.responseActive = true;
    src.start(t);
    this.sources.add(src);
    this.set("speaking");
    src.onended = () => {
      this.sources.delete(src);
      if (!this.sources.size && this.state === "speaking") { this.unduck(); this.set(this.responseActive ? "thinking" : "listening"); }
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
    if (!this.ws || !this.ready || this.ws.readyState !== WebSocket.OPEN) return;
    // Drop live frames during congestion instead of retaining stale audio/video without a bound.
    if (this.ws.bufferedAmount > LIVE_RECOVERY.maxBufferedBytes) return;
    try { this.ws.send(JSON.stringify(obj)); } catch { try { this.ws.close(); } catch { /* transport already gone */ } }
  }

  /** Stream one camera/screen JPEG (base64, no data: prefix). */
  sendFrame(b64Jpeg: string, changed = true) {
    if (!this.videoAvailable || !this.ready || this.closed || !b64Jpeg) return;
    this.guidance.frame(performance.now(), changed);
    this.send({ realtimeInput: { video: { data: b64Jpeg, mimeType: "image/jpeg" } } });
    this.guideTick();
  }

  setVideoAvailable(on: boolean) {
    this.videoAvailable = on;
    this.guidance.mediaOff();
  }

  /** App-to-model note (mode changes, button presses) that must not cut off what AURA is saying. */
  sendNote(text: string) {
    this.send({ realtimeInput: { text } });
  }

  sendText(text: string) {
    this.stopPlayback();
    this.guidance.resume();
    this.send({ realtimeInput: { text } });
  }

  /** Mutes or unmutes AURA's voice without touching the session (typed turns answer on screen). */
  setSpeaker(on: boolean) {
    this.speakerOn = on;
    if (this.speaker && this.outCtx) this.speaker.gain.setValueAtTime(on ? 1 : 0, this.outCtx.currentTime);
  }

  /** Opens the microphone for a session that started typed-only. False when the user or the system refuses it. */
  async openMic(): Promise<boolean> {
    if (this.closed) return false;
    if (!this.micStream) {
      const AC: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      try { await this.startMic(AC); } catch { return false; }
    }
    this.setMic(true);
    return !!this.micStream;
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
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    this.pending = [];
    this.pendingLen = 0;
    this.resampler.reset();
    this.cleaner.reset();
    this.flushTurn();
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.reconnectTimer);
    window.clearTimeout(this.setupTimer);
    this.tokenAbort?.abort();
    this.tokenAbort = null;
    this.connecting = false;
    this.guidance.stop();
    this.cb.onGuide?.(null);
    this.responseActive = false;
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
