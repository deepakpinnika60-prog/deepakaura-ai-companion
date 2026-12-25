import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Check, Globe, Gauge, Headphones, Loader2, Mail, Megaphone, PenLine, Plane, Receipt, ShieldCheck, ShoppingBag, Target, Truck, UserSearch, Scale, Zap, Settings2, ChevronDown, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { authHeaders } from "@/lib/authHeaders";
import { supabase } from "@/integrations/supabase/client";
import { CYCLE, cycleDone, EMPLOYEES, employeeGoal, type Employee, type EmployeeConfig, type EmployeeId, type Handoff } from "@/lib/maxEmployees";
import { MaxEmployeeArtwork } from "@/components/MaxEmployeeArtwork";
import { MaxWebRun } from "@/components/MaxWebRun";
import type { MaxEmployeeSetup, WorkspaceRecord } from "@/lib/auraMaxWorkspace";

export const EMPLOYEE_ICON: Record<EmployeeId, typeof Globe> = {
  ecommerce: ShoppingBag, recruitment: UserSearch, support: Headphones, sdr: Target, finance: Receipt, travel: Plane, marketing: Megaphone, logistics: Truck,
};
const tone = (i: number) => (i % 3 === 0 ? "text-aura" : i % 3 === 1 ? "text-max-mint" : "text-max-blue");
const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-xs outline-none placeholder:text-muted-foreground focus:border-aura/60";

