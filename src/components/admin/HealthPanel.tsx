import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getHealthStatus, runBugScanNow } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

type Health = Awaited<ReturnType<typeof getHealthStatus>>;

export function HealthPanel({ compact = false }: { compact?: boolean }) {
  const get = useServerFn(getHealthStatus);
  const scan = useServerFn(runBugScanNow);
  const [d, setD] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = async () => { setErr(""); try { setD(await get()); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't load health"); } };
  useEffect(() => { void load(); const timer = setInterval(() => void load(), 60_000); return () => clearInterval(timer); }, []);

  const run = async () => {
    setBusy(true);
    try { await scan(); await load(); } catch (e) { setErr(e instanceof Error ? e.message : "Scan failed"); } finally { setBusy(false); }
  };

  const checks = d?.checks ?? [];
  const failing = checks.filter((c) => c.state !== "passing");
  const score = checks.length ? Math.round((checks.filter((c) => c.state === "passing").length / checks.length) * 100) : null;

  return (
    <section className="border-t border-border py-4" aria-label="System health">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <h2 className="font-serif">System Health {score !== null && <span className={failing.length ? "text-destructive" : "text-primary"}>· {score}%</span>}</h2>
          <p className="text-xs text-muted-foreground">{d?.lastRun ? `Last check ${new Date(d.lastRun).toLocaleString()} · ${d.coverage}/${d.total} current checks` : "No checks recorded"}</p>
          {d?.stale && <p className="text-xs text-destructive">Checks overdue or unavailable</p>}
        </div>
        <Button onClick={run} disabled={busy} variant="outline" size="sm" className="ml-auto"><RefreshCw className={busy ? "animate-spin" : ""} />{busy ? "Checking…" : "Check now"}</Button>
      </div>
      {err && <p className="mb-2 text-xs text-destructive">{err}</p>}
      {!d ? <p className="text-sm text-muted-foreground">Loading…</p> : checks.length === 0 ? null : (
        <ul className={`grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {(compact ? [...failing, ...checks.filter((c) => c.state === "passing")].slice(0, 6) : checks).map((c) => (
            <li key={c.id} className={`rounded-lg p-3 text-sm ${c.state === "passing" ? "bg-muted/40" : "border border-destructive/50 bg-destructive/10"}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <span className="break-words font-medium">{c.label}</span>
                <span className={`shrink-0 text-xs ${c.state === "passing" ? "text-primary" : "text-destructive"}`}>{({ passing: "OK", failing: "FAILING", slow: "SLOW", stale: "OVERDUE", not_checked: "NO DATA" })[c.state]}</span>
              </div>
              <div className="mt-1 break-words text-xs text-muted-foreground">{c.detail}{c.latencyMs !== null ? ` · ${c.latencyMs} ms` : ""}</div>
              {c.p95Ms !== null && !compact && <p className="mt-1 text-[10px] text-muted-foreground">P95 {c.p95Ms} ms{c.baselineMs !== null ? ` · baseline ${c.baselineMs} ms` : ""}</p>}
              {!compact && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex gap-0.5" aria-label={`Last ${c.recent.length} checks`}>
                    {c.recent.map((ok, i) => <span key={i} className={`h-3 w-1.5 rounded-sm ${ok ? "bg-primary/70" : "bg-destructive"}`} />)}
                  </div>
                  <span className="ml-auto text-[10px] text-muted-foreground">{c.successRate ?? "—"}% passed · {c.runs} samples</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
