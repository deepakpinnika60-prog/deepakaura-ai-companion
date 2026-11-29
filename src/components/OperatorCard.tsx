import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Check, ExternalLink, Eye, EyeOff, Globe, Hand, Loader2, Lock, Repeat, ShieldCheck, Square, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { saveRoutine, type OperatorView } from "@/lib/operatorClient";
import { describeSchedule } from "@/lib/operatorCore";
import { OperatorLiveScreen } from "@/components/OperatorLiveScreen";

const host = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };

/** Live card for one Web Operator run — AURA graphite surface, copper accents, serif title. */
export function OperatorCard({ view, onApprove, onStop, onDecline, onTakeoverDone, onGrab, onSteer }: {
  view: OperatorView;
  onApprove?: () => void;
  onStop?: () => void;
  onDecline?: () => void;
  /** User finished in the take-over view — AURA resumes the task. */
  onTakeoverDone?: () => void;
  /** Take control of the browser while AURA is still working. */
  onGrab?: () => void;
  /** Give AURA a new instruction while it works. */
  onSteer?: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [control, setControl] = useState(false);
  const live = view.handoff?.live;
  const kind = view.handoff?.kind ?? "help";
  const steps = open ? view.steps : view.steps.slice(-4);
  return (
    <section className="aura-operator-card my-3 overflow-hidden rounded-lg border border-primary/25 bg-card shadow-[0_18px_40px_-24px_color-mix(in_oklab,var(--primary)_55%,transparent)]">
      <div className="h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
      <div className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-primary">
            <Globe className="h-3.5 w-3.5" /> AURA Web Operator
            {view.mode === "read" && <span className="rounded-full border border-border px-1.5 py-0.5 text-[9px] tracking-normal text-muted-foreground normal-case">reading mode</span>}
          </div>
          {view.running && onStop && (
            <button type="button" onClick={onStop} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground">
              <Square className="h-3 w-3" /> Stop
            </button>
          )}
        </div>
        <h3 className="mt-1 font-serif text-lg leading-snug text-foreground">{view.goal}</h3>

        {view.frames?.length ? (
          <div className="mt-3"><OperatorLiveScreen view={view} onStop={onStop} onGrab={onGrab} onSteer={onSteer} /></div>
        ) : view.shot && (
          <div className="mt-3 overflow-hidden rounded-xl border border-border bg-background/60">
            <div className="flex items-center gap-1.5 border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              <span className="truncate">{host(view.url) || "cloud browser"}</span>
            </div>
            <img src={view.shot} alt="What AURA sees in the cloud browser" className="max-h-72 w-full object-cover object-top" />
          </div>
        )}

        <ol className="mt-3 space-y-1.5">
          {steps.map((s, k) => {
            const last = k === steps.length - 1;
            return (
              <li key={k} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  {last && view.running ? <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> : <Check className="h-3.5 w-3.5 text-primary" />}
                </span>
                <span className="min-w-0">
                  <span className="text-foreground">{s.status}</span>
                  {s.url && <span className="ml-1.5 text-[11px] text-muted-foreground">{host(s.url)}</span>}
                </span>
              </li>
            );
          })}
          {view.running && !view.steps.length && (
            <li className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Starting the cloud browser…</li>
          )}
        </ol>
        {view.steps.length > 4 && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 text-[11px] text-muted-foreground underline-offset-2 hover:underline">
            {open ? "Show less" : `Show all ${view.steps.length} steps`}
          </button>
        )}

        {view.handoff && (
          <div className="mt-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              {kind === "secret" ? <Lock className="h-3.5 w-3.5" /> : kind === "approve" ? <ShieldCheck className="h-3.5 w-3.5" /> : <Hand className="h-3.5 w-3.5" />}
              {kind === "secret" ? "Only you can type this" : kind === "approve" ? "Your approval" : "Your turn"}
            </div>
            <p className="mt-1 text-sm text-foreground">{view.handoff.text}</p>
            {live && kind !== "approve" && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground"><EyeOff className="h-3 w-3" /> While you're in control AURA takes no screenshots and never sees what you type.</p>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {view.handoff.resume?.pending && onApprove && (
                <button type="button" onClick={onApprove} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                  <Check className="h-3.5 w-3.5" /> Approve & continue
                </button>
              )}
              {live && onTakeoverDone && (
                <button type="button" onClick={() => setControl(true)}
                  className={kind === "approve"
                    ? "inline-flex items-center gap-1 rounded-full border border-primary/50 px-3 py-1.5 text-xs text-foreground"
                    : "inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"}>
                  <Hand className="h-3.5 w-3.5" /> {kind === "approve" ? "Do it myself" : "Take control"}
                </button>
              )}
              {!live && view.handoff.url && (
                <a href={view.handoff.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs text-foreground">
                  <ExternalLink className="h-3.5 w-3.5" /> Open page myself
                </a>
              )}
              {onDecline && (
                <button type="button" onClick={onDecline} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>
          </div>
        )}

        {view.watches?.map((w) => (
          <div key={w.id} className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
            <Eye className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate text-foreground">Watching: {w.what}</span>
            <span className="text-[11px] text-muted-foreground">hourly</span>
          </div>
        ))}

        {view.routines?.map((r) => (
          <div key={r.id} className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
            <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate text-foreground">Routine: {r.goal}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{describeSchedule(r.hour, r.days)}</span>
          </div>
        ))}

        {!view.running && !view.handoff && !view.error && !view.stopped && view.steps.length > 0 && !view.routines?.length && (
          <RepeatPicker goal={view.goal} />
        )}

        {control && live && onTakeoverDone && (
          <TakeoverView url={live.url} endpoint={view.handoff?.resume?.endpoint} expiresAt={live.expiresAt} note={view.handoff?.text ?? ""}
            onClose={() => setControl(false)}
            onDone={() => { setControl(false); onTakeoverDone(); }} />
        )}

        {view.error && <p className="mt-3 text-sm text-destructive">{view.error}</p>}
        {view.stopped && <p className="mt-3 text-sm text-muted-foreground">Stopped.</p>}
      </div>
    </section>
  );
}

const PRESETS: { label: string; hour: number; days: number[] }[] = [
  { label: "Every morning 8 AM", hour: 8, days: [] },
  { label: "Every evening 7 PM", hour: 19, days: [] },
  { label: "Weekdays 9 AM", hour: 9, days: [1, 2, 3, 4, 5] },
  { label: "Mondays 9 AM", hour: 9, days: [1] },
];

/** "Teach once, repeat forever": turns a finished task into a routine AURA runs by itself. */
function RepeatPicker({ goal }: { goal: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (saved) return (
    <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted-foreground"><CalendarClock className="h-3.5 w-3.5 text-primary" /> Routine saved · {saved}. Results show up when you open AURA.</p>
  );
  return (
    <div className="mt-3">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1.5 text-xs text-foreground hover:bg-primary/5">
          <Repeat className="h-3.5 w-3.5 text-primary" /> Repeat this automatically
        </button>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" disabled={busy}
              onClick={async () => {
                setBusy(true); setErr(null);
                try { const r = await saveRoutine(goal, p.hour, p.days); setSaved(describeSchedule(r.hour, r.days)); }
                catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save."); }
                setBusy(false);
              }}
              className="rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs text-foreground hover:border-primary/50 disabled:opacity-50">
              {p.label}
            </button>
          ))}
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="rounded-full p-1.5 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {err && <p className="mt-1.5 text-[12px] text-destructive">{err}</p>}
    </div>
  );
}

