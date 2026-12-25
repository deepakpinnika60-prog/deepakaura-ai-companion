import type { MaxReminder, WorkspaceRecord } from "./auraMaxWorkspace";

export function reminderDue(reminder: Pick<MaxReminder, "status" | "dueAt">, now: number) {
  return (
    reminder.status === "due" ||
    (reminder.status === "scheduled" && Date.parse(reminder.dueAt) <= now)
  );
}

/** Only the server marks a reminder due. Rescheduling must choose a future instant. */
export function reminderSaveError(
  record: WorkspaceRecord,
  prior: WorkspaceRecord | null,
  now: number,
): string | null {
  if (record.kind !== "reminder") return null;
  const old = prior?.kind === "reminder" ? prior : null;
  if (!old && record.status !== "scheduled") return "New reminders must be scheduled.";
  if (record.status === "due" && (!old || old.status !== "due" || record.dueAt !== old.dueAt))
    return "Only MAX's scheduler can mark a reminder due.";
  if (record.status === "scheduled" && Date.parse(record.dueAt) <= now)
    return "Choose a future date and time.";
  if (old && record.status !== "scheduled" && record.dueAt !== old.dueAt)
    return "Reschedule the reminder before changing its date.";
  return null;
}
