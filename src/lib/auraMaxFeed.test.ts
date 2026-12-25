import { describe, expect, it } from "vitest";
import { maxFeedPulse, maxScheduledTasks } from "./auraMaxFeed";
import type { AuraMaxTask, MaxObjective, MaxTaskLink } from "./auraMaxWorkspace";
const task = (id: string, patch: Partial<AuraMaxTask> = {}): AuraMaxTask => ({ id, goal: id, status: "done", result: "Report", plan: [], log: [], error: null, created_at: "2026-12-25", updated_at: "2026-12-25", parent_id: null, artifacts: [], notes: [], inputs: [], suggestions: [], repeat: null, next_run_at: null, share_id: null, ...patch });
const goal = (id: string, target: string, status: MaxObjective["status"] = "active"): MaxObjective => ({ kind: "goal", id, title: id, notes: "", created_at: "today", target, status });
const now = new Date(2026, 11, 25, 12);
describe("MAX personal pulse", () => {
  it("orders by actual instant across timezone offsets with deterministic ties", () => {
    const pulse = maxScheduledTasks([
      task("late", { repeat: "daily", next_run_at: "2026-12-25T10:00:00-08:00" }),
      task("early", { repeat: "daily", next_run_at: "2026-12-25T15:00:00+05:30" }),
      task("tie-z", { repeat: "weekly", next_run_at: "2026-12-25T09:30:00Z" }),
      task("tie-a", { repeat: "weekly", next_run_at: "2026-12-25T09:30:00.000Z" }),
      task("invalid", { repeat: "daily", next_run_at: "not a date" }),
    ]);
    expect(pulse.map((t) => t.id)).toEqual(["early", "tie-a", "tie-z", "late"]);
  });
  it("surfaces overdue and today's active goals, never completed, paused or undated goals", () => {
    const pulse = maxFeedPulse([], [goal("today", "2026-12-25"), goal("overdue", "2026-12-20"), goal("future", "2026-12-26"), goal("done", "2026-12-20", "done"), goal("paused", "2026-12-20", "paused"), goal("empty", "")], [], now);
    expect(pulse.objectives.map((x) => [x.goal.id, x.overdue])).toEqual([["overdue", true], ["today", false]]);
  });
  it("counts linked follow-ups without assuming a completed task completes its goal", () => {
    const link: MaxTaskLink = {kind: "link", id: "link", taskId: "one", goalId: "g", conversationId: null, created_at: "today"};
    const pulse = maxFeedPulse([task("one"), task("two", {parent_id: "one"}), task("other")], [goal("g", "2026-12-25")], [link], now);
    expect(pulse.objectives[0]?.tasks.map((t) => t.id)).toEqual(["one", "two"]);
    expect(pulse.objectives[0]?.goal.status).toBe("active");
  });
  it("orders valid schedules and ignores null, invalid and unscheduled dates", () => {
    const pulse = maxFeedPulse([task("late", {repeat: "daily", next_run_at: "2026-12-27T00:00:00Z"}), task("early", {repeat: "weekly", next_run_at: "2026-12-26T00:00:00Z"}), task("invalid", {repeat: "daily", next_run_at: "invalid"}), task("none", {next_run_at: "2026-12-26T00:00:00Z"})], [], [], now);
    expect(pulse.upcoming.map((x) => x.id)).toEqual(["early", "late"]);
  });
  it("does not display unfinished or cancelled drafts as pending approvals", () => {
    const result = "## Ready for your approval\n- EMAIL: owner@example.com | Review | Draft body";
    const pulse = maxFeedPulse([task("done", {result}), task("running", {status: "running", result}), task("cancelled", {status: "cancelled", result}), task("failed", {status: "failed"})], [], [], now);
    expect(pulse.attention.map((x) => x.id)).toEqual(["done", "failed"]);
    expect(pulse.live.map((x) => x.id)).toEqual(["running"]);
  });
});
