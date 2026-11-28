import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getAdminOverview, listAdminPayments, reviewAdminPayment, listAdminErrors, resolveAdminErrors, testTelegramAlert, getAdminBusiness, registerTelegramWebhook, getAdminDatabase, getAdminMax, setUserUltra } from "@/lib/admin.functions";

type Pay = Awaited<ReturnType<typeof listAdminPayments>>[number];

function PaymentsSection() {
  const list = useServerFn(listAdminPayments);
  const review = useServerFn(reviewAdminPayment);
  const [rows, setRows] = useState<Pay[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => list().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const act = async (id: string, approve: boolean) => {
    setBusy(id);
    try { await review({ data: { id, approve } }); setRows((r) => (r ?? []).filter((x) => x.id !== id)); }
    finally { setBusy(null); }
  };
  return (
    <section className="rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-medium">Payment Approvals {rows ? `(${rows.length})` : ""}</h2>
        <button onClick={load} className="text-xs text-muted-foreground underline">Refresh</button>
      </div>
      {!rows ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pending payments — all clear ✓</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id} className="rounded-xl bg-muted/40 p-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate font-medium">{p.email}</span>
                <span className="shrink-0 uppercase text-primary">{p.plan} · ₹{p.amount}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span>UTR: <span className="font-mono text-foreground">{p.utr_number}</span></span>
                <button onClick={() => navigator.clipboard.writeText(String(p.utr_number))} className="underline">Copy</button>
                <span className="ml-auto">{new Date(p.created_at).toLocaleDateString()}</span>
              </div>
              <div className="mt-2 flex gap-2">
                <button disabled={busy === p.id} onClick={() => act(p.id, true)} className="flex-1 rounded-lg bg-primary py-1.5 text-primary-foreground disabled:opacity-50">✓ Approve</button>
                <button disabled={busy === p.id} onClick={() => act(p.id, false)} className="flex-1 rounded-lg border border-destructive py-1.5 text-destructive disabled:opacity-50">✕ Reject</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
type ErrRes = Awaited<ReturnType<typeof listAdminErrors>>;
function ErrorsSection() {
  const list = useServerFn(listAdminErrors);
  const resolve = useServerFn(resolveAdminErrors);
  const test = useServerFn(testTelegramAlert);
  const regHook = useServerFn(registerTelegramWebhook);
  const [d, setD] = useState<ErrRes | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const load = () => list().then(setD).catch(() => setD({ rows: [], telegram: false }));
  useEffect(() => { load(); }, []);
  return (
    <section className="rounded-2xl border border-destructive/40 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-medium">Error Alerts {d ? `(${d.rows.length})` : ""}</h2>
        <span className={`text-xs ${d?.telegram ? "text-primary" : "text-muted-foreground"}`}>Telegram: {d?.telegram ? "connected" : "not set"}</span>
        <div className="ml-auto flex gap-3 text-xs">
          <button className="underline" onClick={async () => { const r = await test().catch(() => ({ ok: false })); setMsg(r.ok ? "Test sent ✓" : "Telegram not working"); }}>Test alert</button>
          <button className="underline ml-3" onClick={async () => { const r = await regHook().catch(() => ({ ok: false, description: "failed" })); setMsg(r.ok ? "Approve buttons enabled ✓" : `Webhook failed: ${r.description}`); }}>Enable approve buttons</button>
          <button className="underline" onClick={async () => { await resolve({ data: {} }); load(); }}>Clear all</button>
          <button className="underline" onClick={load}>Refresh</button>
        </div>
      </div>
      {msg && <p className="mb-2 text-xs text-muted-foreground">{msg}</p>}
      {!d ? <p className="text-sm text-muted-foreground">Loading…</p> : d.rows.length === 0 ? <p className="text-sm text-muted-foreground">No errors — all good ✓</p> : (
        <ul className="space-y-2">
          {d.rows.map((e) => (
            <li key={e.id} className="rounded-xl bg-muted/40 p-3 text-sm">
              <button className="w-full text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <div className="font-medium text-destructive break-words">{e.message}</div>
                <div className="mt-1 text-xs text-muted-foreground">{e.route} · {e.user_email ?? "Guest"} · {new Date(e.created_at).toLocaleString()}</div>
              </button>
              {open === e.id && e.stack && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[10px] text-muted-foreground">{e.stack}</pre>}
              <button className="mt-2 text-xs underline" onClick={async () => { await resolve({ data: { id: e.id } }); load(); }}>Mark resolved</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "AURA Admin Command Center" },
      { name: "description", content: "Admin-only AURA system monitor." },
      { property: "og:title", content: "AURA Admin Command Center" },
      { property: "og:description", content: "Admin-only AURA system monitor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Overview = Awaited<ReturnType<typeof getAdminOverview>>;

export function AdminPage() {
  const fetchOverview = useServerFn(getAdminOverview);
  const [d, setD] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (probe = false) => {
    setBusy(true);
    setErr(null);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Please sign in first.");
      setD(await fetchOverview({ data: { probe } }));
    } catch (e) {
      setErr(e instanceof Error && e.message.includes("Forbidden") ? "Admin access only." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const probeMap = new Map<string, { ok?: boolean; latencyMs?: number }>();
  for (const p of d?.probes ?? []) probeMap.set(p.id, p);

  const tabs = ["Overview", "Payments", "Users", "MAX", "AI Fleet", "Database", "Errors"] as const;
  const [tab, setTab] = useState<(typeof tabs)[number]>("Overview");
  const keysOk = d ? d.keys.filter((k) => k.present).length : 0;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">◈</div>
          <div className="min-w-0">
            <h1 className="font-serif text-lg leading-tight">AURA Command Center</h1>
            <p className="text-[11px] text-muted-foreground">{d ? `Live · ${new Date(d.checkedAt).toLocaleTimeString()}` : busy ? "Connecting…" : "Admin"}</p>
          </div>
          <button onClick={() => load(true)} disabled={busy} className="ml-auto rounded-lg border border-primary/50 px-3 py-1.5 text-xs text-primary disabled:opacity-50">{busy ? "Checking…" : "Health check"}</button>
          <button onClick={() => supabase.auth.signOut()} className="text-xs text-muted-foreground underline">Sign out</button>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {tabs.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition ${tab === t ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:text-foreground"}`}>{t}</button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        {err && <div className="rounded-xl border border-destructive p-3 text-sm text-destructive">{err}</div>}
        {d && tab === "Overview" && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="AI providers" value={d.fleet.length} />
              <Stat label="API keys saved" value={`${keysOk}/${d.keys.length}`} />
              <Stat label="Own Brain" value={d.brain.online ? "Online" : "Offline"} />
              <Stat label="Probed OK" value={d.probes ? d.probes.filter((p) => p.ok).length : "—"} />
            </div>
            <BusinessSection />
          </>
        )}
        {tab === "Payments" && <PaymentsSection />}
        {tab === "Users" && <UsersSection />}
        {tab === "MAX" && <MaxSection />}
        {d && tab === "AI Fleet" && (
          <>
            <section className="rounded-2xl border border-border p-4">
              <h2 className="mb-2 font-serif">Own Brain</h2>
              <p className="text-sm text-muted-foreground">{d.brain.url} · {d.brain.online ? `Online · ${((d.brain.latencyMs ?? 0) / 1000).toFixed(1)}s` : "Offline — Ultra uses the cloud fleet"}</p>
            </section>
            <section className="rounded-2xl border border-border p-4">
              <h2 className="mb-2 font-serif">Provider Fleet ({d.fleet.length})</h2>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {d.fleet.map((p) => { const pr = probeMap.get(p.id); return (
                  <li key={p.id} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                    <span>{p.label}<span className="block text-xs text-muted-foreground">{p.textModel} · {p.models} models</span></span>
                    <span className={`text-xs ${pr ? (pr.ok ? "text-primary" : "text-destructive") : "text-muted-foreground"}`}>{pr ? (pr.ok ? `OK ${pr.latencyMs ?? ""}ms` : "Failed") : "Ready"}</span>
                  </li>); })}
              </ul>
            </section>
            <section className="rounded-2xl border border-border p-4">
              <h2 className="mb-2 font-serif">API Keys</h2>
              <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                {d.keys.map((k) => <li key={k.env} className="flex justify-between rounded-lg bg-muted/40 px-3 py-2"><span>{k.label}</span><span className={k.present ? "text-primary" : "text-muted-foreground"}>{k.present ? "Saved" : "Missing"}</span></li>)}
              </ul>
            </section>
          </>
        )}
        {tab === "Database" && <DatabaseSection />}
        {tab === "Errors" && <ErrorsSection />}
      </main>
    </div>
  );
}

type MaxRow = Awaited<ReturnType<typeof getAdminMax>>[number];
function MaxSection() {
  const get = useServerFn(getAdminMax);
  const [rows, setRows] = useState<MaxRow[] | null>(null);
  const load = () => get().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const count = (s: string) => (rows ?? []).filter((r) => r.status === s).length;
  return (
    <section className="rounded-2xl border border-border p-4">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-serif">MAX Tasks</h2><button onClick={load} className="text-xs underline text-muted-foreground">Refresh</button></div>
      <div className="mb-3 grid grid-cols-4 gap-2"><Stat label="Running" value={count("running")} /><Stat label="Queued" value={count("queued")} /><Stat label="Done" value={count("done")} /><Stat label="Failed" value={count("failed")} /></div>
      {!rows ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <ul className="space-y-2">{rows.map((t) => (
          <li key={t.id} className="rounded-xl bg-muted/40 p-3 text-sm">
            <div className="flex justify-between gap-2"><span className="line-clamp-2 font-medium">{t.goal}</span><span className={`shrink-0 text-xs uppercase ${t.status === "failed" ? "text-destructive" : "text-primary"}`}>{t.status}</span></div>
            <div className="mt-1 text-xs text-muted-foreground">{t.email} · {t.steps_done} steps · {new Date(t.updated_at).toLocaleString()}</div>
            {t.error && <div className="mt-1 text-xs text-destructive">{t.error}</div>}
          </li>))}</ul>
      )}
    </section>
  );
}

type Biz = Awaited<ReturnType<typeof getAdminBusiness>>;
function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl bg-muted/40 p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-semibold">{value}</div></div>;
}
function BusinessSection() {
  const get = useServerFn(getAdminBusiness);
  const [d, setD] = useState<Biz | null>(null);
  const [err, setErr] = useState("");
  const load = () => get().then(setD).catch((e) => setErr(String(e?.message ?? e)));
  useEffect(() => { load(); }, []);
  if (err) return <p className="text-sm text-destructive">Users data load avvaledu: {err}</p>;
  if (!d) return <p className="text-sm text-muted-foreground">Loading users & revenue…</p>;
  return (
    <>
      <section className="rounded-2xl border border-border p-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-medium">Users & Daily Usage</h2><button onClick={load} className="text-xs underline text-muted-foreground">Refresh</button></div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Total users" value={d.totalUsers} /><Stat label="New today" value={d.newToday} /><Stat label="Active today" value={d.activeToday} />
        </div>
        {d.usage.length > 0 && (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th>User</th><th>Images /5</th><th>Files /5</th></tr></thead>
            <tbody>{d.usage.map((u) => <tr key={u.email} className="border-t border-border"><td className="truncate py-1 pr-2">{u.email}</td><td>{u.image}</td><td>{u.file}</td></tr>)}</tbody>
          </table>
        )}
      </section>
      <section className="rounded-2xl border border-border p-4">
        <h2 className="mb-3 font-medium">Revenue & Subscriptions</h2>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="This month" value={`₹${d.revenueMonth}`} /><Stat label="All time" value={`₹${d.revenueTotal}`} />
          <Stat label="Ultra (₹400)" value={d.ultra} /><Stat label="Flash (₹800)" value={d.flash} />
        </div>
        {d.subscribers.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">{d.subscribers.map((s, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{s.email}</span><span className="shrink-0 uppercase text-primary">{s.plan} · till {new Date(s.until).toLocaleDateString()}</span></li>)}</ul>
        )}
      </section>
    </>
  );
}

type Db = Awaited<ReturnType<typeof getAdminDatabase>>;
function UsersSection() { return <DatabaseSection mode="users" />; }
function DatabaseSection({ mode = "db" }: { mode?: "db" | "users" }) {
  const ultra = useServerFn(setUserUltra);
  const get = useServerFn(getAdminDatabase);
  const [d, setD] = useState<Db | null>(null);
  const [table, setTable] = useState<string>("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const load = (t = table) => get({ data: { table: t || undefined } }).then(setD).catch((e) => setErr(String(e?.message ?? e)));
  useEffect(() => { load(); }, []);
  const users = (d?.users ?? []).filter((u) => u.email.toLowerCase().includes(q.toLowerCase()));
  const cols = d?.rows[0] ? Object.keys(d.rows[0]) : [];
  return (
    <>
      {mode === "users" && <section className="rounded-2xl border border-border p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-medium">All Users ({d?.users.length ?? "…"})</h2>
          <button onClick={() => load()} className="text-xs text-muted-foreground underline">Refresh</button>
        </div>
        {err && <p className="text-sm text-destructive">{err}</p>}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email…" className="mb-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none" />
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-background text-muted-foreground"><tr><th className="p-2">Email</th><th className="p-2">Plan</th><th className="p-2">Joined</th><th className="p-2">Last login</th><th className="p-2">Ultra</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="p-2 break-all">{u.email}<span className="block text-muted-foreground">{u.provider}</span></td>
                  <td className="p-2 uppercase text-primary">{u.plans.join(", ") || <span className="text-muted-foreground normal-case">free</span>}</td>
                  <td className="p-2 whitespace-nowrap">{u.created ? new Date(u.created).toLocaleDateString() : "—"}</td>
                  <td className="p-2 whitespace-nowrap">{u.lastSignIn ? new Date(u.lastSignIn).toLocaleString() : "—"}</td>
                  <td className="p-2"><button className="rounded-md border border-primary/50 px-2 py-1 text-primary" onClick={async () => { const has = u.plans.includes("ultra"); if (!confirm(has ? "Remove Ultra?" : "Grant Ultra 30 days?")) return; await ultra({ data: { userId: u.id, grant: !has } }); load(); }}>{u.plans.includes("ultra") ? "Remove" : "Grant"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}
      {mode === "db" && <section className="rounded-2xl border border-border p-4">
        <h2 className="mb-3 font-medium">Database</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(d?.counts ?? []).map((c) => (
            <button key={c.table} onClick={() => { setTable(c.table); load(c.table); }}
              className={`flex justify-between rounded-lg px-3 py-2 text-left text-xs ${table === c.table ? "bg-primary text-primary-foreground" : "bg-muted/40"}`}>
              <span className="truncate">{c.table}</span><span className="ml-2 font-mono">{c.count}</span>
            </button>
          ))}
        </div>
        {table && (
          <div className="mt-3 max-h-[28rem] overflow-auto rounded-lg border border-border">
            {cols.length === 0 ? <p className="p-3 text-xs text-muted-foreground">No rows in {table}.</p> : (
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-background text-muted-foreground"><tr>{cols.map((c) => <th key={c} className="p-2 whitespace-nowrap">{c}</th>)}</tr></thead>
                <tbody>
                  {d!.rows.map((r, i) => (
                    <tr key={i} className="border-t border-border align-top">
                      {cols.map((c) => <td key={c} className="max-w-[220px] p-2 break-words">{r[c] === null ? "—" : typeof r[c] === "object" ? JSON.stringify(r[c]) : String(r[c])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>}
    </>
  );
}
