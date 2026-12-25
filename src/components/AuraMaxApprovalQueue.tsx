import { useEffect, useRef, useState } from "react";
import { Check, Globe, Loader2, Mail, Scale, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { MaxWebRun } from "./MaxWebRun";
import { authHeaders } from "@/lib/authHeaders";
import { supabase } from "@/integrations/supabase/client";
import type { Handoff } from "@/lib/maxEmployees";

type Item = { a: Handoff; body: string; state: "" | "busy" | "done" | "skipped" | "web" | "uncertain"; note: string };
const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-xs";
async function post(body: object) {
  const response = await fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
  // A lost/malformed response is not proof that delivery failed. Never send a second copy.
  const j: { text?: string; error?: string; canFallback?: boolean } = await response.json();
  if (!j || typeof j !== "object" || (response.ok && typeof j.text !== "string")) throw new Error("Unconfirmed response");
  return { ok: response.ok, j };
}

/** Stable value identity, not array identity: a parent refresh must not reset approvals or edits. */
export function AuraMaxApprovalQueue({ actions, taskId }: { actions: Handoff[]; taskId: string }) {
  return <Queue key={JSON.stringify([taskId, actions])} actions={actions} taskId={taskId} />;
}
function Queue({ actions, taskId }: { actions: Handoff[]; taskId: string }) {
  const [items, setItems] = useState<Item[]>(() => actions.map((a) => ({ a, body: a.kind === "email" ? a.body : "", state: "", note: "" })));
  const [history, setHistory] = useState<"loading" | "ready" | "error">(actions.some((a) => a.kind === "email") ? "loading" : "ready");
  const [historyRetry, setHistoryRetry] = useState(0);
  const alive = useRef(true);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const current = useRef(items);
  current.current = items;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (!actions.some((a) => a.kind === "email")) return;
    let off = false;
    setHistory("loading");
    async function read() {
      try {
        const { data, error } = await supabase.from("max_sent_mail").select("to_addr").eq("task_id", taskId);
        if (off) return;
        if (error) throw error;
        const sent = new Set((data ?? []).map((r) => r.to_addr.trim().toLowerCase()));
        setItems((old) => old.map((it) => it.a.kind === "email" && sent.has(it.a.to.trim().toLowerCase()) ? { ...it, state: "done", note: "Email already recorded. Check your mailbox; MAX won't resend it." } : it));
        setHistory("ready");
      } catch { if (!off) setHistory("error"); }
    }
    void read();
    return () => { off = true; };
  // Queue is keyed by the full action value; an equivalent parent render is not a new history read.
  }, [taskId, historyRetry]);
  const set = (k: number, patch: Partial<Item>) => {
    if (!alive.current) return;
    current.current = current.current.map((it, i) => i === k ? { ...it, ...patch } : it);
    setItems(current.current);
  };
  async function email(k: number, tool: "gmail_send" | "gmail_draft"): Promise<boolean> {
    const it = current.current[k];
    if (!alive.current || !it || it.state || it.a.kind !== "email") return false;
    const a = it.a;
    set(k, { state: "busy", note: "" });
    try {
      const g = await post({ action: "google_run", id: taskId, tool, args: { to: a.to, subject: a.subject, body: it.body } });
      if (!alive.current) return false;
      if (g.ok) {
        set(k, { state: "done", note: tool === "gmail_send" ? `Sent to ${a.to}` : "Draft saved in Gmail" });
        toast.success(tool === "gmail_send" ? `Sent to ${a.to}` : "Draft saved in Gmail");
        return true;
      }
      // Only a server-confirmed missing connection permits trying another delivery path.
      if (!g.j.canFallback) {
        set(k, { state: "uncertain", note: "Google did not confirm this action. Check Gmail before trying again; MAX won't automatically send another copy." });
        return false;
      }
      if (tool === "gmail_draft") {
        window.location.href = `mailto:${encodeURIComponent(a.to)}?subject=${encodeURIComponent(a.subject)}&body=${encodeURIComponent(it.body)}`;
        set(k, { state: "done", note: "Draft opened in your mail app — not sent" });
        return true;
      }
      const m = await post({ action: "mail_send", id: taskId, to: a.to, subject: a.subject, body: it.body });
      if (!alive.current) return false;
      if (m.ok) {
        set(k, { state: "done", note: m.j.text ?? `Sent to ${a.to}` });
        toast.success(`Sent to ${a.to}`);
        return true;
      }
      set(k, m.j.canFallback ? { state: "", note: m.j.error ?? "Email wasn't sent. Try again." } : { state: "uncertain", note: m.j.error ?? "Delivery wasn't confirmed. Check your mailbox before trying again." });
      return false;
    } catch {
      set(k, { state: "uncertain", note: "The connection ended before delivery was confirmed. Check your mailbox; MAX won't automatically send another copy." });
      return false;
    }
  }
  async function approve(indices: number[], tool: "gmail_send" | "gmail_draft") {
    if (locked.current || history !== "ready") return;
    locked.current = true;
    setBusy(true);
    try { for (const k of indices) if (!await email(k, tool)) break; }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  if (!items.length) return null;
  const waitingMail = items.flatMap((it, k) => it.a.kind === "email" && !it.state ? [k] : []);
  const left = items.filter((it) => !it.state || it.state === "web" || it.state === "uncertain").length;
  return <section aria-label="Ready for your approval" className="rounded-lg border border-aura/40 bg-aura/5 p-4">
    <div className="mb-3 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-aura" /><h2 className="font-serif text-xl">Ready for your approval</h2><span className="ml-auto text-[11px] text-muted-foreground">{left} waiting</span></div>
    {history === "loading" && <p role="status">Checking previously sent emails…</p>}
    {history === "error" && <div role="alert"><p>Email history couldn't be checked. Sending is paused to prevent duplicate emails.</p><Button variant="outline" onClick={() => setHistoryRetry((n) => n + 1)}>Retry email history</Button></div>}
    {waitingMail.length > 1 && <Button size="sm" disabled={busy || history !== "ready"} className="mb-3" onClick={() => void approve(waitingMail, "gmail_send")}><Mail />Approve & send all {waitingMail.length} emails</Button>}
    <div className="space-y-2">{items.map((it, k) => {
      const a = it.a;
      const Icon = a.kind === "web" ? Globe : a.kind === "email" ? Mail : Scale;
      return <div key={k} className={`rounded-md border border-border bg-card p-3 ${it.state === "skipped" ? "opacity-50" : ""}`}>
        <div className="flex items-start gap-2.5"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-aura" /><div className="min-w-0 flex-1">
          <span className="max-label">{a.kind === "web" ? "ON A WEBSITE · WEB OPERATOR" : a.kind === "email" ? `EMAIL · ${a.to}` : "YOUR DECISION"}</span>
          {a.kind === "email" ? <><p className="mt-1 text-[13px] font-medium">{a.subject}</p><textarea aria-label={`Email to ${a.to}`} value={it.body} disabled={busy || !!it.state} onChange={(e) => set(k, { body: e.target.value })} rows={4} className={`${field} mt-2 resize-y leading-relaxed`} /></> : <p className="mt-1 text-[13px] leading-snug">{a.text}</p>}
          {it.note && <p role={it.state === "uncertain" ? "alert" : "status"} className="mt-2 text-[12px]">{it.state === "done" && <Check className="inline h-3.5 w-3.5" />}{it.note}</p>}
          {!it.state && <div className="mt-2.5 flex flex-wrap gap-2">
            {a.kind === "web" && <Button size="sm" onClick={() => set(k, { state: "web" })}><Globe />{a.resume ? (a.resume.secret ? "Open page & type OTP" : "Approve & continue") : "Approve & run on the web"}</Button>}
            {a.kind === "email" && <><Button size="sm" disabled={busy || history !== "ready"} onClick={() => void approve([k], "gmail_send")}><Mail />Approve & send</Button><Button size="sm" variant="outline" disabled={busy || history !== "ready"} onClick={() => void approve([k], "gmail_draft")}>Save as draft</Button></>}
            {a.kind === "decide" && <Button size="sm" variant="outline" onClick={() => set(k, { state: "done", note: "Marked as decided" })}><Check />Mark decided</Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => set(k, { state: "skipped" })}>Skip</Button>
          </div>}
          {it.state === "web" && a.kind === "web" && <MaxWebRun goal={a.text} {...(a.resume ? { resume: a.resume } : {})} onFinish={(note) => set(k, { state: "done", note })} />}
          {it.state === "busy" && <Loader2 className="mt-2 h-4 w-4 animate-spin text-aura" />}
        </div></div>
      </div>;
    })}</div>
    <p className="mt-3 text-[11px] text-muted-foreground">Web Operator still stops before any payment, final submit or OTP so you finish those yourself.</p>
  </section>;
}