/**
 * Where Sky Cloud works, and what it has done. Two places that never stand in for each other:
 * this computer (through the AURA app) and the cloud (rented machines; this computer can be off).
 * Everything shown is read from the real task rows and the providers' own answers: no made-up progress.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Cloud, Laptop, Pause, Play, RotateCw, Square, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/lib/authHeaders";
import { MAX_GOAL_MIN } from "@/lib/maxCore";
import { agentLabel, resumeText, type SkyTaskState } from "@/lib/skycloud/skyAgents";
import { CAPABILITY_LABEL, CLOUD_CAPABILITIES, cloudTaskView, resolveMode, skyMode, type CloudStatus, type CloudTaskState, type CloudTaskView, type SkyMode } from "@/lib/skycloud/skyCloudMode";
import { SKY_APP_VERSION, type SkyAuditLine, type SkyDesktop, type SkyDesktopInfo } from "@/lib/skycloud/skyDesktop";
import { deleteSkyTask, listSkyTasks, type SkyTaskRow } from "@/lib/skycloud/skyHistory";
import type { SkyStepState } from "@/lib/skycloud/skyLedger";
import { at } from "./skyFx";

const TASK_WORD: Record<SkyTaskState | CloudTaskState, string> = {
  idle: "Idle", running: "Running", waiting: "Waiting", paused: "Paused", done: "Done", need_user: "Needs you", stopped: "Stopped", failed: "Failed", interrupted: "Stopped part-way", cancelled: "Stopped",
};
const STEP_WORD: Record<SkyStepState, string> = { requested: "asked", accepted: "accepted", executed: "done, not checked", verified: "checked", failed: "failed", refused: "refused", declined: "not approved", cancelled: "dropped" };
const tone = (s: string) => (s === "done" || s === "verified" ? "good" : s === "running" || s === "waiting" || s === "accepted" || s === "requested" ? "live" : s === "failed" || s === "refused" ? "bad" : "calm");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const maxApi = async (body: Record<string, unknown>) => fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });

function Chip({ state, children }: { state: string; children: string }) {
  return <span className="sx-chip" data-tone={tone(state)}>{children}</span>;
}

function LocalPanel({ desk, info, ready, why }: { desk: SkyDesktop | null; info: SkyDesktopInfo | null; ready: boolean; why: string }) {
  const [tasks, setTasks] = useState<SkyTaskRow[] | null>(null);
  const [open, setOpen] = useState("");
  const [record, setRecord] = useState<SkyAuditLine[] | null>(null);
  const load = useCallback(() => { void listSkyTasks().then(setTasks); }, []);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 8000);
    return () => window.clearInterval(timer);
  }, [load]);
  // A task still marked as going long after its last save was cut short (the app was closed, the power went).
  const shown = (t: SkyTaskRow): SkyTaskState => ((t.status === "running" || t.status === "waiting" || t.status === "paused") && Date.now() - Date.parse(t.updatedAt) > 10 * 60_000 ? "interrupted" : t.status);
  const carryOn = async (t: SkyTaskRow) => { localStorage.setItem("sky.resume", resumeText(t)); await desk?.open(); };
  return (
    <div className="sx-panel">
      <p className="sx-state" data-ready={ready}><i aria-hidden="true" />{ready ? <><b>Ready on this computer.</b> Sky Cloud uses its own pointer and keyboard here, and the AURA app checks every step itself.</> : <><b>Not ready here.</b> {why}</>}</p>
      {info && info.version >= SKY_APP_VERSION && info.consent && <button type="button" className="sp-btn" onClick={() => void desk?.open()}>Open Sky Cloud<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>}
      <h3>What it did on your computer</h3>
      {tasks === null ? <p className="sx-dim" aria-busy="true">Loading your tasks</p> : tasks.length === 0 ? <p className="sx-dim">Nothing yet. Tasks you give Sky Cloud on your computer are listed here with every step.</p> : (
        <ul className="sx-tasks">
          {tasks.map((t) => {
            const state = shown(t), checked = t.steps.filter((s) => s.state === "verified").length;
            return (
              <li key={t.id}>
                <div className="sx-row">
                  <Chip state={state}>{TASK_WORD[state]}</Chip>
                  <button type="button" className="sx-goal" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? "" : t.id)}>{t.goal}</button>
                  <span className="sx-meta">{when(t.startedAt)}</span>
                </div>
                <p className="sx-sub">
                  {t.steps.length} step{t.steps.length === 1 ? "" : "s"}, {checked} checked
                  {state === "done" && <> · {t.checked === "reviewer" ? "result checked by the reviewer" : t.checked === "self" ? "result checked by Sky Cloud" : "result not checked"}</>}
                  {t.summary && <> · {t.summary}</>}
                </p>
                {open === t.id && (
                  <>
                    <ol className="sx-steps">
                      {t.steps.map((s) => <li key={s.n}><span>{agentLabel(s.agent)}</span><b>{s.text}</b><Chip state={s.state}>{STEP_WORD[s.state]}</Chip>{s.note && <em>{s.note}</em>}</li>)}
                    </ol>
                    <div className="sx-acts">
                      {ready && state !== "done" && state !== "running" && <button type="button" className="sp-btn sp-btn-line" onClick={() => void carryOn(t)}><Play className="h-3.5 w-3.5" aria-hidden="true" />Carry on</button>}
                      <button type="button" className="sp-btn sp-btn-line" onClick={() => void deleteSkyTask(t.id).then(load)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {desk?.audit && (
        <div className="sx-record">
          <button type="button" className="sp-btn sp-btn-line" onClick={() => void desk.audit?.().then((lines) => setRecord(record ? null : lines.slice().reverse()))}>{record ? "Hide this computer's own record" : "Show this computer's own record"}</button>
          {record && (record.length === 0 ? <p className="sx-dim">The AURA app has not recorded any step yet.</p> : (
            <ol className="sx-steps">
              {record.slice(0, 40).map((l, i) => <li key={`${l.at}${i}`}><span>{when(l.at)}</span><b>{[l.type, l.op, l.on, l.cmd, l.path, l.app, l.site, l.keys].filter(Boolean).join(" · ")}</b><Chip state={l.outcome === "done" || l.outcome === "approved" ? "done" : l.outcome === "failed" || l.outcome === "refused" ? "failed" : "calm"}>{l.outcome}</Chip>{l.note && <em>{l.note}</em>}</li>)}
            </ol>
          ))}
        </div>
      )}
    </div>
  );
}

function CloudPanel() {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [tasks, setTasks] = useState<CloudTaskView[] | null>(null);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ticking = useRef(false);

  const check = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch("/api/sky-cloud", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: "{}" });
      if (!r.ok) throw new Error(String(r.status));
      setStatus((await r.json()) as CloudStatus);
    } catch { setStatus(null); setFailed(true); }
  }, []);
  const load = useCallback(async () => {
    const { data } = await supabase.from("max_tasks").select("id,goal,status,plan,error,lease_until,created_at").order("created_at", { ascending: false }).order("id").limit(6);
    if (data) setTasks(data.map((t) => cloudTaskView(t)));
  }, []);
  useEffect(() => { void check(); void load(); }, [check, load]);

  // While a task is going, read it again every few seconds and give it a push, as the task page does;
  // with this page closed the schedule keeps it moving.
  const live = tasks?.find((t) => t.state === "running" || t.state === "waiting")?.id ?? null;
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      void load();
      if (ticking.current) return;
      ticking.current = true;
      void maxApi({ action: "tick", id: live }).catch(() => undefined).finally(() => { ticking.current = false; });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [live, load]);

  const start = async (e: FormEvent) => {
    e.preventDefault();
    const text = goal.trim();
    if (text.length < MAX_GOAL_MIN || busy) return;
    setBusy(true); setError("");
    try {
      const r = await maxApi({ action: "create", goal: text });
      const j = (await r.json().catch(() => ({}))) as { error?: string; needApps?: string[] };
      if (!r.ok) { setError(j.needApps?.length ? "This task needs one of your Google apps connected first. Connect it on the MAX page, then start it again." : j.error || "The task could not be started."); return; }
      setGoal("");
      await load();
    } catch { setError("The task could not be started. Check your connection and try again."); } finally { setBusy(false); }
  };
  const change = async (action: "pause" | "resume" | "cancel", id: string) => { await maxApi({ action, id }).catch(() => undefined); await load(); };

  return (
    <div className="sx-panel">
      {failed ? <p className="sx-state" data-ready="false"><i aria-hidden="true" /><b>Cloud mode could not be checked.</b> Try again in a moment.</p>
        : !status ? <p className="sx-dim" aria-busy="true">Checking what the cloud can do right now</p>
        : <p className="sx-state" data-ready={status.ready}><i aria-hidden="true" />{status.line}</p>}
      {status && (
        <>
          <ul className="sx-caps">
            {CLOUD_CAPABILITIES.map((c) => { const s = status.capabilities[c]; return <li key={c} data-ready={s.ready} title={s.why}>{s.ready ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}<b>{CAPABILITY_LABEL[c]}</b><span>{s.ready ? s.why : s.why}</span></li>; })}
          </ul>
          <button type="button" className="sx-again" onClick={() => void check()}><RotateCw className="h-3.5 w-3.5" aria-hidden="true" />Check again</button>
        </>
      )}
      <form className="sx-form" onSubmit={(e) => void start(e)}>
        <label htmlFor="sx-goal">Give the cloud a job</label>
        <textarea id="sx-goal" rows={3} maxLength={2000} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Compare the three best laptops under ₹60,000 and make a table with prices and sources" />
        <div className="sx-acts">
          <button type="submit" className="sp-btn" disabled={!status?.ready || busy || goal.trim().length < MAX_GOAL_MIN}>{busy ? "Starting" : "Start in the cloud"}</button>
          <span className="sx-dim">It runs on rented machines, never on your computer. If the cloud is not ready, nothing is started anywhere else.</span>
        </div>
        {error && <p className="sp-warn" role="alert">{error}</p>}
      </form>
      <h3>Cloud tasks</h3>
      {tasks === null ? <p className="sx-dim" aria-busy="true">Loading your cloud tasks</p> : tasks.length === 0 ? <p className="sx-dim">No cloud tasks yet.</p> : (
        <ul className="sx-tasks">
          {tasks.map((t) => (
            <li key={t.id}>
              <div className="sx-row">
                <Chip state={t.state}>{TASK_WORD[t.state]}</Chip>
                <span className="sx-goal">{t.goal}</span>
                <span className="sx-meta">{when(t.createdAt)}</span>
              </div>
              <p className="sx-sub">
                {t.total > 0 ? `${t.done} of ${t.total} steps finished` : t.state === "waiting" || t.state === "running" ? "Planning the work" : t.state === "paused" ? "Paused before the steps were planned" : "No steps were planned"}
                {t.agent && t.total > 0 && <> · <b>{t.agent}</b>: {t.doing}</>}
                {t.state === "done" && <> · {t.reviewed ? "checked by the reviewer" : "the reviewer could not check it"}</>}
                {t.error && <> · {t.error}</>}
              </p>
              <div className="sx-acts">
                {(t.state === "running" || t.state === "waiting") && <button type="button" className="sp-btn sp-btn-line" onClick={() => void change("pause", t.id)}><Pause className="h-3.5 w-3.5" aria-hidden="true" />Pause</button>}
                {t.state === "paused" && <button type="button" className="sp-btn sp-btn-line" onClick={() => void change("resume", t.id)}><Play className="h-3.5 w-3.5" aria-hidden="true" />Resume</button>}
                {(t.state === "running" || t.state === "waiting" || t.state === "paused") && <button type="button" className="sp-btn sp-btn-line" onClick={() => void change("cancel", t.id)}><Square className="h-3 w-3" aria-hidden="true" />Stop</button>}
                <Link to="/max" className="sp-btn sp-btn-line">Open in MAX<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SkyControl({ signedIn, desk, info }: { signedIn: boolean | null; desk: SkyDesktop | null; info: SkyDesktopInfo | null }) {
  const [mode, setMode] = useState<SkyMode>("local");
  useEffect(() => { setMode(skyMode(localStorage.getItem("sky.mode"))); }, []);
  const pick = (m: SkyMode) => { setMode(m); localStorage.setItem("sky.mode", m); };
  const localWhy = !info ? "It works in the AURA app on your computer. Open this page there, or get the app."
    : info.version < SKY_APP_VERSION ? "This AURA app is too old to click and type. Install the new one."
    : !info.canAct ? "Clicking and typing works on Windows for now. On this computer it points and explains."
    : !info.consent ? "Turn Sky Cloud on at the top of this page first." : "";
  // The chosen place is the only place: when it is not ready that is said, and the other one is not used instead.
  const local = resolveMode("local", { local: { ready: !localWhy, why: localWhy }, cloud: { ready: false, why: "" } });
  return (
    <section className="sp-sect sp-in" aria-labelledby="sx-where">
      <p className="sp-over">Two places to work</p>
      <h2 id="sx-where">Your computer, <em>or the cloud.</em></h2>
      <div className="sp-seg sx-two" role="radiogroup" aria-label="Where Sky Cloud works" style={at(mode === "cloud" ? 1 : 0, "--at")}>
        <button type="button" role="radio" aria-checked={mode === "local"} onClick={() => pick("local")}><Laptop className="h-4 w-4" aria-hidden="true" />This computer</button>
        <button type="button" role="radio" aria-checked={mode === "cloud"} onClick={() => pick("cloud")}><Cloud className="h-4 w-4" aria-hidden="true" />Cloud</button>
      </div>
      <p className="sx-lede">{mode === "local"
        ? "Sky Cloud works on the screen in front of you: your apps, your files, your windows. Your computer has to be on."
        : "Sky Cloud's agents plan, search the web, write and run code and check the result on rented machines. Close this page or switch your computer off: the job goes on."}</p>
      {signedIn === false ? <div className="sx-panel"><p className="sx-state" data-ready="false"><i aria-hidden="true" /><b>Sign in to AURA first.</b> Tasks and their history belong to your account.</p><Link to="/" className="sp-btn">Go to sign in</Link></div>
        : signedIn === null ? <div className="sx-panel"><p className="sx-dim" aria-busy="true">Loading</p></div>
        : mode === "local" ? <LocalPanel desk={desk} info={info} ready={local.ready} why={local.why} /> : <CloudPanel />}
    </section>
  );
}