/** The eight Digital Employees: pick a role, set it up once, then hand it a task in the composer. */
export function EmployeeDesk({ onStart, setups, canSave, onSave }: {
  onStart: (goal: string) => void;
  setups: MaxEmployeeSetup[];
  canSave: boolean;
  onSave: (record: WorkspaceRecord, id?: string) => Promise<boolean>;
}) {
  const [sel, setSel] = useState<EmployeeId>("ecommerce");
  const [cfg, setCfg] = useState<EmployeeConfig>({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saved = setups.find((s) => s.employeeId === sel);
  const e = EMPLOYEES.find((x) => x.id === sel)!;
  useEffect(() => {
    setCfg(saved?.config ?? {});
    setDirty(false);
  }, [sel, saved]);
  const update = (k: keyof EmployeeConfig, v: string | boolean) => {
    setDirty(true);
    setCfg((c) => ({ ...c, [k]: typeof v === "string" ? v.slice(0, 200) : v }));
  };
  async function saveSetup() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const ok = await onSave({ kind: "employee", employeeId: sel, config: {
        business: cfg.business ?? "", systems: cfg.systems ?? "", limit: cfg.limit ?? "",
        rules: cfg.rules ?? "", autopilot: cfg.autopilot === true,
      } }, saved?.id);
      if (ok) { setDirty(false); toast.success("Employee preferences saved to your private workspace."); }
      else toast.error("Preferences weren't saved. Your draft is still here.");
    } catch { toast.error("Preferences weren't saved. Your draft is still here."); }
    finally { setSaving(false); }
  }
  const Icon = EMPLOYEE_ICON[e.id];
  const idx = EMPLOYEES.indexOf(e);
  return (
    <div className="max-employees mt-5">
      <div role="listbox" aria-label="Digital employees" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {EMPLOYEES.map((x, i) => {
          const I = EMPLOYEE_ICON[x.id];
          return (
            <Button key={x.id} variant="ghost" role="option" disabled={saving} aria-selected={sel === x.id} onClick={() => setSel(x.id)}
              className={`max-employee h-auto flex-col items-start gap-2 whitespace-normal rounded-lg border p-3 text-left ${sel === x.id ? "border-aura/70 bg-aura/10" : "border-border bg-card"}`}>
              <span className={`max-employee-art ${tone(i)}`}><MaxEmployeeArtwork id={x.id} /></span>
              <span className="flex w-full items-center gap-2"><span className={`flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background ${tone(i)}`}><I className="!h-4 !w-4" /></span><span className="max-label ml-auto opacity-60">0{i + 1}</span></span>
              <span className="text-[13px] font-medium leading-tight">{x.title}</span>
              <span className="text-[11px] font-normal leading-snug text-muted-foreground">{x.short}</span>
            </Button>
          );
        })}
      </div>

      <section aria-label={`${e.title} employee`} className="max-employee-detail mt-4 overflow-hidden rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className={`max-emp-band -mx-5 -mt-5 mb-5 border-b border-border sm:-mx-6 sm:-mt-6 ${tone(idx)}`}><MaxEmployeeArtwork id={e.id} /></div>
        <div className="flex flex-wrap items-start gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-aura/30 bg-background ${tone(idx)}`}><Icon className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <span className="max-label text-aura">DIGITAL EMPLOYEE · 0{idx + 1}</span>
            <h3 className="mt-1 font-serif text-3xl leading-tight">{e.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{e.purpose}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">{e.platforms.map((p) => <span key={p} className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">{p}</span>)}</div>
          </div>
        </div>

        <div className="mt-5 rounded-md border border-dashed border-border p-3">
          <span className="max-label">EXAMPLE JOB</span>
          <p className="mt-1 text-[13px] italic leading-relaxed text-muted-foreground">“{e.example}”</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => onStart(employeeGoal(e, cfg, e.example))}><ArrowRight />Use this example</Button>
          <Button variant="outline" onClick={() => onStart(employeeGoal(e, cfg, ""))}><PenLine />Write my own task</Button>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[12px] text-muted-foreground"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aura" />Always asks you before {e.approvals}.</p>

        <details className="max-emp-more group mt-5 border-t border-border pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium"><Settings2 className="h-4 w-4 text-aura" />Personalise (optional)<span className="ml-auto text-[11px] font-normal text-muted-foreground">{cfg.autopilot ? "Autopilot on · " : ""}{dirty ? "Unsaved draft" : saved ? "Private workspace" : "Not saved"}</span><ChevronDown className="h-4 w-4 text-muted-foreground transition group-open:rotate-180" /></summary>
          <div className="mt-4">
          <fieldset disabled={saving}>
          <div className="grid gap-2 sm:grid-cols-2">
            <input aria-label="Business or account name" className={field} placeholder="Business / account (e.g. Pinnika Stores)" value={cfg.business ?? ""} onChange={(x) => update("business", x.target.value)} />
            <input aria-label="Systems you use" className={field} placeholder={`Systems you use (e.g. ${e.platforms.slice(0, 2).join(", ")})`} value={cfg.systems ?? ""} onChange={(x) => update("systems", x.target.value)} />
            <input aria-label="Approval limit" className={field} placeholder="Approval limit (e.g. ₹5,000)" value={cfg.limit ?? ""} onChange={(x) => update("limit", x.target.value)} />
            <input aria-label="House rules" className={field} placeholder="House rules (e.g. reply in Telugu, no weekend pickups)" value={cfg.rules ?? ""} onChange={(x) => update("rules", x.target.value)} />
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-md border border-border p-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-aura" checked={!!cfg.autopilot} onChange={(x) => update("autopilot", x.target.checked)} />
            <span><span className="flex items-center gap-1.5 text-[13px] font-medium"><Zap className="h-3.5 w-3.5 text-aura" />Autopilot</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">When the work is done, email the people you name in the task straight away — no tap needed. Payments, bookings, website submits and anyone else still wait for you.</span></span>
          </label>
          <Button className="mt-3" disabled={!canSave || !dirty || saving} onClick={() => void saveSetup()}>
            {saving && <Loader2 className="h-4 w-4" />}Save employee preferences
          </Button>
          {!canSave && <p className="mt-2 text-xs text-muted-foreground">A verified account and fully loaded Cloud workspace are required to save. Load remaining items in Activity; drafts aren't stored on this device.</p>}
          </fieldset>
          </div>
        </details>

        <details className="max-emp-more group mt-3 border-t border-border pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium"><ListChecks className="h-4 w-4 text-aura" />How this employee works<ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition group-open:rotate-180" /></summary>
        <div className="mt-4 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <h4 className="max-label mb-3">HOW IT WORKS</h4>
            <ol className="space-y-2">
              {e.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-[13px] leading-snug"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-aura/40 font-serif text-[11px] text-aura">{i + 1}</span><span>{s}</span></li>
              ))}
            </ol>
          </div>
          <div className="space-y-5">
            <div>
              <h4 className="max-label mb-2 flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5 text-max-mint" />DELIVERABLES</h4>
              <ul className="space-y-1.5">{e.deliverables.map((d) => <li key={d} className="flex gap-2 text-[12px]"><Check className="mt-0.5 h-3 w-3 shrink-0 text-max-mint" />{d}</li>)}</ul>
            </div>
            <div>
              <h4 className="max-label mb-2 flex items-center gap-1.5"><Gauge className="h-3.5 w-3.5 text-max-blue" />MEASURED BY</h4>
              <div className="flex flex-wrap gap-1.5">{e.kpis.map((k) => <span key={k} className="rounded-md bg-muted/60 px-2 py-1 text-[11px]">{k}</span>)}</div>
            </div>
          </div>
        </div>
        </details>
      </section>
    </div>
  );
}

