/**
 * Shadow's team. One mind would mix planning, clicking, coding and checking; here each job has a
 * name, a fixed set of tools, and one coordinator that holds the only copy of the task's state.
 * The roles are logical: they share the models AURA already uses, not a model each.
 * Rules that keep them honest: an agent can only use its own tools, only one agent has the
 * computer at a time, stopping reaches everything, and nobody but the reviewer calls work checked.
 */
import { SkyLedger, type SkyLedgerStep } from "./skyLedger";
import type { SkyActionName, SkyThinkKind } from "./skyProtocol";

type AgentSpec = { label: string; does: string; acts: readonly SkyActionName[]; thinks: readonly (SkyThinkKind | "review")[] };
export const SKY_AGENTS = {
  coordinator: { label: "Coordinator", does: "Holds the task, hands each step to the right agent and puts the results together.", acts: [], thinks: [] },
  planner: { label: "Planner", does: "Works out the steps before a big job, and again when the plan stops fitting.", acts: [], thinks: ["plan"] },
  computer: { label: "Computer", does: "Uses the pointer, keyboard and windows of the computer in use.", acts: ["click", "double_click", "right_click", "type", "key", "scroll", "drag", "stroke", "open_app", "look", "read", "wait", "zoom", "clip", "window"], thinks: [] },
  browser: { label: "Browser", does: "Opens web addresses and app links.", acts: ["open_url"], thinks: [] },
  coder: { label: "Coder", does: "Writes whole files of code, runs commands and reads what they print.", acts: ["run"], thinks: ["code"] },
  researcher: { label: "Researcher", does: "Searches the web and answers from the pages it found.", acts: [], thinks: ["research"] },
  writer: { label: "Writer", does: "Careful writing and reasoning: an email, a summary, a calculation.", acts: [], thinks: ["answer"] },
  files: { label: "Files", does: "Finds, reads, writes, moves and zips files directly.", acts: ["files"], thinks: [] },
  reviewer: { label: "Reviewer", does: "Checks the finished work against what was asked before it is called done.", acts: [], thinks: ["review"] },
} as const satisfies Record<string, AgentSpec>;
export type SkyAgentId = keyof typeof SKY_AGENTS;
export const SKY_AGENT_IDS = Object.keys(SKY_AGENTS) as SkyAgentId[];
export const agentLabel = (id: string): string => (id in SKY_AGENTS ? SKY_AGENTS[id as SkyAgentId].label : "Shadow");

/** Which agent an action on the computer belongs to. */
export function agentFor(a: { action: SkyActionName }): SkyAgentId {
  return SKY_AGENT_IDS.find((id) => (SKY_AGENTS[id].acts as readonly SkyActionName[]).includes(a.action)) ?? "computer";
}
/** Which agent a piece of thinking belongs to. */
export function agentForThink(kind: SkyThinkKind | "review"): SkyAgentId {
  return SKY_AGENT_IDS.find((id) => (SKY_AGENTS[id].thinks as readonly string[]).includes(kind)) ?? "writer";
}
/** May this agent do this action? An agent that plans, searches or reviews never touches the computer. */
export const agentMay = (id: SkyAgentId, action: SkyActionName): boolean => (SKY_AGENTS[id].acts as readonly SkyActionName[]).includes(action);

export const SKY_TASK_STATES = ["idle", "running", "waiting", "paused", "done", "need_user", "stopped", "failed", "interrupted"] as const;
export type SkyTaskState = (typeof SKY_TASK_STATES)[number];
/** Who checked the result: nobody, Shadow itself (it gave proof), or the reviewer. */
export type SkyChecked = "none" | "self" | "reviewer";
export type SkyTaskRecord = {
  id: string; goal: string; status: SkyTaskState; agent: SkyAgentId; checked: SkyChecked; summary: string;
  steps: SkyLedgerStep[]; startedAt: number; endedAt: number | null;
};

export class SkyAgentRefused extends Error {}
export class SkyTaskCancelled extends Error {}

/** The one authoritative state of the task being worked on. Pure: the caller supplies the time and the id. */
export class SkyCoordinator {
  id = "";
  goal = "";
  status: SkyTaskState = "idle";
  agent: SkyAgentId = "coordinator";
  checked: SkyChecked = "none";
  summary = "";
  /** The reviewer has already been asked about this task. */
  reviewed = false;
  /** Only thinking has happened so far: nothing to keep if the user moves on. */
  provisional = false;
  startedAt = 0;
  endedAt: number | null = null;
  readonly ledger = new SkyLedger();
  private tail: Promise<void> = Promise.resolve();
  private holder: SkyAgentId | null = null;
  private epoch = 0;

