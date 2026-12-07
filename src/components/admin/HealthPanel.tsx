import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getHealthStatus, runBugScanNow } from "@/lib/admin.functions";

type Health = Awaited<ReturnType<typeof getHealthStatus>>;

export function HealthPanel({ compact = false }: { compact?: boolean }) {
  const get = useServerFn(getHealthStatus);
  const scan = useServerFn(runBugScanNow);
  const [d, setD] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => get().then(setD).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't load health"));
  useEffect(() => { load(); }, []);

  const run = async () => {
    setBusy(true);
    try { await scan(); await load(); } catch (e) { setErr(e instanceof Error ? e.message : "Scan failed"); } finally { setBusy(false); }
  };

  const checks = d?.checks ?? [];
  const failing = checks.filter((c) => !c.ok);
  const score = checks.length ? Math.round((checks.filter((c) => c.ok).length / checks.length) * 100) : null;

  return (
    <section className="rounded-2xl border border-border p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <h2 className="font-serif">System Health {score !== null && <span className={failing.length ? "text-destructive" : "text-primary"}>· {score}%</span>}</h2>
          <p className="text-xs text-muted-foreground">{d?.lastRun ? `Last automatic check ${new Date(d.lastRun).toLocaleString()} · runs every 30 minutes` : "No checks yet — run one now."}</p>
        </div>
        <button onClick={run} disabled={busy} className="ml-auto rounded-lg border border-primary/50 px-3 py-1.5 text-xs text-primary disabled:opacity-50">{busy ? "Checking…" : "Check now"}</button>
      </div>
      {err && <p className="mb-2 text-xs text-destructive">{err}</p>}
      {!d ? <p className="text-sm text-muted-foreground">Loading…</p> : checks.length === 0 ? null : (
        <ul className={`grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {(compact ? [...failing, ...checks.filter((c) => c.ok)].slice(0, 6) : checks).map((c) => (
            <li key={c.id} className={`rounded-xl p-3 text-sm ${c.ok ? "bg-muted/40" : "border border-destructive/50 bg-destructive/10"}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <span className="truncate font-medium">{c.label}</span>
                <span className={`shrink-0 text-xs ${c.ok ? "text-primary" : "text-destructive"}`}>{c.ok ? "OK" : "FAILING"}</span>
              </div>
              <div className="mt-1 break-words text-xs text-muted-foreground">{c.detail}{c.latencyMs !== null ? ` · ${c.latencyMs} ms` : ""}</div>
              {!compact && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex gap-0.5" aria-label={`Last ${c.recent.length} checks`}>
                    {c.recent.map((ok, i) => <span key={i} className={`h-3 w-1.5 rounded-sm ${ok ? "bg-primary/70" : "bg-destructive"}`} />)}
                  </div>
                  <span className="ml-auto text-[10px] text-muted-foreground">{c.uptime}% · 24h</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
