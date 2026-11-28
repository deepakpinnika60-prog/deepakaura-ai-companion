import type { MaxRole, MaxStep } from "@/lib/maxCore";

/** ChatGPT-style work phases for a MAX task (Planning → Searching the web → Checking → Writing), derived from its real plan. */
export type MaxPhase = { key: string; label: string; state: "done" | "active" | "pending"; detail?: string };

const PHASE: Record<MaxRole, string> = {
  lead: "Planning the work",
  researcher: "Searching the web",
  app: "Reading your connected apps",
  analyst: "Checking facts & comparing",
  coder: "Running code on the cloud computer",
  writer: "Writing the result",
  reviewer: "Double-checking the answer",
};

export function maxPhases(plan: MaxStep[], running: boolean): MaxPhase[] {
  const activeIdx = running ? plan.findIndex((s) => s.status === "pending") : -1;
  const out: MaxPhase[] = [{ key: "plan", label: "Understanding the task & planning", state: plan.length ? "done" : running ? "active" : "pending" }];
  const roles: MaxRole[] = [];
  for (const s of plan) if (s.role !== "lead" && !roles.includes(s.role)) roles.push(s.role);
  for (const role of roles) {
    const mine = plan.map((s, i) => ({ s, i })).filter((x) => x.s.role === role);
    const active = mine.find((x) => x.i === activeIdx);
    const done = mine.every((x) => x.s.status !== "pending");
    const n = mine.length;
    const detail = active ? (active.s.query ? `“${active.s.query}”` : active.s.title) : n > 1 ? `${mine.filter((x) => x.s.status !== "pending").length}/${n} done` : undefined;
    out.push({ key: role, label: PHASE[role], state: active ? "active" : done ? "done" : "pending", ...(detail ? { detail } : {}) });
  }
  return out;
}
