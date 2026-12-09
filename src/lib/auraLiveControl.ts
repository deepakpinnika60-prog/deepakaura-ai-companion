/** Runtime contracts, independent of task wording, language and provider text. */
import { liveFailureKind } from "./auraLiveRecovery";
import { LIVE_ACTIVITY_DETECTION } from "./auraLivePrompt";
export const LIVE_TIMING = {
  // Gemini video input is sampled at at most one frame per second.
  videoIntervalMs: 1000,
  // Let a moving hand settle before requesting visual guidance.
  visualSettleMs: 1000,
  // Pause that ends a spoken turn in the audio-only fallback; matches the Live end-of-speech window.
  speechSettleMs: LIVE_ACTIVITY_DETECTION.silenceDurationMs,
  // A lost tool turn must not trigger an unlimited series of paid check-ins.
  guidanceResponseMs: 15000,
  setupMs: 15000,
} as const;

/** Close-code policy plus provider diagnostic categories, never user prompt matching. */
export function liveDisconnectError(code: number, reason: string): string | null {
  if (liveFailureKind(code, reason) === "quota") return "AURA Live's voice service has reached its usage limit. Please try again after the limit resets.";
  if (liveFailureKind(code, reason) === "fatal") return "AURA Live could not start this session. Please try again later.";
  return null;
}

export class VisualGuidance {
  private active = false;
  private revision = 0;
  private checked = 0;
  private changedAt = 0;
  private pendingAt: number | null = null;
  private paused = false;
  start() { this.active = true; this.checked = 0; this.pendingAt = null; this.paused = false; }
  stop() { this.active = false; this.pendingAt = null; }
  frame(now: number, changed: boolean) {
    if (changed) { this.revision++; this.changedAt = now; }
  }
  mediaOff() { this.revision = 0; this.checked = 0; this.pendingAt = null; }
  complete() { this.pendingAt = null; }
  resume() { this.pendingAt = null; this.paused = false; }
  poll(now: number, idle: boolean, lastSpeech: number): "check" | "timeout" | null {
    if (!this.active || this.paused) return null;
    if (this.pendingAt !== null) {
      if (now - this.pendingAt >= LIVE_TIMING.guidanceResponseMs) {
        this.pendingAt = null; this.paused = true; return "timeout";
      }
      return null;
    }
    if (!idle || this.revision <= this.checked || now - this.changedAt < LIVE_TIMING.visualSettleMs || now - lastSpeech < LIVE_TIMING.speechSettleMs) return null;
    this.checked = this.revision;
    this.pendingAt = now;
    return "check";
  }
}

/** Hold a completed transcript until the next user turn: transcription can lag audio. */
export class LiveTurnBuffer {
  private user = "";
  private assistant = "";
  private completed = false;
  constructor(private deliver: (user: string, assistant: string) => void) {}
  input(text: string): { text: string; fresh: boolean } {
    const fresh = this.completed || !this.user;
    if (this.completed) this.flush();
    this.user += text;
    return { text: this.user.trim(), fresh };
  }
  output(text: string): string { this.assistant += text; return this.assistant.trim(); }
  complete() { this.completed = true; }
  flush() {
    const user = this.user.trim(), assistant = this.assistant.trim();
    this.user = ""; this.assistant = ""; this.completed = false;
    if (user || assistant) this.deliver(user, assistant);
  }
}