/** Full-screen take-over: the user drives AURA's cloud browser (sign-in, OTP, card/UPI), then hands it back. */
function TakeoverView({ url, endpoint, expiresAt, note, onDone, onClose }: { url: string; endpoint?: string; expiresAt: number; note: string; onDone: () => void; onClose: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round((expiresAt - now) / 1000));
  const expired = left === 0;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="Control the cloud browser">
      <div className="flex items-center gap-3 border-b border-primary/25 bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.22em] text-primary"><EyeOff className="h-3.5 w-3.5" /> You're in control · AURA can't see this</div>
          <p className="mt-0.5 truncate font-serif text-base text-foreground">{note}</p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] tabular-nums ${left < 30 ? "border-destructive/50 text-destructive" : "border-border text-muted-foreground"}`}>
          {expired ? "expired" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
        </span>
        {!expired && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/40 px-2.5 py-1 text-[11px] text-foreground">
            <ExternalLink className="h-3.5 w-3.5" /> Full screen
          </a>
        )}
        <button type="button" aria-label="Hide" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
      </div>
      {expired ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="font-serif text-lg text-foreground">This control link has expired.</p>
          <p className="max-w-sm text-sm text-muted-foreground">If you finished, tap Done. Otherwise AURA will reopen the page and ask you again.</p>
        </div>
      ) : (
        <iframe src={url} title="AURA cloud browser" className="w-full flex-1 border-0 bg-background" allow="clipboard-read; clipboard-write" referrerPolicy="no-referrer" />
      )}
      <div className="flex items-center gap-2 border-t border-border bg-card px-4 py-3">
        <p className="min-w-0 flex-1 text-[11px] text-muted-foreground">Type passwords, OTP, card or UPI details here only — never in chat.</p>
        <button type="button" onClick={onDone} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          <Check className="h-4 w-4" /> Done — continue
        </button>
      </div>
      {!expired && endpoint && <TypingBridge endpoint={endpoint} />}
    </div>,
    document.body,
  );
}

type WatchRow = { id: string; what: string; url: string; condition: string; target: number | null; last_value: string | null; last_checked: string | null; alert: string | null };

/** "My watches" list with remove buttons. */
export function OperatorWatches() {
  const [rows, setRows] = useState<WatchRow[] | null>(null);
  useEffect(() => {
    void supabase.from("operator_watches").select("id,what,url,condition,target,last_value,last_checked,alert").eq("active", true)
      .order("created_at", { ascending: false }).then(({ data }) => setRows((data as WatchRow[]) ?? []));
  }, []);
  const remove = async (id: string) => {
    setRows((r) => (r ?? []).filter((x) => x.id !== id));
    await supabase.from("operator_watches").delete().eq("id", id);
  };
  return (
    <section className="my-3 overflow-hidden rounded-2xl border border-primary/25 bg-card">
      <div className="h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
      <div className="p-4">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-primary">Web Operator</div>
        <h3 className="mt-1 font-serif text-lg text-foreground">My watches</h3>
        {rows === null ? <Loader2 className="mt-3 h-4 w-4 animate-spin text-primary" />
          : !rows.length ? <p className="mt-2 text-sm text-muted-foreground">No watches yet. Try: "Track the price of iPhone 16 on Amazon and tell me when it drops below ₹60,000".</p>
          : (
            <ul className="mt-3 space-y-2">
              {rows.map((w) => (
                <li key={w.id} className="flex items-start gap-2 rounded-xl border border-border bg-background/60 px-3 py-2">
                  <Eye className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-foreground">{w.what}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {host(w.url)} · {w.condition}{w.target !== null ? ` ${w.target}` : ""}{w.last_value ? ` · now ${w.last_value}` : ""}{w.last_checked ? "" : " · first check within an hour"}
                    </div>
                  </div>
                  <button type="button" aria-label="Remove watch" onClick={() => void remove(w.id)} className="rounded-full p-1 text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </section>
  );
}

/** Phone-keyboard typing bar: tap a box on the page, type here, AURA puts it in that box. */
function TypingBridge({ endpoint }: { endpoint: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const send = async (key?: string) => {
    if (busy || (!text && !key)) return;
    setBusy(true); setMsg(null);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/operator", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ bridge: { text, key }, resume: { endpoint } }),
      });
      if (!res.ok) setMsg(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't type.");
      else { setText(""); setMsg("Typed ✓"); }
    } catch { setMsg("Couldn't type."); }
    setBusy(false);
  };
  return (
    <form className="flex items-center gap-2 border-t border-border bg-card px-3 py-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="send"
        placeholder="Tap a box on the page, type here" aria-label="Type into the page"
        className="min-w-0 flex-1 rounded-full border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60" />
      <button type="button" aria-label="Delete" disabled={busy} onClick={() => void send("Backspace")} className="rounded-full border border-border px-2.5 py-2 text-xs text-muted-foreground">⌫</button>
      <button type="button" disabled={busy} onClick={() => void send("Enter")} className="rounded-full border border-border px-2.5 py-2 text-xs text-foreground">Enter</button>
      <button type="submit" disabled={busy || !text} className="rounded-full bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Type"}
      </button>
      {msg && <span className="sr-only" role="status">{msg}</span>}
    </form>
  );
}
