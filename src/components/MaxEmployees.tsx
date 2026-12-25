import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Check, Globe, Gauge, Headphones, Loader2, Mail, Megaphone, PenLine, Plane, Receipt, ShieldCheck, ShoppingBag, Target, Truck, UserSearch, Scale, Zap, Settings2, ChevronDown, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CYCLE, cycleDone, EMPLOYEES, employeeGoal, type Employee, type EmployeeConfig, type EmployeeId } from "@/lib/maxEmployees";
import { MaxEmployeeArtwork } from "@/components/MaxEmployeeArtwork";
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

export { AuraMaxApprovalQueue as ApprovalQueue } from "./AuraMaxApprovalQueue";
