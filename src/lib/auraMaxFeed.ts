import { isActive } from "./maxCore";
import { splitHandoffs } from "./maxEmployees";
import { goalTasks, type AuraMaxTask, type MaxObjective, type MaxTaskLink } from "./auraMaxWorkspace";

/** A truthful personal pulse from loaded work only. Date-only targets use the viewer's local day. */
export function maxScheduledTasks(tasks: AuraMaxTask[]) {
  return tasks.filter((t) => t.repeat && t.next_run_at && Number.isFinite(Date.parse(t.next_run_at)))
    .sort((a, b) => Date.parse(a.next_run_at ?? "") - Date.parse(b.next_run_at ?? "") || a.id.localeCompare(b.id));
}
export function maxFeedPulse(tasks: AuraMaxTask[], goals: MaxObjective[], links: MaxTaskLink[], now: Date) {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const upcoming = maxScheduledTasks(tasks);
  const objectives = goals.filter((g) => g.status === "active" && g.target && g.target <= date)
    .sort((a, b) => a.target.localeCompare(b.target) || a.id.localeCompare(b.id))
    .map((goal) => ({ goal, overdue: goal.target < date, tasks: goalTasks(tasks, links, goal.id) }));
  return {
    live: tasks.filter((t) => isActive(t.status)),
    done: tasks.filter((t) => t.status === "done"),
    attention: tasks.filter((t) => t.status === "failed" || (t.status === "done" && splitHandoffs(t.result ?? "").actions.length > 0)),
    upcoming, objectives,
  };
}