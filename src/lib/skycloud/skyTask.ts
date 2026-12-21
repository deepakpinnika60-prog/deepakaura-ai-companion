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
  maxNudges: 4,
  /** From this many steps on, "done" is sent back once to be checked when it comes with no proof. */
  proofFrom: 3,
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
  /** The steps the stronger mind laid out for this task. */
  private steps_ = "";
  /** The last step did not go through. */
  private failed = false;
  /** Finish was already sent back once to be checked. */
  private asked = false;
  private attempts: { key: string; detail: string; ok: boolean }[] = [];
  private misses = 0;
  private replans = 0;
  private recoveryScreens = new Set<string>();

  /** Bounded task-local observations, not private screen contents or a model's hidden reasoning. */
  attempted(key: string, detail: string, ok: boolean) {
    this.attempts = [...this.attempts.slice(-11), { key, detail: detail.slice(0, 260), ok }];
    this.misses = ok ? 0 : this.misses + 1;
    if (!ok) this.failed = true;
  }

  /** Do not hammer the same failed route, or spend a planning call on every ordinary step. */
  shouldReplan(screen: string): boolean {
    if (this.misses < 2 || this.replans >= 2 || this.recoveryScreens.has(screen)) return false;
    this.replans++; this.misses = 0; this.recoveryScreens.add(screen);
    return true;
  }

  recoveryNote() {
    return this.attempts.map((a) => `${a.ok ? "worked" : "failed"}: ${a.key}: ${a.detail}`).join("\n");
  }

  /** What the user said or typed. */
  heard(text: string) { const t = text.trim(); if (t) this.ask = t.slice(0, 300); }

  /** A new request begins: a plan made for an earlier one no longer applies. */
  fresh() { if (!this.active) this.steps_ = ""; }

  /** A step that was carried out, in a few words. */
  note(line: string) { this.log = [...this.log.slice(-7), line.slice(0, 120)]; }

  /** The plan for the running task, or for the one about to start. */
  plan(text: string) { this.steps_ = text.trim().slice(0, 900); }

  /** How the last step went. */
  outcome(ok: boolean, observation = false) { if (!ok || !observation) this.failed = !ok; }

  /** What a model that lost its thread needs to pick the task up again. */
  brief() { return { goal: this.goal, latest: this.ask, recent: [...this.log], ...(this.steps_ ? { plan: this.steps_ } : {}), ...(this.attempts.length ? { attempts: this.recoveryNote() } : {}) }; }

  /**
   * Thinking, searching or writing code is under way: nothing is wrong when the model is quiet meanwhile.
   * It does not start a task by itself: a question can be thought about without anything being done.
   */
  hold() { this.running++; this.mark++; }
  release(): number { this.running = Math.max(0, this.running - 1); this.mark++; return SKY_TASK.stallMs; }

  /**
   * Missing proof is sent back once. A known failed step blocks success until repaired;
   * stopping or needing the user is always available, so a failed task cannot trap the user.
   * Returns what to tell it, or null when the task may end.
   */
  mayFinish(outcome: string, proof: string): string | null {
    if (outcome !== "done" || !this.active) return null;
    if (this.failed) return "The last step did not go through, so the task is not shown to be done. Look at what is there now, repair the failed route or say need_user. Repeating finish cannot turn a failure into success.";
    if (this.asked || this.steps < SKY_TASK.proofFrom) return null;
    if (!this.failed && proof.trim().length >= 8) return null;
    this.asked = true;
    this.mark++;
    return "Before ending, check the result: look at the window that should have changed, read the file back or read the command's output. Then call finish again with proof saying what you saw; if it is not right, fix it first.";
  }

  /** An action passed the safety gate and is being carried out. */
  stepStarted() { if (!this.active) { this.goal = this.ask; this.log = []; this.asked = false; this.failed = false; } this.active = true; this.steps++; this.nudges = 0; this.running++; this.cut = false; this.mark++; }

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
  end() { this.active = false; this.goal = ""; this.log = []; this.steps_ = ""; this.failed = false; this.asked = false; this.steps = 0; this.nudges = 0; this.cut = false; this.attempts = []; this.misses = 0; this.replans = 0; this.recoveryScreens.clear(); this.mark++; }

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

/**
 * Long text Sky Cloud is carrying: something the stronger mind wrote, a file it read, a command's
 * output, the clipboard. A voice model cannot repeat a page of code exactly, so it passes the name
 * (d1, d2, ...) and the app puts the full text where it is asked to.
 */
export class SkyDrafts {
  private items: { name: string; label: string; text: string }[] = [];
  private seq = 0;
  static readonly keep = 12;
  static readonly max = 60_000;

  /** Keeps a text and returns its name. */
  put(label: string, text: string): string {
    const name = `d${++this.seq}`;
    this.items = [...this.items.slice(-(SkyDrafts.keep - 1)), { name, label: label.replace(/\s+/g, " ").slice(0, 60), text: text.slice(0, SkyDrafts.max) }];
    return name;
  }
  get(name: string | undefined): string | undefined { return this.items.find((d) => d.name === name)?.text; }
  /** What is being carried, newest last, for a model that lost its thread. */
  list(): string[] { return this.items.slice(-5).map((d) => `${d.name} (${d.label}, ${d.text.length} characters)`); }
  clear() { this.items = []; }
}

/** A long result as the model should see it: the start, and the draft that holds all of it. */
export function shorten(text: string, max: number, draft: string): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n[... ${text.length - max} more characters; the whole text is draft ${draft}]`;
}
