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

  /** An action passed the safety gate and is being carried out. */
  stepStarted() { this.active = true; this.steps++; this.nudges = 0; this.running++; this.cut = false; this.mark++; }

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
  end() { this.active = false; this.steps = 0; this.nudges = 0; this.cut = false; this.mark++; }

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
