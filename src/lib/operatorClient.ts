import { supabase } from "@/integrations/supabase/client";
import { nextRunAt, normalizeSchedule, type HandoffKind, type OpBox, type OpEvent, type OpLive, type OpResume } from "@/lib/operatorCore";

export type OperatorStep = { status: string; thought?: string; url?: string };
/** One moment of the live view: what the screen looked like and where AURA was acting. */
export type OperatorFrame = { shot: string; url?: string; status: string; thought?: string; focus?: OpBox; act?: string };
const MAX_FRAMES = 24;
export type OperatorView = {
  goal: string;
  steps: OperatorStep[];
  shot?: string;
  url?: string;
  /** Screen history for the live view and replay. */
  frames?: OperatorFrame[];
  /** AURA's latest reasoning, shown as a live caption. */
  thought?: string;
  /** Latest resumable state — lets the user take control or redirect AURA mid-task. */
  checkpoint?: OpResume;
  mode?: "browser" | "read";
  running: boolean;
  handoff?: { text: string; kind?: HandoffKind; url?: string; resume?: OpResume; live?: OpLive };
  watches?: { id: string; what: string; url: string; condition: string; target?: number | null }[];
  routines?: { id: string; goal: string; hour: number; days: number[] }[];
  error?: string;
  stopped?: boolean;
};

const PROFILE_KEY = "aura_form_profile";
export function operatorProfile(user?: { name?: string; email?: string } | null): Record<string, string> {
  let p: Record<string, string> = {};
  try { p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); } catch { /* none */ }
  return { ...(user?.name ? { name: user.name } : {}), ...(user?.email ? { email: user.email } : {}), ...p };
}

export class OperatorHttpError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Streams one Web Operator run; calls onEvent for every step. */
export async function runOperator(
  input: { goal: string; profile?: Record<string, string>; resume?: OpResume; approve?: boolean; takeover?: boolean; grab?: boolean; steer?: string },
  onEvent: (e: OpEvent) => void,
  signal?: AbortSignal,
) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new OperatorHttpError("Sign in to use the Web Operator.", 401);
  const res = await fetch("/api/operator", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new OperatorHttpError(j.error || `Operator ${res.status}`, res.status);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onEvent(JSON.parse(line) as OpEvent); } catch { /* partial */ }
    }
  }
}

/** Tells the server to close the paused cloud browser (user cancelled). Best effort. */
export async function closeOperator(resume?: OpResume) {
  if (!resume?.endpoint) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  await fetch("/api/operator", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ close: true, resume: { endpoint: resume.endpoint } }),
  }).catch(() => undefined);
}

/** Saves a routine AURA re-runs on schedule (India time). Throws with a readable message on failure. */
export async function saveRoutine(goal: string, hour: number, days: number[]) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in to save routines.");
  const s = normalizeSchedule({ hour, days });
  const { data: row, error } = await supabase.from("operator_routines")
    .insert({ user_id: data.user.id, goal: goal.slice(0, 600), hour: s.hour, days: s.days, next_run: nextRunAt(s.hour, s.days).toISOString() })
    .select("id").single();
  if (error || !row) throw new Error(/10 active/.test(error?.message ?? "") ? "You can keep up to 10 active routines." : "Couldn't save the routine.");
  return { id: row.id as string, goal, ...s };
}

/** Applies one streamed event to the card state. */
export function reduceOperator(v: OperatorView, e: OpEvent): OperatorView {
  switch (e.type) {
    case "step": {
      const steps = [...v.steps];
      const lastStep = steps[steps.length - 1];
      if (lastStep && lastStep.status === e.status && !lastStep.url) steps[steps.length - 1] = { ...lastStep, url: e.url ?? lastStep.url, thought: e.thought ?? lastStep.thought };
      else steps.push({ status: e.status, thought: e.thought, url: e.url });
      return { ...v, steps: steps.slice(-14), shot: e.shot ?? v.shot, url: e.url ?? v.url, mode: e.mode ?? v.mode,
        thought: e.thought ?? v.thought, checkpoint: e.checkpoint ?? v.checkpoint, frames: addFrame(v.frames, e) };
    }
    case "handoff":
      return { ...v, running: false, handoff: { text: e.text, kind: e.kind, url: e.url, resume: e.resume, live: e.live }, shot: e.shot ?? v.shot, url: e.url ?? v.url,
        checkpoint: e.resume ?? v.checkpoint, frames: e.shot ? addFrame(v.frames, { type: "step", status: "Waiting for you", shot: e.shot, url: e.url }) : v.frames };
    case "watch":
      return { ...v, watches: [...(v.watches ?? []), { id: e.id, what: e.what, url: e.url, condition: e.condition, target: e.target }] };
    case "routine":
      return { ...v, routines: [...(v.routines ?? []), { id: e.id, goal: e.goal, hour: e.hour, days: e.days }] };
    case "done":
      return { ...v, running: false, handoff: undefined, checkpoint: undefined, thought: undefined };
    case "error":
      return { ...v, running: false, error: e.error };
  }
}

/** Adds a live-view frame: a new screen, or an "about to act here" marker. Same screen + no marker just relabels. */
export function addFrame(frames: OperatorFrame[] = [], e: { type: "step"; status: string; thought?: string; url?: string; shot?: string; focus?: OpBox; act?: string }): OperatorFrame[] {
  if (!e.shot) return frames;
  const last = frames[frames.length - 1];
  const f: OperatorFrame = { shot: e.shot, url: e.url ?? last?.url, status: e.status, thought: e.thought, focus: e.focus, act: e.act };
  if (last && last.shot === e.shot) {
    // Same screen: attach the "about to act here" marker, or just relabel (keeping any marker).
    if (e.focus) return [...frames.slice(0, -1), { ...last, focus: e.focus, act: e.act, status: e.status, thought: e.thought ?? last.thought }];
    return last.focus ? frames : [...frames.slice(0, -1), { ...last, status: e.status, url: f.url }];
  }
  return [...frames, f].slice(-MAX_FRAMES);
}
