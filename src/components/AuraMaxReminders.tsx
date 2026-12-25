import { useEffect, useState } from "react";
import { Bell, Check, Plus, X, PenLine } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { reminderDue } from "@/lib/auraMaxReminders";
import type { MaxReminder, WorkspaceRecord } from "@/lib/auraMaxWorkspace";

export function AuraMaxReminders({
  reminders,
  signedIn,
  onSave,
  onDelete,
}: {
  reminders: MaxReminder[];
  signedIn: boolean;
  onSave: (record: WorkspaceRecord, id?: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<MaxReminder | null | undefined>();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, []);
  function edit(reminder: MaxReminder | null) {
    setEditing(reminder);
    setTitle(reminder?.title ?? "");
    setError("");
    if (reminder) {
      const d = new Date(reminder.dueAt);
      setDate(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    } else setDate("");
  }
  async function change(reminder: MaxReminder, status: "done" | "cancelled") {
    setBusy(true);
    try {
      await onSave(
        { kind: "reminder", title: reminder.title, dueAt: reminder.dueAt, status },
        reminder.id,
      );
    } finally {
      setBusy(false);
    }
  }
  const sorted = [...reminders].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  return (
    <section className="mx-reminders" aria-label="MAX reminders">
      <div className="mx-reminders-heading">
        <h3>
          <Bell size={18} />
          Reminders
        </h3>
        <Button size="sm" variant="outline" onClick={() => edit(null)}>
          <Plus size={14} />
          New reminder
        </Button>
      </div>
      <p className="mx-footnote">
        Saved privately in Lovable Cloud. Times use your device's timezone. Due reminders appear
        here and in Feed; no email or phone push is promised.
      </p>
      {!signedIn && (
        <p className="mx-connector-notice">
          Sign in with a verified account when Cloud is active to save reminders.
        </p>
      )}
      {sorted.map((r) => (
        <article className="mx-reminder-item" key={r.id}>
          <Bell size={17} />
          <div>
            <strong>{r.title}</strong>
            <small>
              {now === null ? r.dueAt : new Date(r.dueAt).toLocaleString()} ·{" "}
              {now !== null && reminderDue(r, now) ? "Due" : r.status}
            </small>
          </div>
          <Button
            size="icon"
            variant="ghost"
            disabled={busy || !signedIn}
            aria-label={`Edit reminder ${r.title}`}
            onClick={() => edit(r)}
          >
            <PenLine size={14} />
          </Button>
          {r.status !== "done" && r.status !== "cancelled" && (
            <>
              <Button
                size="icon"
                variant="ghost"
                disabled={busy || !signedIn}
                aria-label={`Complete reminder ${r.title}`}
                onClick={() => void change(r, "done")}
              >
                <Check size={15} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={busy || !signedIn}
                aria-label={`Cancel reminder ${r.title}`}
                onClick={() => void change(r, "cancelled")}
              >
                <X size={15} />
              </Button>
            </>
          )}
          {(r.status === "done" || r.status === "cancelled") && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || !signedIn}
              onClick={() => void onDelete(r.id)}
            >
              Remove
            </Button>
          )}
        </article>
      ))}
      {!sorted.length && <p className="mx-footnote">No reminders saved yet.</p>}
      <Dialog
        open={editing !== undefined}
        onOpenChange={(value) => {
          if (!value && !busy) setEditing(undefined);
        }}
      >
        <DialogContent className="max-workspace mx-dialog">
          <DialogTitle>{editing ? "Reschedule reminder" : "New reminder"}</DialogTitle>
          <DialogDescription>
            Choose a future date and time. The reminder is only saved after Cloud confirms it.
          </DialogDescription>
          <form
            className="mx-reminder-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!signedIn || busy) return;
              const due = new Date(date);
              if (!Number.isFinite(due.getTime()) || due.getTime() <= Date.now()) {
                setError("Choose a future date and time.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                if (
                  await onSave(
                    { kind: "reminder", title, dueAt: due.toISOString(), status: "scheduled" },
                    editing?.id,
                  )
                )
                  setEditing(undefined);
                else setError("The reminder was not saved. Your existing reminders are unchanged.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="mx-field">
              Remind me to
              <input
                aria-label="Reminder title"
                value={title}
                maxLength={200}
                required
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="mx-field">
              Date and time
              <input
                type="datetime-local"
                aria-label="Reminder date and time"
                value={date}
                required
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="mx-connector-notice">
                {error}
              </p>
            )}
            <Button type="submit" disabled={!signedIn || busy || !title.trim() || !date}>
              {busy ? "Saving…" : "Save reminder"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
