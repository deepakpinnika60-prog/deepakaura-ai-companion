import { useEffect, useMemo, useState } from "react";
import { Brain, CalendarClock, Gauge, Image as ImageIcon, FileText, Loader2, Mail, Plus, Search, Trash2, Infinity as InfinityIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addMemory, deleteMemory, listMemories, type Memory } from "@/lib/auraCloud";
import { MEMORY_CATEGORIES, parseMemory, type MemoryCategory } from "@/lib/memoryEngine";
import { istDay } from "@/lib/usageLimits";
import { usePublicConfig } from "@/hooks/usePublicConfig";

const CAT_LABEL: Record<MemoryCategory | "fact", string> = {
  identity: "About you",
  preference: "Preferences",
  project: "Projects",
  decision: "Decisions",
  goal: "Goals",
  episode: "Moments",
  fact: "Other",
};

const accent = "text-[color:var(--aura-lav)]";
const card = "overflow-hidden rounded-2xl bg-muted/30";

function Empty({ Icon, title, text }: { Icon: typeof Brain; title: string; text: string }) {
  return (
    <div className={`${card} flex flex-col items-center px-6 py-8 text-center`}>
      <Icon className={`h-7 w-7 ${accent}`} />
      <div className="mt-3 text-sm font-medium text-foreground">{title}</div>
      <p className="mt-1 text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

/* ── Saved memories (ChatGPT "Manage memories" / Gemini "Saved info") ── */
export function MemoryPanel() {
  const [items, setItems] = useState<Memory[] | null>(null);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState("");
  const [cat, setCat] = useState<MemoryCategory>("preference");
  const [busy, setBusy] = useState(false);

  const load = () => listMemories().then(setItems).catch(() => setItems([]));
  useEffect(() => { void load(); }, []);

  const groups = useMemo(() => {
    const out = new Map<string, { m: Memory; text: string; date?: string }[]>();
    for (const m of items ?? []) {
      const p = parseMemory(m.content);
      if (q && !p.text.toLowerCase().includes(q.toLowerCase())) continue;
      const key = CAT_LABEL[p.category];
      out.set(key, [...(out.get(key) ?? []), { m, text: p.text, date: p.date }]);
    }
    return [...out.entries()];
  }, [items, q]);

  const add = async () => {
    const t = draft.trim();
    if (!t) return;
    setBusy(true);
    await addMemory(`[${cat}] ${t} (${istDay()})`).catch(() => toast.error("Couldn't save"));
    setDraft("");
    setBusy(false);
    toast.success("AURA will remember this");
    void load();
  };
  const remove = async (id: string) => {
    setItems((s) => s?.filter((x) => x.id !== id) ?? null);
    await deleteMemory(id).catch(() => toast.error("Couldn't delete"));
  };

  return (
    <div className="space-y-3 pt-1">
      <div className={`${card} p-3`}>
        <div className="mb-2 text-xs text-muted-foreground">Teach AURA something</div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 300))}
          rows={2}
          placeholder="e.g. I prefer short answers with code examples"
          className="w-full resize-none rounded-xl bg-background/60 px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus:ring-1 focus:ring-[color:var(--aura-lav)]/50"
        />
        <div className="mt-2 flex items-center gap-2">
          <select
            value={cat}
            onChange={(e) => setCat(e.target.value as MemoryCategory)}
            className="min-w-0 flex-1 rounded-xl bg-background/60 px-3 py-2 text-xs text-foreground outline-none"
          >
            {MEMORY_CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
          </select>
          <button
            type="button"
            onClick={add}
            disabled={busy || !draft.trim()}
            className="flex items-center gap-1.5 rounded-xl bg-[color:var(--aura-lav)] px-4 py-2 text-xs font-medium text-background transition disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Remember
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-muted/30 px-3">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search memories"
          className="w-full bg-transparent py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
        />
        {items && <span className="shrink-0 text-[10px] text-muted-foreground">{items.length}</span>}
      </div>

      {items === null ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : groups.length === 0 ? (
        <Empty Icon={Brain} title={q ? "No matches" : "Nothing saved yet"} text="AURA learns from your chats automatically. You can also add things above." />
      ) : (
        groups.map(([label, rows]) => (
          <div key={label}>
            <div className="mb-1.5 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
            <div className={`${card} divide-y divide-border/30`}>
              {rows.map(({ m, text, date }) => (
                <div key={m.id} className="group flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{text}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{date ?? new Date(m.created_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    aria-label="Forget this"
                    className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted/60 hover:text-[color:var(--jarvis-red)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

/* ── Scheduled tasks (ChatGPT Tasks / Gemini Scheduled actions) ── */
type Task = { id: string; subject: string; to_email: string; run_at: string; status: string };

export function TasksPanel() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  useEffect(() => {
    void supabase
      .from("aura_scheduled_tasks")
      .select("id, subject, to_email, run_at, status")
      .order("run_at", { ascending: false })
      .limit(40)
      .then(({ data }) => setTasks((data as Task[]) ?? []));
  }, []);

  const cancel = async (id: string) => {
    const { error } = await supabase.from("aura_scheduled_tasks").delete().eq("id", id);
    if (error) return toast.error("Couldn't cancel");
    setTasks((s) => s?.filter((t) => t.id !== id) ?? null);
    toast.success("Task cancelled");
  };

  if (tasks === null) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  const upcoming = tasks.filter((t) => t.status === "pending").reverse();
  const done = tasks.filter((t) => t.status !== "pending");
  const fmt = (d: string) => new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-3 pt-1">
      <div className={`${card} px-4 py-3 text-xs text-muted-foreground`}>
        Ask AURA in chat, e.g. <span className="text-foreground">“Email my team the report tomorrow at 9am”</span>. It runs even when your phone is off.
      </div>
      {tasks.length === 0 ? (
        <Empty Icon={CalendarClock} title="No scheduled tasks" text="Tasks you schedule from chat will appear here." />
      ) : (
        [["Upcoming", upcoming], ["Completed", done]].map(([label, rows]) =>
          (rows as Task[]).length ? (
            <div key={label as string}>
              <div className="mb-1.5 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label as string}</div>
              <div className={`${card} divide-y divide-border/30`}>
                {(rows as Task[]).map((t) => (
                  <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <Mail className={`h-[18px] w-[18px] shrink-0 ${t.status === "pending" ? accent : "text-muted-foreground"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground">{t.subject || "(no subject)"}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{t.to_email} · {fmt(t.run_at)}</p>
                    </div>
                    {t.status === "pending" ? (
                      <button type="button" onClick={() => cancel(t.id)} className="rounded-lg px-2.5 py-1 text-[11px] text-muted-foreground transition hover:bg-muted/60 hover:text-[color:var(--jarvis-red)]">
                        Cancel
                      </button>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{t.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : null,
        )
      )}
    </div>
  );
}

/* ── Usage & limits (Claude "Usage") ── */
export function UsagePanel({ paid, onUpgrade }: { paid: boolean; onUpgrade?: () => void }) {
  const limits = usePublicConfig();
  const [used, setUsed] = useState<{ image: number; file: number } | null>(null);
  const [stats, setStats] = useState<{ chats: number; memories: number; files: number } | null>(null);

  useEffect(() => {
    void supabase
      .from("usage_daily")
      .select("kind, count")
      .eq("day", istDay())
      .then(({ data }) => {
        const r = { image: 0, file: 0 };
        for (const row of (data as { kind: "image" | "file"; count: number }[]) ?? []) r[row.kind] = row.count;
        setUsed(r);
      });
    const count = (t: "conversations" | "memories" | "user_files") =>
      supabase.from(t).select("id", { count: "exact", head: true }).then(({ count: c }) => c ?? 0);
    void Promise.all([count("conversations"), count("memories"), count("user_files")]).then(([chats, memories, files]) =>
      setStats({ chats, memories, files }),
    );
  }, []);

  const meters = [
    { key: "image" as const, label: "Image generations", Icon: ImageIcon },
    { key: "file" as const, label: "File analyses", Icon: FileText },
  ];

  return (
    <div className="space-y-3 pt-1">
      <div className={`${card} divide-y divide-border/30`}>
        {meters.map(({ key, label, Icon }) => {
          const n = used?.[key] ?? 0;
          const limit = Math.max(1, limits[`limit_${key}`]);
          const pct = paid ? 100 : Math.min(100, (n / limit) * 100);
          return (
            <div key={key} className="px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Icon className={`h-[18px] w-[18px] ${accent}`} />
                <span className="flex-1 text-sm text-foreground">{label}</span>
                {used === null ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                ) : paid ? (
                  <span className={`flex items-center gap-1 text-xs ${accent}`}><InfinityIcon className="h-3.5 w-3.5" /> Unlimited</span>
                ) : (
                  <span className="text-xs text-muted-foreground"><span className="text-foreground">{n}</span> / {limit} today</span>
                )}
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-background/70">
                <div
                  className={`h-full rounded-full transition-all ${!paid && n >= limit ? "bg-[color:var(--jarvis-red)]" : "bg-gradient-to-r from-[color:var(--aura-lav)] to-[color:var(--jarvis-gold)]"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      {!paid && <p className="px-1 text-[11px] text-muted-foreground">Free limits reset every day at midnight (India time).</p>}

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Chats", v: stats?.chats },
          { label: "Memories", v: stats?.memories },
          { label: "Files", v: stats?.files },
        ].map(({ label, v }) => (
          <div key={label} className={`${card} px-3 py-3 text-center`}>
            <div className="text-lg font-semibold text-foreground">{v ?? "–"}</div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      {!paid && onUpgrade && (
        <button
          type="button"
          onClick={onUpgrade}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--aura-lav)] py-3 text-sm font-medium text-background transition active:scale-[0.99]"
        >
          <Gauge className="h-4 w-4" /> Get unlimited with Pro
        </button>
      )}
    </div>
  );
}

/* ── Memory summary (ChatGPT "Memory summary"): a read-only overview ── */
export function MemorySummary({ onManage }: { onManage?: () => void }) {
  const [items, setItems] = useState<Memory[] | null>(null);
  useEffect(() => { void listMemories().then(setItems).catch(() => setItems([])); }, []);

  const groups = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const m of items ?? []) {
      const p = parseMemory(m.content);
      const key = CAT_LABEL[p.category];
      out.set(key, [...(out.get(key) ?? []), p.text]);
    }
    return [...out.entries()];
  }, [items]);

  if (items === null) return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (!items.length)
    return (
      <div className="rounded-[20px] border border-settings-line bg-settings-card px-6 py-8 text-center">
        <Brain className={`mx-auto h-7 w-7 ${accent}`} />
        <div className="mt-3 text-[17px] text-foreground">Nothing learned yet</div>
        <p className="mt-1 text-[15px] text-muted-foreground">As you chat, AURA builds an overview of what matters to you.</p>
      </div>
    );
  return (
    <div className="space-y-6">
      {groups.map(([label, texts]) => (
        <section key={label}>
          <div className="mb-2 px-5 text-[15px] font-medium text-muted-foreground">{label}</div>
          <div className="rounded-[20px] border border-settings-line bg-settings-card px-5 py-4">
            <ul className="list-disc space-y-1.5 pl-4 text-[16px] leading-snug text-foreground marker:text-muted-foreground">
              {texts.slice(0, 12).map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        </section>
      ))}
      {onManage && (
        <button type="button" onClick={onManage} className="w-full px-5 text-left text-[15px] text-[color:var(--aura-lav)]">
          Manage saved memories
        </button>
      )}
    </div>
  );
}
