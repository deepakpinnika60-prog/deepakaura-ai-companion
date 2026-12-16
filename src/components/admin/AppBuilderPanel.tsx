import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getAdminAppBuilder } from "@/lib/admin.functions";

type Data = Awaited<ReturnType<typeof getAdminAppBuilder>>;
const RANGES = [1, 7, 30] as const;
const OUTCOME: Record<string, { label: string; tone: string }> = {
  ok: { label: "Built", tone: "text-primary" },
  issues: { label: "Built, checks missed", tone: "text-foreground" },
  failed: { label: "Failed", tone: "text-destructive" },
  stopped: { label: "Stopped by user", tone: "text-muted-foreground" },
};

function useBuilderData() {
  const get = useServerFn(getAdminAppBuilder);
  const [days, setDays] = useState<number>(7);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = (n = days) => { setErr(""); get({ data: { days: n } }).then(setD).catch((e) => setErr(e instanceof Error ? e.message : "Could not load")); };
  useEffect(() => { load(days); }, [days]);
  return { d, err, days, setDays, load };
}

function Range({ days, setDays, load }: { days: number; setDays: (n: number) => void; load: () => void }) {
  return (
    <div className="flex items-center gap-1">
      {RANGES.map((n) => (
        <button key={n} onClick={() => setDays(n)} className={`rounded-full px-2.5 py-1 text-xs ${days === n ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground"}`}>
          {n === 1 ? "24 h" : `${n} days`}
        </button>
      ))}
      <button onClick={() => load()} className="ml-1 text-xs text-muted-foreground underline">Refresh</button>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl bg-muted/40 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function EngineTable({ rows }: { rows: Data["engines"] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No engine calls recorded in this period.</p>;
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-background text-muted-foreground">
          <tr><th className="p-2">Work</th><th className="p-2">Engine</th><th className="p-2 text-right">Answered</th><th className="p-2 text-right">Failed</th><th className="p-2 text-right">Rate</th><th className="p-2 text-right">Typical time</th><th className="p-2">Last result</th></tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={`${e.task}|${e.provider}|${e.model}`} className="border-t border-border">
              <td className="p-2">{e.task}</td>
              <td className="p-2 break-all">{e.model}<span className="block text-muted-foreground">{e.provider}</span></td>
              <td className="p-2 text-right tabular-nums">{e.ok}</td>
              <td className={`p-2 text-right tabular-nums ${e.bad ? "text-destructive" : ""}`}>{e.bad}</td>
              <td className={`p-2 text-right tabular-nums ${e.rate < 50 ? "text-destructive" : e.rate < 90 ? "" : "text-primary"}`}>{e.rate}%</td>
              <td className="p-2 text-right tabular-nums">{e.ok ? `${e.medianSeconds}s` : "—"}</td>
              <td className="p-2 whitespace-nowrap"><span className={e.lastOutcome === "ok" || e.lastOutcome === "resumed" ? "text-primary" : "text-destructive"}>{e.lastOutcome}</span><span className="block text-muted-foreground">{new Date(e.last).toLocaleString()}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every AI engine's record across all kinds of work (AI Fleet tab). */
export function EngineRecord() {
  const { d, err, days, setDays, load } = useBuilderData();
  return (
    <section className="rounded-2xl border border-border p-4">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="min-w-0 truncate font-serif">Engine record</h2>
        <Range days={days} setDays={setDays} load={load} />
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {!d ? !err && <p className="text-sm text-muted-foreground">Loading…</p> : <EngineTable rows={d.engines} />}
      {d?.capped && <p className="mt-2 text-xs text-muted-foreground">Showing the newest 1,000 calls only; older ones in this period are not counted.</p>}
    </section>
  );
}

export function AppBuilderPanel() {
  const { d, err, days, setDays, load } = useBuilderData();
  if (err) return <p className="text-sm text-destructive">{err}</p>;
  if (!d) return <p className="text-sm text-muted-foreground">Loading app builder…</p>;
  const s = d.summary;
  const coders = d.engines.filter((e) => e.task === "code");
  const dead = d.models.filter((m) => { const e = coders.find((c) => c.model === m); return e && e.ok === 0 && e.bad > 0; });
  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-border p-4">
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2 className="min-w-0 truncate font-serif">App Builder <span className={`ml-1 text-xs ${d.enabled ? "text-primary" : "text-destructive"}`}>{d.enabled ? "On" : "Paused"}</span></h2>
          <Range days={days} setDays={setDays} load={load} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Builds" value={s.total} hint={`${s.stopped} stopped by user`} />
          <Stat label="Delivered an app" value={s.successRate === null ? "—" : `${s.successRate}%`} hint={`${s.ok + s.issues} of ${s.ok + s.issues + s.failed}`} />
          <Stat label="All checks passed" value={s.cleanRate === null ? "—" : `${s.cleanRate}%`} hint={`${s.issues} saved with missed checks`} />
          <Stat label="Typical build time" value={s.medianSeconds ? `${s.medianSeconds}s` : "—"} hint={s.medianAppChars ? `${Math.round(s.medianAppChars / 1000)}k characters of app` : `${s.repaired} needed a repair`} />
        </div>
        {s.total === 0 && <p className="mt-3 text-xs text-muted-foreground">Build history starts with this update, so builds made before it are not listed. Builds started from a chat message are not counted here, only My Apps.</p>}
        {d.capped && <p className="mt-2 text-xs text-muted-foreground">Showing the newest 1,000 records only.</p>}
      </section>

      <section className="rounded-2xl border border-border p-4">
        <h2 className="mb-1 font-serif">Coding engines</h2>
        <p className="mb-3 text-xs text-muted-foreground">Tried in this order{d.ownerModels ? " (your list from Controls)" : " (built-in list; change it in Controls → App Builder engines)"}: <span className="font-mono text-foreground">{d.models.join(" → ")}</span></p>
        {dead.length > 0 && <p className="mb-3 rounded-lg border border-destructive p-2 text-xs text-destructive">Never answered in this period: {dead.join(", ")}. If the provider retired it, replace it in Controls.</p>}
        <EngineTable rows={coders} />
      </section>

      {s.topErrors.length > 0 && (
        <section className="rounded-2xl border border-border p-4">
          <h2 className="mb-2 font-serif">Why builds failed</h2>
          <ul className="space-y-1.5 text-sm">
            {s.topErrors.map((e) => (
              <li key={e.error} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg bg-muted/40 px-3 py-2">
                <span className="min-w-0 break-words">{e.error}</span><span className="shrink-0 tabular-nums text-destructive">×{e.n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-border p-4">
        <h2 className="mb-2 font-serif">Recent builds</h2>
        {d.recent.length === 0 ? <p className="text-sm text-muted-foreground">No builds in this period.</p> : (
          <ul className="space-y-1.5 text-sm">
            {d.recent.map((b, i) => (
              <li key={`${b.created_at}-${i}`} className="rounded-lg bg-muted/40 px-3 py-2">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <span className={`min-w-0 truncate ${OUTCOME[b.outcome]?.tone ?? ""}`}>{OUTCOME[b.outcome]?.label ?? b.outcome}<span className="text-muted-foreground"> · {b.kind === "update" ? "update" : "new app"}{b.repaired ? " · repaired" : ""}{b.issues ? ` · ${b.issues} missed` : ""}</span></span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{Math.round(b.duration_ms / 1000)}s · {new Date(b.created_at).toLocaleString()}</span>
                </div>
                {b.error && <div className="mt-1 break-words text-xs text-destructive">{b.error}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
