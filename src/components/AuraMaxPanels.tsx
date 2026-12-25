import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Brain,
  CalendarDays,
  Check,
  Circle,
  FileText,
  FolderOpen,
  Heart,
  Users,
  Wallet,
  Briefcase,
  Lightbulb,
  ListChecks,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { AuraMaxConnectors } from "./AuraMaxConnectors";
import { MaxSelfPanel } from "./MaxSelfPanel";
import { ApprovalQueue } from "./MaxEmployees";
import { splitHandoffs, employeeLabel } from "@/lib/maxEmployees";
import { isActive } from "@/lib/maxCore";
import {
  goalTasks,
  libraryFiles,
  type AuraMaxTask,
  type MaxObjective,
  type MaxRule,
  type MaxTaskLink,
  type WorkspaceRecord,
} from "@/lib/auraMaxWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { maxFeedPulse } from "@/lib/auraMaxFeed";

export function MaxSectionTitle({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-section-heading">
      <div>
        <span className="mx-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
export function MaxEmpty({
  Icon = FolderOpen,
  title,
  text,
  children,
}: {
  Icon?: typeof FolderOpen;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-empty">
      <Icon size={26} />
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function MaxTaskCard({ task, onOpen }: { task: AuraMaxTask; onOpen: (id: string) => void }) {
  const live = isActive(task.status);
  const completed = task.plan.filter((s) => s.status === "done").length;
  return (
    <button type="button" className="mx-task-card" onClick={() => onOpen(task.id)}>
      <span className={`mx-task-icon ${live ? "mx-live" : ""}`}>
        {live ? (
          <Loader2 size={18} />
        ) : task.status === "done" ? (
          <Check size={18} />
        ) : (
          <Circle size={18} />
        )}
      </span>
      <span className="mx-task-copy">
        <strong>{employeeLabel(task.goal)}</strong>
        <small>
          {task.status === "done"
            ? "Completed"
            : task.status === "cancelled"
              ? "Stopped"
              : task.status === "failed"
                ? "Needs attention"
                : "In progress"}{" "}
          ·{" "}
          {new Date(task.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })}
          {task.artifacts.length ? ` · ${task.artifacts.length} files` : ""}
        </small>
        {live && task.plan.length > 0 && (
          <span className="mx-track">
            <span style={{ width: `${(completed / task.plan.length) * 100}%` }} />
          </span>
        )}
      </span>
      <ArrowRight size={16} />
    </button>
  );
}
export function MaxFeed({
  tasks,
  onOpen,
  onBrief,
  goals,
  links,
  onGoals,
  loaded,
}: {
  tasks: AuraMaxTask[];
  onOpen: (id: string) => void;
  onBrief: () => void;
  goals: MaxObjective[];
  links: MaxTaskLink[];
  onGoals: () => void;
  loaded: boolean;
}) {
  const { live, done, attention, upcoming, objectives } = maxFeedPulse(tasks, goals, links, new Date());
  return (
    <>
      <MaxSectionTitle
        eyebrow="YOUR DAILY PULSE"
        title="Stay one step ahead."
        description="Your work, results and next decisions. Nothing made up, nothing missed in the loaded history."
      />
      <div className="mx-feed-stats">
        {[
          [Activity, "In progress", live.length],
          [Check, "Completed", done.length],
          [ShieldCheck, "To review", attention.length],
        ].map(([I, label, value]) => {
          const Icon = I as typeof Activity;
          return (
            <div key={String(label)}>
              <Icon size={18} />
              <span>{String(label)}</span>
              <strong>{loaded ? String(value) : "—"}</strong>
            </div>
          );
        })}
      </div>
      {!loaded && <p className="mx-footnote" role="status">Saved activity isn't available yet. Counts are not a claim that your workspace is empty.</p>}
      {objectives.length > 0 && <section className="mx-panel-section" aria-label="Goals needing attention">
        <h2>Keep your goals moving</h2>
        {objectives.map(({ goal, overdue, tasks: linked }) => <div className="mx-upcoming" key={goal.id}>
          <Target size={20} /><div><strong>{goal.title}</strong><small>{overdue ? "Past target date" : "Target today"} · {goal.target} · {linked.filter((t) => t.status === "done").length} completed linked tasks · goal completion is your decision</small></div>
          <Button variant="ghost" onClick={onGoals}>Review goal<ArrowRight size={15} /></Button>
        </div>)}
      </section>}
      {upcoming.length > 0 && <section className="mx-panel-section" aria-label="Scheduled work">
        <h2>Coming back for you</h2>
        {upcoming.map((t) => <div className="mx-upcoming" key={t.id}><CalendarDays size={20} /><div><strong>{employeeLabel(t.goal)}</strong><small>{t.repeat} · {new Date(t.next_run_at ?? "").toLocaleString()} · requires active Cloud</small></div><Button variant="ghost" aria-label={`Review scheduled task ${employeeLabel(t.goal)}`} onClick={() => onOpen(t.id)}>Review<ArrowRight size={15} /></Button></div>)}
      </section>}
      <div className="mx-brief-card">
        <div className="mx-icon-box">
          <CalendarDays size={24} />
        </div>
        <div>
          <span className="mx-eyebrow">A LITTLE CLARITY FOR YOUR DAY</span>
          <h2>Your morning, sorted.</h2>
          <p>Ask MAX to bring together your calendar, important email and next steps.</p>
        </div>
        <Button onClick={onBrief}>
          Create my brief
          <ArrowRight size={16} />
        </Button>
      </div>
      {live.length > 0 && (
        <section className="mx-panel-section">
          <h2>
            Working for you <span>{live.length}</span>
          </h2>
          {live.map((t) => (
            <MaxTaskCard key={t.id} task={t} onOpen={onOpen} />
          ))}
        </section>
      )}
      {attention.length > 0 && (
        <section className="mx-panel-section">
          <h2>Needs your attention</h2>
          {attention.map((t) => (
            <MaxTaskCard key={t.id} task={t} onOpen={onOpen} />
          ))}
        </section>
      )}
      <section className="mx-panel-section">
        <h2>Fresh from MAX</h2>
        {done.length ? (
          done.map((t) => <MaxTaskCard key={t.id} task={t} onOpen={onOpen} />)
        ) : (
          <MaxEmpty
            title={loaded ? "Your feed starts with your first task" : "Your saved feed needs an account"}
            text={loaded ? "Finished work appears here. A morning brief runs only when you ask or schedule it." : "Sign in with a verified account when Cloud is active to load your saved work. Nothing has been removed."}
          />
        )}
      </section>
    </>
  );
}
export function MaxGoals({
  goals,
  tasks,
  links,
  onSave,
  onDelete,
  onStart,
  onOpen,
}: {
  goals: MaxObjective[];
  tasks: AuraMaxTask[];
  links: MaxTaskLink[];
  onSave: (record: WorkspaceRecord, id?: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onStart: (goal: MaxObjective) => void;
  onOpen: (id: string) => void;
}) {
  const [editing, setEditing] = useState<MaxObjective | null | undefined>();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  function edit(g: MaxObjective | null) {
    setEditing(g);
    setTitle(g?.title ?? "");
    setNotes(g?.notes ?? "");
    setTarget(g?.target ?? "");
  }
  async function save() {
    setBusy(true);
    try {
      if (
        await onSave(
          { kind: "goal", title, notes, target, status: editing?.status ?? "active" },
          editing?.id,
        )
      )
        setEditing(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <MaxSectionTitle
        eyebrow="THE BIGGER PICTURE"
        title="Goals"
        description="Give your long-term objectives a home. Link work to a goal and decide when it's truly complete."
      >
        <Button onClick={() => edit(null)}>
          <Plus size={16} />
          New goal
        </Button>
      </MaxSectionTitle>
      {!goals.length ? (
        <MaxEmpty
          Icon={Target}
          title="Make room for what matters"
          text="Save an objective, add context and let MAX take on the next concrete task."
        >
          <Button variant="outline" onClick={() => edit(null)}>
            Create your first goal
          </Button>
        </MaxEmpty>
      ) : (
        <div className="mx-goal-grid">
          {goals.map((g) => {
            const work = goalTasks(tasks, links, g.id);
            const done = work.filter((t) => t.status === "done").length;
            return (
              <article key={g.id} className="mx-goal-card">
                <div className="mx-goal-top">
                  <span className={`mx-badge ${g.status === "done" ? "mx-success" : ""}`}>
                    {g.status}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete goal ${g.title}`}
                    onClick={async () => {
                      if (window.confirm("Delete this goal? Its tasks and files will be kept."))
                        await onDelete(g.id);
                    }}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
                <Target size={23} />
                <h2>{g.title}</h2>
                <p>{g.notes || "Add context to guide the next task."}</p>
                <small>
                  {g.target
                    ? `Target · ${new Date(g.target + "T12:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" })}`
                    : "No target date"}
                </small>
                <div className="mx-track">
                  <span style={{ width: work.length ? `${(done / work.length) * 100}%` : "0%" }} />
                </div>
                <small>
                  {done} of {work.length} linked tasks complete · goal completion is your decision
                </small>
                {work.slice(0, 2).map((t) => (
                  <button
                    type="button"
                    className="mx-goal-task"
                    key={t.id}
                    onClick={() => onOpen(t.id)}
                  >
                    <FileText size={13} />
                    <span>{employeeLabel(t.goal)}</span>
                    <ArrowRight size={13} />
                  </button>
                ))}
                <div className="mx-goal-actions">
                  <Button size="sm" disabled={g.status !== "active"} onClick={() => onStart(g)}>
                    Work on this
                    <ArrowRight size={14} />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => edit(g)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void onSave(
                        {
                          kind: "goal",
                          title: g.title,
                          notes: g.notes,
                          target: g.target,
                          status: g.status === "done" ? "active" : "done",
                        },
                        g.id,
                      )
                    }
                  >
                    {g.status === "done" ? "Reopen" : "Complete"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <section className="mx-goal-categories" aria-label="Goal categories">
        <h2>Create a goal</h2>
        <p>Pick a part of your life. Give your goal a name, then refine it with MAX.</p>
        {[
          { name: "Health", Icon: Heart },
          { name: "Relationships", Icon: Users },
          { name: "Finance", Icon: Wallet },
          { name: "Career", Icon: Briefcase },
          { name: "Interests", Icon: Lightbulb },
          { name: "Productivity", Icon: ListChecks },
        ].map(({ name, Icon }) => (
          <button type="button" key={name} onClick={() => { edit(null); setTitle(`${name} goal`); }}>
            <Icon size={18} />
            <span>{name}</span>
            <Plus size={16} />
          </button>
        ))}
      </section>
      <Dialog
        open={editing !== undefined}
        onOpenChange={(v) => {
          if (!v) setEditing(undefined);
        }}
      >
        <DialogContent className="max-workspace mx-dialog">
          <DialogTitle>{editing ? "Edit goal" : "A goal worth working on"}</DialogTitle>
          <DialogDescription>
            Saved privately in your MAX workspace. A date is a target, not a guaranteed
            notification.
          </DialogDescription>
          <label className="mx-field">
            Goal title
            <input
              aria-label="Goal title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What would you like to achieve?"
            />
          </label>
          <label className="mx-field">
            Context & success criteria
            <textarea
              aria-label="Goal context"
              rows={4}
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What matters? What would a good outcome look like?"
            />
          </label>
          <label className="mx-field">
            Target date (optional)
            <input
              aria-label="Goal target date"
              type="date"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          {editing && (
            <label className="mx-field">
              Status
              <div className="mx-segment">
                {(["active", "paused", "done"] as const).map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant="ghost"
                    aria-pressed={editing.status === status}
                    onClick={() => setEditing({ ...editing, status })}
                  >
                    {status}
                  </Button>
                ))}
              </div>
            </label>
          )}
          <Button disabled={!title.trim() || busy} onClick={() => void save()}>
            {busy ? <Loader2 size={16} /> : <Check size={16} />}Save goal
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function MaxLibrary({
  tasks,
  query,
  type,
  onQuery,
  onType,
  onOpen,
}: {
  tasks: AuraMaxTask[];
  query: string;
  type: string;
  onQuery: (v: string) => void;
  onType: (v: string) => void;
  onOpen: (id: string) => void;
}) {
  const entries = libraryFiles(tasks, query, type);
  const [busy, setBusy] = useState<string | null>(null);
  async function download(path: string, name: string) {
    setBusy(path);
    try {
      const { data, error } = await supabase.storage.from("max-artifacts").download(path);
      if (error || !data) throw new Error();
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Couldn't download that file. Try again.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <MaxSectionTitle
        eyebrow="EVERYTHING YOU'VE MADE"
        title="Work worth keeping."
        description="Reports, spreadsheets, charts and code. Your real deliverables, privately stored."
      />
      <div className="mx-library-toolbar">
        <label className="mx-search">
          <Search size={17} />
          <input
            aria-label="Search library"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Find a file or task…"
          />
        </label>
        <div className="mx-segment">
          {["all", "documents", "data", "images"].map((t) => (
            <button type="button" key={t} aria-pressed={type === t} onClick={() => onType(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {entries.length ? (
        <div className="mx-file-grid">
          {entries.map(({ file, task }) => (
            <article key={file.path} className="mx-file-card">
              <div className="mx-file-art">
                <FileText size={36} />
                <span>{file.name.split(".").pop()?.toUpperCase()}</span>
              </div>
              <h3>{file.name}</h3>
              <p>{employeeLabel(task.goal)}</p>
              <small>
                {Math.max(1, Math.round(file.size / 1024))} KB ·{" "}
                {new Date(task.created_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </small>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy === file.path}
                  onClick={() => void download(file.path, file.name)}
                >
                  {busy === file.path ? <Loader2 size={14} /> : <FolderOpen size={14} />}Download
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onOpen(task.id)}>
                  View task
                  <ArrowRight size={14} />
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <MaxEmpty
          title={query ? "No matching files" : "Your next idea could live here"}
          text={
            query
              ? "Try another search or file type."
              : "Ask MAX to produce a report, chart, spreadsheet or code. Completed files appear here."
          }
        />
      )}
      <section className="mx-panel-section">
        <h2>Written results</h2>
        {tasks
          .filter(
            (t) =>
              t.status === "done" && t.result && t.goal.toLowerCase().includes(query.toLowerCase()),
          )
          .map((t) => (
            <MaxTaskCard key={t.id} task={t} onOpen={onOpen} />
          ))}
      </section>
    </>
  );
}
export function MaxStatusHub({
  open,
  onClose,
  tab,
  onTab,
  tasks,
  goals,
  rules,
  onSaveRule,
  onDelete,
  onOpen,
  onStart,
  activity,
  reminderPanel,
}: {
  open: boolean;
  onClose: () => void;
  tab: string;
  onTab: (v: string) => void;
  tasks: AuraMaxTask[];
  goals: MaxObjective[];
  rules: MaxRule[];
  onSaveRule: (text: string, id?: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onOpen: (id: string) => void;
  onStart: (g: string) => void;
  activity: ReactNode;
  reminderPanel?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [id, setId] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) {
      setText("");
      setId(undefined);
    }
  }, [open]);
  const queued = tasks.filter(
    (t) => t.status === "done" && splitHandoffs(t.result ?? "").actions.length > 0,
  );
  const repeats = tasks
    .filter((t) => t.repeat && t.next_run_at)
    .sort((a, b) => (a.next_run_at ?? "").localeCompare(b.next_run_at ?? ""));
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="max-workspace mx-dialog mx-hub">
        <DialogTitle>Behind the work</DialogTitle>
        <DialogDescription>
          Your activity, decisions and what MAX remembers. Always in your control.
        </DialogDescription>
        <div className="mx-hub-tabs">
          {[
            ["activity", "Activity"],
            ["approvals", "Approvals"],
            ["upcoming", "Upcoming"],
            ["memory", "Memory"],
            ["apps", "Connectors"],
          ].map(([k, label]) => (
            <button
              type="button"
              key={k}
              aria-pressed={tab === k}
              onClick={() => onTab(k ?? "activity")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mx-hub-scroll">
          {tab === "activity" && activity}
          {tab === "approvals" && (
            <>
              {queued.length ? (
                queued.map((t) => (
                  <div className="mx-hub-item" key={t.id}>
                    <Button variant="ghost" onClick={() => onOpen(t.id)}>
                      {employeeLabel(t.goal)}
                      <ArrowRight size={15} />
                    </Button>
                    <ApprovalQueue taskId={t.id} actions={splitHandoffs(t.result ?? "").actions} />
                  </div>
                ))
              ) : (
                <MaxEmpty
                  Icon={ShieldCheck}
                  title="Nothing waiting on you"
                  text="When MAX proposes an action, you'll review its details here before approving it."
                />
              )}
              <p className="mx-footnote">
                Approvals apply to the displayed action only. Payment, final submission and
                sensitive sign-in remain under your control.
              </p>
            </>
          )}
          {tab === "upcoming" && (
            <>
              {reminderPanel}
              {repeats.length ? (
                repeats.map((t) => (
                  <div key={t.id} className="mx-upcoming">
                    <CalendarDays size={20} />
                    <div>
                      <strong>{employeeLabel(t.goal)}</strong>
                      <small>
                        {t.repeat} ·{" "}
                        {new Date(t.next_run_at ?? "").toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </small>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Open repeat ${employeeLabel(t.goal)}`}
                      onClick={() => onOpen(t.id)}
                    >
                      <ArrowRight size={16} />
                    </Button>
                  </div>
                ))
              ) : (
                <MaxEmpty
                  Icon={CalendarDays}
                  title="A little breathing room"
                  text="Schedule daily or weekly reruns from a completed task. They'll appear here."
                />
              )}
              {goals
                .filter((g) => g.target && g.status !== "done")
                .map((g) => (
                  <div className="mx-upcoming" key={g.id}>
                    <Target size={19} />
                    <div>
                      <strong>{g.title}</strong>
                      <small>Goal target · {g.target} · not a timed reminder</small>
                    </div>
                  </div>
                ))}
            </>
          )}
          {tab === "memory" && (
            <>
              <h3>Your working preferences</h3>
              <p className="mx-footnote">
                Add useful context, preferred language or output formats. MAX uses relevant rules
                for future tasks; rules cannot override safety.
              </p>
              <label className="mx-field">
                <textarea
                  aria-label="MAX working rule"
                  value={text}
                  maxLength={1000}
                  onChange={(e) => setText(e.target.value)}
                  rows={3}
                  placeholder="e.g. Use Telugu for summaries and include source links."
                />
              </label>
              <div className="mx-rule-actions">
                <Button
                  size="sm"
                  disabled={!text.trim() || busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (await onSaveRule(text, id)) {
                        setText("");
                        setId(undefined);
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? <Loader2 size={14} /> : <Plus size={14} />}Save preference
                </Button>
                {id && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setId(undefined);
                      setText("");
                    }}
                  >
                    Cancel edit
                  </Button>
                )}
              </div>
              {rules.map((r) => (
                <div className="mx-rule" key={r.id}>
                  <Brain size={16} />
                  <span>{r.text}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setId(r.id);
                      setText(r.text);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Forget preference ${r.text}`}
                    onClick={() => void onDelete(r.id)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              ))}
              <MaxSelfPanel onStart={onStart} />
            </>
          )}
          {tab === "apps" && <AuraMaxConnectors />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
