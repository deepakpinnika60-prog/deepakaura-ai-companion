/**
 * Sky Cloud's task runner. One request from the user is one task, and a task is only over when the
 * model says so (finish), the user stops it, or the user gives a new instruction. A live voice model
 * goes quiet for reasons that have nothing to do with the task: a noise in the room cuts it off, or it
 * ends its turn after a single step. This keeps count of that and says when the app should tell the
 * model to carry on, so the user never has to ask twice. Pure state: no timers, no network.
 */
export const SKY_TASK = {
  /** The model ended its turn: carry on after this long, unless something happens first. */
  afterTurnMs: 900,
  /** The model was cut off (a sound, a word): give real speech time to arrive before carrying on. */
  afterCutMs: 1600,
  /** Nothing at all came back after a step. */
  stallMs: 12_000,
  /** Carry-on reminders in a row with no action in between, before the task is given up. */
  maxNudges: 3,
} as const;

export type SkyTaskCheck = "nudge" | "give-up" | null;

export class SkyTask {
  /** A task is running: the model has started acting and has not finished. */
  active = false;
  /** Actions done for the current task. */
  steps = 0;
  private nudges = 0;
  private running = 0;
  private mark = 0;
  private cut = false;
  /** The user's latest words, and the ones the running task started from. */
  private ask = "";
  private goal = "";
  private log: string[] = [];

  /** What the user said or typed. */
  heard(text: string) { const t = text.trim(); if (t) this.ask = t.slice(0, 300); }

  /** A step that was carried out, in a few words. */
  note(line: string) { this.log = [...this.log.slice(-5), line.slice(0, 120)]; }

  /** What a model that lost its thread needs to pick the task up again. */
  brief() { return { goal: this.goal, latest: this.ask, recent: [...this.log] }; }

  /** An action passed the safety gate and is being carried out. */
  stepStarted() { if (!this.active) { this.goal = this.ask; this.log = []; } this.active = true; this.steps++; this.nudges = 0; this.running++; this.cut = false; this.mark++; }

  /** The action is over. Returns how long to wait before checking that the model carried on. */
  stepEnded(): number {
    this.running = Math.max(0, this.running - 1);
    this.mark++;
    const wait = this.cut ? SKY_TASK.afterCutMs : SKY_TASK.stallMs;
    this.cut = false;
    return wait;
  }

  /** Something showed the model or the user is busy: words heard, words spoken, a tool call. */
  activity() { this.mark++; }

  /** The model was cut off. An action in flight will finish, but its answer may never reach the model. */
  interrupted() { if (this.running > 0) this.cut = true; }

  /** The task is over: finished, stopped, or replaced by a new instruction. */
  end() { this.active = false; this.goal = ""; this.log = []; this.steps = 0; this.nudges = 0; this.cut = false; this.mark++; }

  /** The model went quiet. A ticket to hand back to `check` later, or null when there is nothing to watch. */
  quiet(): number | null { return this.active && this.running === 0 ? this.mark : null; }

  /** Called a moment after `quiet`: nudge the model only if nothing at all happened in between. */
  check(ticket: number): SkyTaskCheck {
    if (!this.active || this.running > 0 || ticket !== this.mark) return null;
    if (this.nudges >= SKY_TASK.maxNudges) { this.end(); return "give-up"; }
    this.nudges++;
    this.mark++;
    return "nudge";
  }
}

type PlanResult = { response: Record<string, unknown>; silent?: boolean };

/**
 * Does the actions of one act call in order, each through the same gate and executor as a single one.
 * It stops at the first that did not go through (refused, failed, declined, held by the user) or when
 * the plan was overtaken by a new instruction, and tells the model what was done and what was not.
 */
export async function runPlan<A>(plan: A[], run: (a: A) => Promise<PlanResult>, describe: (a: A) => string, current: () => boolean = () => true): Promise<PlanResult> {
  const done: string[] = [];
  let last: PlanResult = { response: { result: "refused", reason: "There was no action to do." } };
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i] as A;
    if (i > 0 && !current()) return { response: { result: "cancelled", steps_done: done, reason: "The rest of these steps was dropped because something new came in. Check the newest frame." } };
    last = await run(a);
    if (plan.length === 1) return last;
    if (last.response["result"] !== "done") {
      return { response: { ...last.response, failed_step: describe(a), steps_done: done, steps_not_done: plan.slice(i + 1).map(describe), note: "The steps after the one that did not go through were not done. Deal with what happened, then go on." } };
    }
    const detail = typeof last.response["detail"] === "string" ? `: ${last.response["detail"].slice(0, 200)}` : "";
    done.push(`${describe(a)}${detail}`);
  }
  return { response: { ...last.response, steps_done: done } };
}
