import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { listBugIssues, updateBugIssue, diagnoseBugIssue, getBugOccurrences, runBugScanNow, testTelegramAlert, registerTelegramWebhook } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";

type Data = Awaited<ReturnType<typeof listBugIssues>>;
type Issue = Data["rows"][number];
type Occ = Awaited<ReturnType<typeof getBugOccurrences>>;

const SEV_STYLE: Record<string, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-destructive/20 text-destructive",
  medium: "bg-primary/20 text-primary",
  low: "bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<string, string> = { open: "Open", regressed: "Came back", resolved: "Fixed", muted: "Muted" };
const FILTERS = [["", "Active"], ["regressed", "Came back"], ["resolved", "Fixed"], ["muted", "Muted"]] as const;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function BugDetectorPanel() {
  const list = useServerFn(listBugIssues);
  const update = useServerFn(updateBugIssue);
  const scan = useServerFn(runBugScanNow);
  const test = useServerFn(testTelegramAlert);
  const regHook = useServerFn(registerTelegramWebhook);
  const [filter, setFilter] = useState<string>("");
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [scanning, setScanning] = useState(false);
  const [q, setQ] = useState("");

  const load = (f = filter) => {
    setErr("");
    list({ data: { status: f || undefined } }).then(setD).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't load issues"));
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, status: string) => {
    try { await update({ data: { id, status } }); load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't update issue"); }
  };
  const runScan = async () => {
    setScanning(true);
    setMsg("");
    try {
      const r = await scan();
      const failed = r.results.filter((x) => !x.ok);
      setMsg((failed.length ? `Scan found ${failed.length} problem(s): ${failed.map((x) => x.label).join(", ")}` : `${r.results.length} completed checks passed`) + (r.notChecked ? ` · ${r.notChecked} not checked` : ""));
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setScanning(false);
    }
  };

  const rows = (d?.rows ?? []).filter((r) => !q || `${r.title} ${r.last_route ?? ""} ${r.category}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <section className="space-y-3">
      <div className="border-b border-border py-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0">
            <h2 className="font-serif text-lg">Bug Detector</h2>
            <p className="text-xs text-muted-foreground">Crashes · requests · voice signals · service checks</p>
          </div>
          <Button onClick={runScan} disabled={scanning} size="sm" className="ml-auto">{scanning ? "Scanning…" : "Run full scan now"}</Button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Count label="Active" value={d?.counts.open} />
          <Count label="Critical" value={d?.counts.critical} tone="critical" />
          <Count label="High" value={d?.counts.high} tone="high" />
          <Count label="Medium" value={d?.counts.medium} />
          <Count label="Low" value={d?.counts.low} />
        </div>
        {msg && <p className="mt-2 text-xs text-muted-foreground">{msg}</p>}
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
          <button className="underline" onClick={async () => { const r = await test().catch(() => ({ ok: false })); setMsg(r.ok ? "Telegram test sent ✓" : "Telegram not working"); }}>Test Telegram alert</button>
          <button className="underline" onClick={async () => { const r = await regHook().catch(() => ({ ok: false, description: "failed" })); setMsg(r.ok ? "Approve buttons enabled ✓" : `Webhook failed: ${r.description}`); }}>Enable Telegram approve buttons</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([v, label]) => (
          <button key={v} onClick={() => { setFilter(v); load(v); }} className={`rounded-full px-3 py-1 text-xs ${filter === v ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground"}`}>{label}</button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search issues…" className="ml-auto w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none sm:w-56" />
      </div>

      {err && <p className="text-sm text-destructive">{err}</p>}
      {!d ? <p className="text-sm text-muted-foreground">Loading issues…</p> : rows.length === 0 ? (
        <p className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">{filter ? "Nothing here." : "No active issues — all clear ✓"}</p>
      ) : (
        <ul className="space-y-2">{rows.map((r) => <IssueCard key={r.id} issue={r} onStatus={setStatus} onDiagnosed={() => load()} />)}</ul>
      )}
    </section>
  );
}

function Count({ label, value, tone }: { label: string; value: number | undefined; tone?: "critical" | "high" }) {
  const hot = (value ?? 0) > 0 && tone;
  return (
    <div className={`rounded-xl p-3 ${hot ? (tone === "critical" ? "bg-destructive/20" : "bg-destructive/10") : "bg-muted/40"}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-semibold ${hot ? "text-destructive" : ""}`}>{value ?? "—"}</div>
    </div>
  );
}

function IssueCard({ issue: r, onStatus, onDiagnosed }: { issue: Issue; onStatus: (id: string, s: string) => void; onDiagnosed: () => void }) {
  const diagnose = useServerFn(diagnoseBugIssue);
  const occ = useServerFn(getBugOccurrences);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<Occ | null>(null);
  const dx = r.ai_diagnosis;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !events) occ({ data: { id: r.id } }).then(setEvents).catch(() => setEvents([]));
  };
  const runDiagnosis = async () => {
    setBusy(true);
    setErr("");
    try { await diagnose({ data: { id: r.id } }); onDiagnosed(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Diagnosis failed"); }
    finally { setBusy(false); }
  };

  return (
    <li className="rounded-xl border border-border bg-muted/20 p-3 text-sm">
      <button className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 text-left" onClick={toggle} aria-expanded={open}>
        <div className="min-w-0">
          <div className="break-words font-medium">{r.title}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {r.category} · {r.occurrences}× · {r.user_count} {r.user_count === 1 ? "person" : "people"} · last {ago(r.last_seen)}{r.last_route ? ` · ${r.last_route}` : ""}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${SEV_STYLE[r.severity] ?? SEV_STYLE.low}`}>{r.severity}</span>
          <span className={`text-[10px] ${r.status === "regressed" ? "text-destructive" : "text-muted-foreground"}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
        </div>
      </button>

      {open && (
        <div className="mt-3 space-y-3 border-t border-border pt-3">
          {dx ? (
            <div className="border-l-2 border-primary pl-3 text-xs">
              <div className="mb-1 font-medium text-primary">AI diagnosis · confidence {dx.confidence}</div>
              {r.diagnosed_at && Date.parse(r.last_seen) > Date.parse(r.diagnosed_at) && <p className="mb-2 text-destructive">New occurrences since this diagnosis</p>}
              <p className="text-foreground">{dx.summary}</p>
              {dx.likelyCause && <p className="mt-2"><span className="text-muted-foreground">Likely cause: </span>{dx.likelyCause}</p>}
              {dx.userImpact && <p className="mt-1"><span className="text-muted-foreground">Who is affected: </span>{dx.userImpact}</p>}
              <p className="mt-1 whitespace-pre-wrap"><span className="text-muted-foreground">Fix: </span>{dx.fix}</p>
            </div>
          ) : null}
          {err && <p className="text-xs text-destructive">{err}</p>}
          <div className="flex flex-wrap gap-2 text-xs">
            <Button onClick={runDiagnosis} disabled={busy} variant="outline" size="sm">{busy ? "Diagnosing…" : dx ? "Diagnose again" : "Diagnose with AI"}</Button>
            {r.status !== "resolved" && <Button onClick={() => onStatus(r.id, "resolved")} size="sm">Mark fixed</Button>}
            {r.status !== "muted" && <Button onClick={() => onStatus(r.id, "muted")} variant="outline" size="sm">Mute</Button>}
            {(r.status === "resolved" || r.status === "muted") && <Button onClick={() => onStatus(r.id, "open")} variant="outline" size="sm">Reopen</Button>}
          </div>
          {r.sample_message && <p className="break-words font-mono text-[11px] text-muted-foreground">{r.sample_message}</p>}
          {r.sample_stack && <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-background p-2 text-[10px] text-muted-foreground">{r.sample_stack}</pre>}
          <div>
            <div className="mb-1 text-xs text-muted-foreground">Recent occurrences · first seen {new Date(r.first_seen).toLocaleString()}</div>
            {!events ? <p className="text-xs text-muted-foreground">Loading…</p> : (
              <ul className="space-y-1 text-[11px]">
                {events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <span className="truncate">{e.user_email ?? "Guest"} · {e.route ?? e.source}</span>
                    <span className="shrink-0 text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
