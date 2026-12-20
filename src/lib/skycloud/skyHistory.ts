/**
 * Sky Cloud's task history: what was asked on this computer, the steps taken and how each stands.
 * It is the user's own private record (their rows only) and is kept apart from what AURA remembers
 * about them. No typed text, passwords or screen contents are stored: step lines are already shortened and masked.
 */
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { SKY_TASK_STATES, type SkyChecked, type SkyTaskRecord, type SkyTaskState } from "./skyAgents";
import { SKY_STEP_STATES, type SkyLedgerStep } from "./skyLedger";

export type SkyTaskRow = { id: string; goal: string; status: SkyTaskState; checked: SkyChecked; summary: string; steps: SkyLedgerStep[]; startedAt: string; endedAt: string | null; updatedAt: string };

/** Saves the task as it stands now. Returns false when it could not be saved; the task itself is never held up. */
export async function saveSkyTask(t: SkyTaskRecord): Promise<boolean> {
  if (!t.id || t.status === "idle" || !t.goal) return false;
  const { error } = await supabase.from("sky_tasks").upsert({
    id: t.id, goal: t.goal, status: t.status, checked: t.checked, summary: t.summary, steps: t.steps as unknown as NonNullable<Json>,
    started_at: new Date(t.startedAt).toISOString(), ended_at: t.endedAt ? new Date(t.endedAt).toISOString() : null, updated_at: new Date().toISOString(),
  });
  return !error;
}

/** Steps as they were stored, read back defensively: a row from an older version must not break the page. */
export function readSteps(raw: unknown): SkyLedgerStep[] {
  if (!Array.isArray(raw)) return [];
  const out: SkyLedgerStep[] = [];
  for (const s of raw.slice(-120)) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    const state = SKY_STEP_STATES.find((x) => x === o["state"]);
    if (!state || typeof o["text"] !== "string") continue;
    out.push({ n: Number(o["n"]) || out.length + 1, agent: String(o["agent"] ?? "computer") as SkyLedgerStep["agent"], text: o["text"].slice(0, 140), state, at: Number(o["at"]) || 0, ...(typeof o["note"] === "string" ? { note: o["note"].slice(0, 140) } : {}) });
  }
  return out;
}

export async function listSkyTasks(limit = 12): Promise<SkyTaskRow[]> {
  const { data, error } = await supabase.from("sky_tasks").select("id,goal,status,checked,summary,steps,started_at,ended_at,updated_at").order("started_at", { ascending: false }).order("id").limit(limit);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id, goal: r.goal, summary: r.summary, steps: readSteps(r.steps), startedAt: r.started_at, endedAt: r.ended_at, updatedAt: r.updated_at,
    status: SKY_TASK_STATES.find((s) => s === r.status) ?? "stopped", checked: r.checked === "reviewer" || r.checked === "self" ? r.checked : "none",
  }));
}

export async function deleteSkyTask(id: string): Promise<boolean> {
  const { error } = await supabase.from("sky_tasks").delete().eq("id", id);
  return !error;
}