/** Top of an employee task: who is working and where it is in Receive → Plan → Execute → Verify → Escalate → Report. */
export function EmployeeBanner({ employee, task }: { employee: Employee; task: { status: string; plan: { role: string; title: string; status: string }[] } }) {
  const Icon = EMPLOYEE_ICON[employee.id];
  const done = cycleDone(task);
  const live = task.status === "queued" || task.status === "running";
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md border border-aura/30 text-aura"><Icon className="h-4 w-4" /></span>
        <div><span className="max-label">DIGITAL EMPLOYEE</span><span className="block font-serif text-lg leading-tight">{employee.title}</span></div>
      </div>
      <ol aria-label="Operating cycle" className="mt-4 grid grid-cols-6 gap-1">
        {CYCLE.map((c, i) => (
          <li key={c} className="min-w-0">
            <span className={`block h-1 rounded-full ${i < done ? "bg-aura" : i === done && live ? "animate-pulse bg-aura/50" : "bg-muted"}`} />
            <span className={`mt-1.5 block truncate text-[10px] ${i < done ? "text-foreground" : "text-muted-foreground"}`}>{c}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

async function post(body: object) {
  const r = await fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
  return { ok: r.ok, j: (await r.json().catch(() => ({}))) as { text?: string; error?: string } };
}

/** The approval queue: nothing leaves AURA until the user taps a button on an item. */
export function ApprovalQueue({ actions, taskId }: { actions: Handoff[]; taskId: string }) {
  const [items, setItems] = useState(actions.map((a) => ({ a, body: a.kind === "email" ? a.body : "", state: "" as "" | "busy" | "done" | "skipped" | "web", note: "" })));
  useEffect(() => {
    setItems(actions.map((a) => ({ a, body: a.kind === "email" ? a.body : "", state: "", note: "" })));
    // Emails Autopilot (or an earlier tap) already sent show as done, so nothing goes out twice.
    void supabase.from("max_sent_mail").select("to_addr").eq("task_id", taskId).then(({ data }) => {
      const sent = new Set((data ?? []).map((r) => r.to_addr));
      if (sent.size) setItems((x) => x.map((y) => (y.a.kind === "email" && sent.has(y.a.to.toLowerCase()) ? { ...y, state: "done", note: "Sent" } : y)));
    });
  }, [actions, taskId]);
  if (!items.length) return null;
  const set = (k: number, p: Partial<(typeof items)[number]>) => setItems((x) => x.map((y, i) => (i === k ? { ...y, ...p } : y)));
  async function email(k: number, tool: "gmail_send" | "gmail_draft") {
    const it = items[k]; if (it.a.kind !== "email") return;
    const a = it.a;
    set(k, { state: "busy" });
    // The user's own Gmail first; without it, send from AURA's address (replies go to the user) or open their mail app for a draft.
    const g = await post({ action: "google_run", tool, args: { to: a.to, subject: a.subject, body: it.body } });
    if (g.ok) { set(k, { state: "done", note: g.j.text ?? "Done" }); toast.success(tool === "gmail_send" ? `Sent to ${a.to}` : "Draft saved in Gmail"); return; }
    if (tool === "gmail_draft") {
      set(k, { state: "done", note: "Opened in your mail app" });
      window.location.href = `mailto:${a.to}?subject=${encodeURIComponent(a.subject)}&body=${encodeURIComponent(it.body)}`;
      return;
    }
    const m = await post({ action: "mail_send", id: taskId, to: a.to, subject: a.subject, body: it.body });
    set(k, m.ok ? { state: "done", note: m.j.text ?? `Sent to ${a.to}` } : { state: "", note: "" });
    if (m.ok) toast.success(`Sent to ${a.to}`); else toast.error(m.j.error ?? "Couldn't send that email.");
  }
  const left = items.filter((x) => !x.state || x.state === "web").length;
  const waitingMail = items.map((x, k) => ({ x, k })).filter(({ x }) => x.a.kind === "email" && !x.state);
  const sendAll = async () => { for (const { k } of waitingMail) await email(k, "gmail_send"); };
  return (
    <section aria-label="Ready for your approval" className="rounded-lg border border-aura/40 bg-aura/5 p-4">
      <div className="mb-3 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-aura" /><h2 className="font-serif text-xl">Ready for your approval</h2><span className="ml-auto text-[11px] text-muted-foreground">{left} waiting</span></div>
      {waitingMail.length > 1 && <Button size="sm" className="mb-3" onClick={() => void sendAll()}><Mail />Approve & send all {waitingMail.length} emails</Button>}
      <div className="space-y-2">
        {items.map((it, k) => {
          const a = it.a;
          const KIcon = a.kind === "web" ? Globe : a.kind === "email" ? Mail : Scale;
          return (
            <div key={k} className={`rounded-md border border-border bg-card p-3 ${it.state === "skipped" ? "opacity-50" : ""}`}>
              <div className="flex items-start gap-2.5">
                <KIcon className="mt-0.5 h-4 w-4 shrink-0 text-aura" />
                <div className="min-w-0 flex-1">
                  <span className="max-label">{a.kind === "web" ? "ON A WEBSITE · WEB OPERATOR" : a.kind === "email" ? `EMAIL · ${a.to}` : "YOUR DECISION"}</span>
                  {a.kind === "email" ? <>
                    <p className="mt-1 text-[13px] font-medium">{a.subject}</p>
                    <textarea aria-label={`Email to ${a.to}`} value={it.body} disabled={!!it.state} onChange={(x) => set(k, { body: x.target.value })} rows={4} className={`${field} mt-2 resize-y leading-relaxed`} />
                  </> : <p className="mt-1 text-[13px] leading-snug">{a.text}</p>}
                  {it.state === "done" && <p className="mt-2 flex items-center gap-1.5 text-[12px] text-max-mint"><Check className="h-3.5 w-3.5" />{it.note || "Done"}</p>}
                  {!it.state && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {a.kind === "web" && <Button size="sm" onClick={() => set(k, { state: "web" })}><Globe />{a.resume ? (a.resume.secret ? "Open page & type OTP" : "Approve & continue") : "Approve & run on the web"}</Button>}
                      {a.kind === "email" && <>
                        <Button size="sm" onClick={() => email(k, "gmail_send")}><Mail />Approve & send</Button>
                        <Button size="sm" variant="outline" onClick={() => email(k, "gmail_draft")}>Save as draft</Button>
                      </>}
                      {a.kind === "decide" && <Button size="sm" variant="outline" onClick={() => set(k, { state: "done", note: "Marked as decided" })}><Check />Mark decided</Button>}
                      <Button size="sm" variant="ghost" onClick={() => set(k, { state: "skipped" })}>Skip</Button>
                    </div>
                  )}
                  {it.state === "web" && a.kind === "web" && <MaxWebRun goal={a.text} {...(a.resume ? { resume: a.resume } : {})} onFinish={(note) => set(k, { state: "done", note })} />}
                  {it.state === "busy" && <Loader2 className="mt-2 h-4 w-4 animate-spin text-aura" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">Web Operator still stops before any payment, final submit or OTP so you finish those yourself.</p>
    </section>
  );
}