  get active() { return this.status === "running" || this.status === "waiting" || this.status === "paused"; }
  get paused() { return this.status === "paused"; }
  /** Who has the computer right now, if anyone. */
  get holding() { return this.holder; }

  begin(id: string, goal: string, now: number, provisional = false) {
    this.epoch++;
    this.ledger.clear();
    this.id = id; this.goal = goal.trim().slice(0, 600); this.status = "running"; this.agent = "coordinator";
    this.checked = "none"; this.summary = ""; this.reviewed = false; this.provisional = provisional; this.startedAt = now; this.endedAt = null;
    this.holder = null; this.tail = Promise.resolve();
  }
  /** Thinking turned into doing: the task is real and is kept. */
  adopt(goal?: string) { this.provisional = false; if (goal?.trim() && !this.goal) this.goal = goal.trim().slice(0, 600); }

  /** The step is waiting on the user (an approval, their hand on the mouse); `running` again afterwards. */
  waiting(on: boolean) { if (this.status === "running" && on) this.status = "waiting"; else if (this.status === "waiting" && !on) this.status = "running"; }
  pause() { if (this.status === "running" || this.status === "waiting") { this.status = "paused"; return true; } return false; }
  resume() { if (this.status === "paused") { this.status = "running"; return true; } return false; }

  /**
   * Takes the computer for one step. Only an agent that owns the action gets it, and only one at a
   * time: a second caller waits for the first to let go. Resolves to the function that lets go.
   * A step that was waiting when the task was stopped never runs.
   */
  async claim(agent: SkyAgentId, action: SkyActionName): Promise<() => void> {
    if (!agentMay(agent, action)) throw new SkyAgentRefused(`${SKY_AGENTS[agent].label} may not ${action} on the computer.`);
    const epoch = this.epoch, before = this.tail;
    let release = () => {};
    this.tail = new Promise<void>((r) => { release = r; });
    await before;
    if (epoch !== this.epoch) { release(); throw new SkyTaskCancelled("The task was stopped before this step ran."); }
    this.holder = agent; this.agent = agent;
    let let_go = false;
    return () => { if (let_go) return; let_go = true; if (this.holder === agent) this.holder = null; release(); };
  }
  /** An agent that only thinks is shown as the one at work. */
  thinking(agent: SkyAgentId) { this.agent = agent; }

  /** Stop reaches everything: steps under way are closed and steps waiting for the computer never run. */
  cancel(): number { this.epoch++; this.holder = null; return this.ledger.cancelOpen(); }

  end(status: Exclude<SkyTaskState, "idle" | "running" | "waiting" | "paused">, now: number, o: { checked?: SkyChecked; summary?: string } = {}) {
    if (this.status === "idle") return;
    this.cancel();
    this.status = status; this.endedAt = now; this.agent = "coordinator";
    if (o.checked) this.checked = o.checked;
    if (o.summary) this.summary = o.summary.replace(/\s+/g, " ").trim().slice(0, 400);
  }
  reset() { this.cancel(); this.ledger.clear(); this.id = ""; this.goal = ""; this.status = "idle"; this.agent = "coordinator"; this.checked = "none"; this.summary = ""; this.reviewed = false; this.provisional = false; this.startedAt = 0; this.endedAt = null; }

  snapshot(): SkyTaskRecord {
    return { id: this.id, goal: this.goal, status: this.status, agent: this.agent, checked: this.checked, summary: this.summary, steps: this.ledger.list().slice(-120), startedAt: this.startedAt, endedAt: this.endedAt };
  }
}

/** What a task that stopped part-way is told when the user asks to carry it on. */
export function resumeText(t: Pick<SkyTaskRecord, "goal" | "steps">): string {
  const done = t.steps.filter((s) => s.state === "verified" || s.state === "executed").slice(-8).map((s) => s.text);
  return `Carry on with this task from where it stopped: ${t.goal.slice(0, 400)}${done.length ? `. Already done: ${done.join("; ")}. Check the screen first, do not repeat what is done.` : ""}`.slice(0, 1000);
}
