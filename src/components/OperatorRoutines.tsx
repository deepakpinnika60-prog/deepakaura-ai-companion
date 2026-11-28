import { useEffect, useState } from "react";
import { CalendarClock, FileText, Loader2, Pause, Play, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { describeSchedule, nextRunAt } from "@/lib/operatorCore";

type RoutineRow = { id: string; goal: string; hour: number; days: number[]; active: boolean; next_run: string; last_run: string | null; last_result: string | null; last_error: string | null };

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });

/** "My routines": tasks AURA repeats by itself — run now, pause, read the last result, remove. */
export function OperatorRoutines({ onRun, onOpen }: { onRun?: (goal: string) => void; onOpen?: (goal: string, text: string) => void }) {
  const [rows, setRows] = useState<RoutineRow[] | null>(null);
  useEffect(() => {
    void supabase.from("operator_routines").select("id,goal,hour,days,active,next_run,last_run,last_result,last_error")
      .order("created_at", { ascending: false }).then(({ data }) => setRows((data as RoutineRow[]) ?? []));
  }, []);
  const toggle = async (r: RoutineRow) => {
    setRows((x) => (x ?? []).map((y) => (y.id === r.id ? { ...y, active: !r.active } : y)));
    // Resuming starts from the next scheduled slot, never a missed one.
    const patch = r.active ? { active: false } : { active: true, next_run: nextRunAt(r.hour, r.days ?? []).toISOString() };
    const { error } = await supabase.from("operator_routines").update(patch).eq("id", r.id);
    if (error) setRows((x) => (x ?? []).map((y) => (y.id === r.id ? { ...y, active: r.active } : y)));
  };
  const remove = async (id: string) => {
    setRows((r) => (r ?? []).filter((x) => x.id !== id));
    await supabase.from("operator_routines").delete().eq("id", id);
  };
  return (
    <section className="my-3 overflow-hidden rounded-2xl border border-primary/25 bg-card">
      <div className="h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
      <div className="p-4">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-primary">Web Operator</div>
        <h3 className="mt-1 font-serif text-lg text-foreground">My routines</h3>
        {rows === null ? <Loader2 className="mt-3 h-4 w-4 animate-spin text-primary" />
          : !rows.length ? (
            <p className="mt-2 text-sm text-muted-foreground">No routines yet. Try: "Every morning at 8, tell me the gold rate in Hyderabad and top 3 tech news" — or tap "Repeat this automatically" after any web task.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {rows.map((r) => (
                <li key={r.id} className={`rounded-xl border border-border bg-background/60 px-3 py-2.5 ${r.active ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-2">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm leading-snug text-foreground">{r.goal}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {describeSchedule(r.hour, r.days)}
                        {r.active ? ` · next ${when(r.next_run)}` : " · paused"}
                        {r.last_run ? ` · last ${when(r.last_run)}` : ""}
                      </div>
                      {r.last_error && <div className="mt-0.5 text-[11px] text-destructive">{r.last_error}</div>}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
                    {onRun && (
                      <button type="button" onClick={() => onRun(r.goal)} className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                        <Play className="h-3 w-3" /> Run now
                      </button>
                    )}
                    {r.last_result && onOpen && (
                      <button type="button" onClick={() => onOpen(r.goal, r.last_result!)} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-foreground">
                        <FileText className="h-3 w-3" /> Last result
                      </button>
                    )}
                    <button type="button" onClick={() => void toggle(r)} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground">
                      {r.active ? <><Pause className="h-3 w-3" /> Pause</> : <><Play className="h-3 w-3" /> Resume</>}
                    </button>
                    <button type="button" aria-label="Remove routine" onClick={() => void remove(r.id)} className="ml-auto rounded-full p-1 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </div>
    </section>
  );
}
