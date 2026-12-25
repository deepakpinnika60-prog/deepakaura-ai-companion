import { describe, expect, it } from "vitest";
import { reminderDue, reminderSaveError } from "./auraMaxReminders";
import {
  encodeWorkspace,
  decodeWorkspace,
  workspaceRecordSchema,
  type MaxReminder,
} from "./auraMaxWorkspace";
const now = Date.parse("2026-12-25T12:00:00.000Z");
const reminder: MaxReminder = {
  kind: "reminder",
  id: "a",
  created_at: "today",
  title: "తెలుగు సమీక్ష",
  status: "scheduled",
  dueAt: "2026-12-25T13:00:00.000Z",
};
describe("MAX timed reminder rules", () => {
  it("becomes due only at or after the chosen time", () => {
    expect(reminderDue(reminder, now)).toBe(false);
    expect(reminderDue(reminder, Date.parse(reminder.dueAt))).toBe(true);
    expect(reminderDue({ ...reminder, status: "done" }, now + 864e5)).toBe(false);
    expect(reminderDue({ ...reminder, status: "cancelled" }, now + 864e5)).toBe(false);
  });
  it("rejects past or invalid scheduling", () => {
    expect(
      reminderSaveError({ ...reminder, dueAt: new Date(now).toISOString() }, null, now),
    ).toContain("future");
    expect(workspaceRecordSchema.safeParse({ ...reminder, dueAt: "tomorrow" }).success).toBe(false);
  });
  it("does not allow the caller to forge a fired reminder", () => {
    expect(reminderSaveError({ ...reminder, status: "due" }, null, now)).not.toBeNull();
    expect(reminderSaveError({ ...reminder, status: "due" }, reminder, now)).not.toBeNull();
  });
  it("keeps completion, cancellation and rescheduling distinct", () => {
    expect(reminderSaveError({ ...reminder, status: "done" }, reminder, now)).toBeNull();
    expect(reminderSaveError({ ...reminder, status: "cancelled" }, reminder, now)).toBeNull();
    expect(
      reminderSaveError(
        { ...reminder, status: "done", dueAt: "2027-01-01T12:00:00.000Z" },
        reminder,
        now,
      ),
    ).not.toBeNull();
    expect(
      reminderSaveError(
        { ...reminder, status: "scheduled", dueAt: "2027-01-01T12:00:00.000Z" },
        reminder,
        now,
      ),
    ).toBeNull();
  });
  it("canonical UTC ordering includes the exact due boundary and excludes future records", () => {
    const due = encodeWorkspace({ ...reminder, dueAt: "2026-12-25T12:00:00Z" });
    const future = encodeWorkspace(reminder);
    const bound = '[MAX Workspace] {"dueAt":"2026-12-25T12:00:00.000Z"~';
    expect(due <= bound).toBe(true);
    expect(future > bound).toBe(true);
    expect(decodeWorkspace({ id: "a", content: due, created_at: "today" })).toMatchObject({
      title: "తెలుగు సమీక్ష",
      dueAt: "2026-12-25T12:00:00.000Z",
    });
  });
});
