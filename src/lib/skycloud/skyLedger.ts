/**
 * The record of one task, step by step. A step is not "done" because it was asked for: it is
 * requested, then accepted by the safety gate, then executed by the laptop, and only verified when
 * looking again showed its effect. Pure: no timers, no network.
 */
import { onlyLooks, type SkyAction } from "./skyProtocol";
import type { SkyAgentId } from "./skyAgents";

export const SKY_STEP_STATES = ["requested", "accepted", "executed", "verified", "failed", "refused", "declined", "cancelled"] as const;
export type SkyStepState = (typeof SKY_STEP_STATES)[number];
export type SkyLedgerStep = { n: number; agent: SkyAgentId; text: string; state: SkyStepState; note?: string; at: number };

/** What each state may become. A step that ended (verified, failed, refused, declined, cancelled) stays as it is. */
const NEXT: Record<SkyStepState, readonly SkyStepState[]> = {
  requested: ["accepted", "refused", "declined", "cancelled", "failed"],
  accepted: ["executed", "verified", "failed", "declined", "cancelled"],
  executed: ["verified"],
  verified: [], failed: [], refused: [], declined: [], cancelled: [],
};
export const stepEnded = (s: SkyStepState) => NEXT[s].length === 0;

/** Text for a record that is stored: long digit runs (a phone, a card, a code) and addresses are masked. */
export function redact(text: string): string {
  return text.replace(/\d[\d\s-]{5,}\d/g, (m) => `${m.slice(0, 2)}…`).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => `${m.slice(0, 2)}…@…`).replace(/\s+/g, " ").trim().slice(0, 140);
}

export class SkyLedger {
  static readonly max = 240;
  private items: SkyLedgerStep[] = [];
  private seq = 0;

  /** A step someone asked for. Returns its number. */
  open(agent: SkyAgentId, text: string, now: number): number {
    const n = ++this.seq;
    this.items = [...this.items.slice(-(SkyLedger.max - 1)), { n, agent, text: redact(text), state: "requested", at: now }];
    return n;
  }

  /** Moves a step on. An impossible move (a finished step, a state out of order) is ignored and reported as false. */
  move(n: number, state: SkyStepState, note?: string): boolean {
    const step = this.items.find((s) => s.n === n);
    if (!step || !NEXT[step.state].includes(state)) return false;
    step.state = state;
    if (note) step.note = redact(note);
    return true;
  }

  /** Every step still under way is closed as cancelled: nothing is left looking as if it might yet run. */
  cancelOpen(): number {
    let count = 0;
    for (const s of this.items) if (s.state === "requested" || s.state === "accepted") { s.state = "cancelled"; count++; }
    return count;
  }

  list(): SkyLedgerStep[] { return this.items.map((s) => ({ ...s })); }
  get size() { return this.items.length; }
  count(state: SkyStepState): number { return this.items.filter((s) => s.state === state).length; }
  /** The last step that changed something on the computer and how it stands. */
  last(): SkyLedgerStep | undefined { return this.items[this.items.length - 1]; }
  /** A few lines for someone checking the work: what was done and what each step's evidence was. */
  summary(max = 14): string {
    return this.items.slice(-max).map((s) => `${s.n}. [${s.agent}] ${s.text}: ${s.state}${s.note ? ` (${s.note})` : ""}`).join("\n");
  }
  clear() { this.items = []; this.seq = 0; }
}

export type SkyEvidence = {
  detail: string;
  /** The controls on the screen after the step, and before it. */
  seen?: string;
  before?: string;
  /** The desktop app compared the screen itself. */
  changed?: boolean;
  /** The desktop app looked for the file afterwards. */
  verified?: boolean;
  check?: string;
};

/**
 * Was the step's effect seen? Decided from what came back after looking again, never from the fact
 * that the request was sent. "verified: false" means it ran but nothing showed that it worked.
 */
export function verifyStep(a: Pick<SkyAction, "action" | "op">, e: SkyEvidence): { verified: boolean; evidence: string } {
  const d = e.detail;
  // Looking is its own evidence: what was read is what is there.
  if (onlyLooks(a)) return { verified: true, evidence: "read from the computer" };
  if (a.action === "run") {
    if (a.op === "stop") return { verified: /stopped/i.test(d), evidence: /stopped/i.test(d) ? "the command was stopped" : "no confirmation that it stopped" };
    const code = /^exit code (-?\d+)/.exec(d)?.[1];
    if (code !== undefined) return { verified: code === "0", evidence: `exit code ${code}` };
    return /still running as j\d+/.test(d) ? { verified: true, evidence: "the command is running" } : { verified: false, evidence: "no exit code came back" };
  }
  if (a.action === "files") {
    if (typeof e.verified === "boolean") return { verified: e.verified, evidence: e.check ?? (e.verified ? "found afterwards" : "not found afterwards") };
    return { verified: false, evidence: "the helper reported it; the file was not looked at again" };
  }
  if (a.action === "type") {
    if (/the field shows the text/.test(d)) return { verified: true, evidence: "the field shows the text" };
    if (/was not in a text box|does not show them yet/.test(d)) return { verified: false, evidence: "the text was not seen in the field" };
  }
  if (a.action === "clip") return { verified: /copied \d+ characters/.test(d), evidence: /copied \d+ characters/.test(d) ? "the clipboard was written" : "no confirmation" };
  if (a.action === "open_app" || a.action === "open_url") {
    if (/its window is in front|^opened /.test(d)) return { verified: /its window is in front/.test(d) || e.changed === true, evidence: /its window is in front/.test(d) ? "its window is in front" : e.changed ? "the screen changed" : "no new window was seen yet" };
    if (/no new window appeared|no window of it was seen/.test(d)) return { verified: false, evidence: "no window of it was seen yet" };
  }
  // A click, a key, a scroll, a drag, a window move: the screen's controls are compared with before.
  const changed = typeof e.changed === "boolean" ? e.changed : e.seen !== undefined && e.before !== undefined ? e.seen !== e.before : undefined;
  if (changed === true) return { verified: true, evidence: "the screen changed" };
  if (changed === false) return { verified: false, evidence: "the screen's controls look the same as before" };
  return { verified: false, evidence: "the screen could not be read afterwards" };
}
