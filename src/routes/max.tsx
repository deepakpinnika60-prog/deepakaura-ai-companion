import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, Briefcase, Cpu, FlaskConical, Layers, LayoutGrid, Mail, CalendarDays, FolderSearch, Search, Pause, Play, ArrowLeft, ArrowUp, History, BarChart3, Blocks, Share2, Check, ChevronDown, Copy, CornerDownRight, Download, FileText, Globe, ListChecks, Loader2, Navigation, Paperclip, PenLine, Plus, Repeat, ShieldCheck, Sparkles, Square, Terminal, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/lib/authHeaders";
import { Button } from "@/components/ui/button";
import { AuraMaxBrand } from "@/components/AuraMaxBrand";
import { MaxIdeaArtwork } from "@/components/MaxIdeaArtwork";
import { RichAnswer } from "@/components/RichAnswer";
import { FactCheckCard, SourceCards } from "@/components/MaxSources";
import { GoogleApps, SendTo } from "@/components/MaxExtras";
import { MaxSelfPanel } from "@/components/MaxSelfPanel";
import { MaxProcess } from "@/components/ChatProcess";
import { AuraUpgradeModal } from "@/components/AuraUpgradeModal";
import { shareUrl } from "@/lib/siteUrl";
import { maxPhases } from "@/lib/maxPhases";
import { ApprovalQueue, EmployeeBanner, EmployeeDesk } from "@/components/MaxEmployees";
import { employeeLabel, employeeOf, splitHandoffs } from "@/lib/maxEmployees";
import { mdTables, tablesCsv } from "@/lib/maxTables";
import { evaluateTasks, factCheck, isActive, isPaused, modeOf, ROLE_LABEL, mdToDoc, sourceLinks, MAX_GOAL_MIN, MAX_INPUT_BYTES, MAX_INPUTS, type MaxArtifact, type MaxInput, type MaxLog, type MaxNote, type MaxRole, type MaxStep } from "@/lib/maxCore";

export const Route = createFileRoute("/max")({
  head: () => ({
    meta: [
      { title: "MAX by Neuron — your AI worker" },
      { name: "description", content: "Give MAX a task. It plans, searches the web, runs real code on its own cloud computer, makes charts and files, and writes the result in the background." },
      { property: "og:title", content: "MAX by Neuron — your AI worker" },
      { property: "og:description", content: "Autonomous background tasks with live progress and a finished report." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "icon", type: "image/png", href: "/max-favicon.png" }],
  }),
  component: MaxPage,
});

type Task = { id: string; goal: string; status: string; plan: MaxStep[]; log: MaxLog[]; result: string | null; error: string | null; created_at: string; updated_at: string; parent_id: string | null; artifacts: MaxArtifact[]; notes: MaxNote[]; inputs: MaxInput[]; suggestions: string[]; repeat: "daily" | "weekly" | null; next_run_at: string | null; share_id: string | null; lease_until?: string | null };

/** What MAX is doing, in plain words (the internal roles stay behind the scenes). */
const ACTION: Record<MaxRole, { label: string; Icon: typeof Globe }> = {
  lead: { label: "Planning", Icon: ListChecks },
  researcher: { label: "Searching the web", Icon: Globe },
  app: { label: "Reading your app", Icon: Blocks },
  analyst: { label: "Analysing", Icon: BarChart3 },
  coder: { label: "Running code on MAX's computer", Icon: Terminal },
  writer: { label: "Writing", Icon: PenLine },
  reviewer: { label: "Checking facts", Icon: ShieldCheck },
};
const IDEAS = [
  { t: "Inbox brief", g: "Check my unread emails from the last 2 days, summarize what matters and draft replies for the important ones" },
  { t: "My day", g: "What's on my calendar this week? Find clashes and suggest free slots for focused work" },
  { t: "Drive finder", g: "Search my Google Drive for my latest documents and give me a summary of each" },
  { t: "Morning brief", g: "Give me my morning brief: today's calendar events, urgent unread emails, and what I should follow up on after each meeting. Draft follow-up emails for meetings that already ended." },
  { t: "Price check", g: "Find the current best price for the product I name across Amazon, Flipkart and official stores in India, with links, and tell me if it's a good time to buy" },
  { t: "Deep compare", g: "Do a deep comparison of the options I name: research each from several sources, cross-check numbers, show a comparison table and give a clear winner with reasons, plus a Word report and chart" },
  { t: "Executive report", g: "Research the topic I name and create a polished executive report: Word document with summary, sections and tables, plus charts and an Excel sheet of the key numbers" },
  { t: "Phone deal hunt", g: "Compare the best 5G phones under ₹25,000 this month and recommend one" },
  { t: "Trip plan", g: "Plan a 3-day Hyderabad to Goa trip on a student budget with costs" },
  { t: "Market brief", g: "Research the top 5 AI tools for teachers and write a short guide" },
  { t: "Budget + chart", g: "Make a monthly budget for a ₹35,000 salary in Hyderabad with a pie chart and an Excel sheet" },
  { t: "Data compare", g: "Compare petrol vs EV running cost for 1,200 km a month over 5 years, with a chart" },
  { t: "Simulation Lab", g: "[Simulate] Should I open a small cafe in Hyderabad or start a cloud kitchen with ₹8 lakh? Simulate both with risks and pick one" },
  { t: "Agent Swarm", g: "[Swarm] Build a full launch plan for a Telugu edtech app: market, pricing, marketing, tech and finance agents working together" },
  { t: "Project Brain", g: "[Project: My App] Remember this project: goals, features and decisions so far are — " },
  { t: "Engineer", g: "[Engineer] Build and test a Python expense tracker with categories, monthly totals and CSV export" },
  { t: "Adversarial Review", g: "[Verify] Is it true that electric scooters are cheaper than petrol scooters over 5 years in India? Challenge every claim" },
  { t: "Desktop Workflow", g: "[Desktop] Collect this month's expense mails from my Gmail, build an Excel summary with a pie chart, export a PDF report and draft an email to my accountant with it" },
  { t: "Data Intelligence", g: "[Data] Analyse my attached sales file: find patterns, anomalies, forecast next 3 months, cluster customers and build an interactive dashboard" },
  { t: "Weekend weather", g: "Hyderabad lo ee weekend weather ela untundi, outdoor plan suggestions ivvu" },
];

const GROUPS = [
  { name: "DIGITAL EMPLOYEES", Icon: Briefcase, items: [] as string[] },
  { name: "DEEP RESEARCH", Icon: Globe, items: ["Deep compare", "Executive report", "Market brief", "Trip plan"] },
  { name: "MONEY & NUMBERS", Icon: BarChart3, items: ["Price check", "Phone deal hunt", "Budget + chart", "Data compare"] },
  { name: "YOUR APPS", Icon: Mail, items: ["Morning brief", "Inbox brief", "My day", "Drive finder"] },
  { name: "ADVANCED MODES", Icon: Sparkles, items: ["Simulation Lab", "Agent Swarm", "Project Brain", "Engineer", "Adversarial Review", "Data Intelligence"] },
];

/** Plain names and one-line explanations for each ready-made job group. */
const GROUP_INFO: Record<string, { label: string; desc: string }> = {
  "DIGITAL EMPLOYEES": { label: "Digital employees", desc: "Give a whole job to a trained role — it follows a fixed checklist, double-checks every figure and asks before anything leaves AURA." },
  "DEEP RESEARCH": { label: "Research & reports", desc: "MAX reads many websites, compares them and writes a report with tables, charts and files." },
  "MONEY & NUMBERS": { label: "Money & numbers", desc: "Prices, budgets and calculations — worked out with real code, with a chart and a spreadsheet." },
  "YOUR APPS": { label: "Email & calendar", desc: "MAX reads your connected Gmail, Calendar and Drive. It never sends or changes anything without your OK." },
  "ADVANCED MODES": { label: "Expert modes", desc: "Special ways of working: simulate options, a team of agents, build code, or challenge every claim." },
};

const IDEA_SUBTITLE: Record<string, string> = {
  "Inbox brief": "Important emails & draft replies", "My day": "Meetings, clashes & focus time", "Drive finder": "Find the documents that matter", "Morning brief": "Today's priorities, all in one place",
  "Price check": "Compare stores & current prices", "Deep compare": "Evidence, trade-offs & a clear verdict", "Executive report": "A researched report with charts", "Phone deal hunt": "The best phones for your budget", "Trip plan": "An itinerary with a realistic budget", "Market brief": "Research a market or industry", "Budget + chart": "A monthly plan with a spreadsheet", "Data compare": "Put the numbers side by side",
  "Simulation Lab": "Scenarios, uncertainty & risk", "Agent Swarm": "Explore a problem from every angle", "Project Brain": "Continue with your project context", "Engineer": "Build, run & check real code", "Adversarial Review": "Challenge claims & examine evidence", "Data Intelligence": "Patterns, anomalies & forecasts",
};

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`;
};
const statusWord = (s: string) => (s === "queued" ? "Starting" : s === "running" ? "Working" : s === "done" ? "Done" : s === "cancelled" ? "Stopped" : "Couldn't finish");

async function api(body: object) {
  return fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
}

function MaxPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [goal, setGoal] = useState("");
  const [sending, setSending] = useState(false);
  // Why the Ultra popup is open (free daily MAX tasks used up, or the user tapped Upgrade).
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [ultra, setUltra] = useState(true);
  useEffect(() => {
    void supabase.from("aura_subscriptions").select("id").eq("status", "active").in("plan", ["ultra", "flash"])
      .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle().then(({ data }) => setUltra(!!data));
  }, []);
  const [need, setNeed] = useState<string[]>([]);
  const [files, setFiles] = useState<MaxInput[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [, setNow] = useState(0);
  const ticking = useRef(false);
  const seen = useRef(new Map<string, string>());
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [filter, setFilter] = useState<"all" | "running" | "done" | "repeat">("all");
  const [wide, setWide] = useState(false);
  const [showList, setShowList] = useState(false);
  const [view, setView] = useState<"workspace" | "activity">("workspace");
  const [group, setGroup] = useState("DIGITAL EMPLOYEES");
  const [taskSearch, setTaskSearch] = useState("");
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches); on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const load = useCallback(async () => {
    const { data } = await supabase.from("max_tasks").select("id,goal,status,plan,log,result,error,created_at,updated_at,parent_id,artifacts,notes,inputs,suggestions,repeat,next_run_at,share_id,lease_until")
      .order("created_at", { ascending: false }).limit(40);
    const next = (data as unknown as Task[]) ?? [];
    // Tell the user when a task they watched start finishes while the page is open.
    for (const t of next) {
      const was = seen.current.get(t.id);
      if (was && isActive(was) && t.status === "done") {
        toast.success(`MAX finished: ${employeeLabel(t.goal).slice(0, 60)}`);
        // Phone alert when AURA is in the background (only if the user allowed notifications).
        try { if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("MAX finished your task", { body: employeeLabel(t.goal).slice(0, 120), tag: t.id }); } catch { /* not supported */ }
      }
      seen.current.set(t.id, t.status);
    }
    setTasks(next);
  }, []);

  // Opened from a "MAX finished" notification: show that task.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("task");
    if (id && /^[0-9a-f-]{36}$/.test(id)) setSel(id);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSignedIn(!!data.session); if (data.session) load(); });
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [load]);

  const current = tasks.find((t) => t.id === sel) ?? null;
  // While open, help the visible (or newest) running task along; background runners cover the rest.
  const driveId = (current && isActive(current.status) ? current.id : tasks.find((t) => isActive(t.status))?.id) ?? null;
  useEffect(() => {
    if (!driveId) return;
    let stop = false;
    const tick = async () => {
      if (stop || ticking.current) return;
      ticking.current = true;
      try { await api({ action: "tick", id: driveId }); } catch { /* background continues */ } finally { ticking.current = false; }
      if (!stop) load();
    };
    tick();
    const poll = setInterval(() => { load(); tick(); }, 2000);
    return () => { stop = true; clearInterval(poll); };
  }, [driveId, load]);

  useEffect(() => {
    const el = inputRef.current; if (!el) return;
    el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [goal]);

  const steering = !!current && isActive(current.status);
  async function send() {
    const g = goal.trim();
    if (g.length < (steering ? 2 : MAX_GOAL_MIN)) { toast.error("Tell MAX a little more about the task."); return; }
    setSending(true);
    try {
      if (steering && current) {
        // Change direction while MAX is still working — later steps follow it.
        const r = await api({ action: "steer", id: current.id, text: g });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { toast.error(j.error ?? "Couldn't send that to MAX."); return; }
        setGoal(""); toast.success("MAX got it — adjusting the next steps."); await load(); return;
      }
      // Ask once, right when the first task starts (like Muse/Dots): phone app → system notifications, browser → page alerts.
      try {
        const push = await import("@/lib/maxPush");
        if (await push.pushSupported()) { if ((await push.pushState()) === "off") void push.enablePush(); }
        else if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
      } catch { /* not supported */ }
      const r = await api({ action: "create", goal: g, ...(current ? { parentId: current.id } : {}), ...(files.length ? { inputs: files } : {}) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409 && Array.isArray(j.needApps)) { setNeed(j.needApps); return; }
      if (r.status === 429 || r.status === 403) { setUpgrade(j.error ?? "MAX's free tasks for today are used up."); return; }
      if (!r.ok) { toast.error(j.error ?? "Couldn't start MAX."); return; }
      setNeed([]); setGoal(""); setFiles([]); setSel(j.task.id);
      await load();
    } finally { setSending(false); }
  }
  async function attach(list: FileList | null) {
    if (!list?.length) return;
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id; if (!uid) return;
    setUploading(true);
    try {
      for (const f of Array.from(list).slice(0, MAX_INPUTS - files.length)) {
        if (f.size > MAX_INPUT_BYTES) { toast.error(`${f.name} is bigger than 10 MB.`); continue; }
        const name = f.name.replace(/[^\w .\-]+/g, "_").replace(/^[^\w]+/, "").slice(-80) || "file.txt";
        const path = `${uid}/inputs/${crypto.randomUUID()}-${name}`;
        const { error } = await supabase.storage.from("max-artifacts").upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (error) { toast.error(`Couldn't attach ${f.name}.`); continue; }
        setFiles((x) => [...x, { name, path, mime: f.type || "application/octet-stream", size: f.size }]);
      }
    } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }
  async function setRepeat(id: string, repeat: "daily" | "weekly" | null) {
    const r = await api({ action: "repeat", id, repeat });
    if (r.ok) { toast.success(repeat ? `MAX will redo this ${repeat} and tell you what changed.` : "Repeat turned off."); load(); }
    else toast.error("Couldn't change the repeat.");
  }
  async function shareLink(t: Task): Promise<string | null> {
    let shareId = t.share_id;
    if (!shareId) {
      const r = await api({ action: "share", id: t.id, on: true });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.shareId) { toast.error(j.error ?? "Couldn't make a share link."); return null; }
      shareId = j.shareId as string; load();
    }
    return shareUrl(`/max/share/${shareId}`);
  }
  async function share(t: Task) {
    const url = await shareLink(t); if (!url) return;
    try {
      if (navigator.share && !wide) await navigator.share({ title: "MAX result", text: employeeLabel(t.goal).slice(0, 100), url });
      else { await navigator.clipboard.writeText(url); toast.success("Share link copied — anyone with it can read this result."); }
    } catch { /* closed the share sheet */ }
  }
  async function stop(id: string) { await api({ action: "cancel", id }); load(); }
  async function remove(id: string) {
    const files = tasks.find((x) => x.id === id)?.artifacts ?? [];
    if (files.length) await supabase.storage.from("max-artifacts").remove(files.map((f) => f.path));
    await supabase.from("max_tasks").delete().eq("id", id);
    setTasks((t) => t.filter((x) => x.id !== id)); if (sel === id) setSel(null);
  }

  const composer = (
    <div>
    {need.length > 0 && (
      <div className="mb-2 rounded-2xl border border-aura/50 bg-aura/10 p-3">
        <p className="text-[13px]">This task needs your {need.map((n) => n === "google_mail" ? "Gmail" : n === "google_calendar" ? "Google Calendar" : "Google Drive").join(" & ")}. Connect once — MAX reads it, and asks you before sending or creating anything.</p>
        <GoogleApps only={need} onConnected={(left) => { setNeed(left); if (!left.length) { toast.success("Connected — starting your task."); void send(); } }} />
      </div>
    )}
    <div className="max-composer rounded-lg border border-border bg-card p-3 focus-within:border-aura/50">
      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-2 pt-1">
          {files.map((f) => (
            <span key={f.path} className="flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-2.5 pr-1 text-[11px]">
              <FileText className="h-3 w-3 text-aura" /><span className="max-w-[140px] truncate">{f.name}</span>
              <Button variant="ghost" type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y.path !== f.path))} className="rounded-full p-0.5 hover:bg-muted"><X className="h-3 w-3" /></Button>
            </span>
          ))}
        </div>
      )}
      <textarea ref={inputRef} value={goal} onChange={(e) => setGoal(e.target.value)} rows={1} maxLength={2000}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); send(); } }}
        placeholder={steering ? "Change direction or add details…" : current ? "Ask a follow-up…" : "What would you like to get done?"} aria-label="Task for MAX"
        className="block max-h-[180px] w-full resize-none bg-transparent px-3 py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground" />
      <div className="flex items-center gap-1 px-1 pb-1">
        {!steering && (
          <>
            <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => attach(e.target.files)}
              accept=".csv,.xlsx,.xls,.json,.txt,.md,.pdf,.docx,.pptx,.png,.jpg,.jpeg" />
            <Button variant="ghost" type="button" onClick={() => fileRef.current?.click()} disabled={uploading || files.length >= MAX_INPUTS} aria-label="Attach files"
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted/50 hover:text-foreground disabled:opacity-40">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            </Button>
          </>
        )}
        <span className="min-w-0 flex-1 truncate px-1 text-[11px] text-muted-foreground">{steering ? "New instruction" : current ? "Follow-up" : goal.length > 1500 ? <span className="text-aura">{goal.length} / 2000</span> : <span className="flex items-center gap-1.5"><Sparkles className="h-3 w-3 text-aura" />MAX <span className="mx-1 text-border">/</span> Ultra<span className="ml-2 hidden text-[10px] text-muted-foreground/70 lg:inline">· Enter to start</span></span>}</span>
        <Button variant="ghost" type="button" onClick={send} disabled={sending || uploading || goal.trim().length < (steering ? 2 : MAX_GOAL_MIN)} aria-label={steering ? "Send instruction" : "Start task"}
          className="max-send flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground transition disabled:opacity-40">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : steering ? <Navigation className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
        </Button>
      </div>
    </div>
    </div>
  );

  const shown = tasks.filter((t) => t.goal.toLowerCase().includes(taskSearch.toLowerCase())).filter((t) => filter === "all" || (filter === "running" ? isActive(t.status) : filter === "done" ? t.status === "done" : !!t.repeat));
  const list = (
    <div className="space-y-1">
      {tasks.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-1 pb-1.5 [scrollbar-width:none]">
          {([["all", "All"], ["running", "Working"], ["done", "Done"], ["repeat", "Repeats"]] as const).map(([k, l]) => (
            <Button variant="ghost" key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] transition ${filter === k ? "border-aura bg-aura/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
              {l}{k === "running" && tasks.some((t) => isActive(t.status)) ? ` · ${tasks.filter((t) => isActive(t.status)).length}` : ""}
            </Button>
          ))}
        </div>
      )}
      {shown.length === 0 && <p className="px-3 py-6 text-center text-xs text-muted-foreground">{tasks.length ? "Nothing here" : "No tasks yet"}</p>}
      {shown.map((t) => (
        <Button variant="ghost" key={t.id} type="button" onClick={() => { setSel(t.id); setShowList(false); }}
          className={`flex h-auto w-full items-start gap-2.5 whitespace-normal rounded-lg px-3 py-2.5 text-left transition hover:bg-muted/40 ${sel === t.id ? "bg-muted/50" : ""}`}>
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isActive(t.status) ? "animate-pulse bg-aura" : t.status === "done" ? "bg-primary" : "bg-muted-foreground/50"}`} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[13px] leading-snug text-foreground">{employeeLabel(t.goal)}</span>
            <span className="text-[11px] text-muted-foreground">{t.repeat ? <Repeat className="mr-1 inline h-3 w-3 text-aura" /> : null}{t.parent_id ? "Follow-up · " : ""}{statusWord(t.status)} · {ago(t.created_at)}{t.artifacts?.length ? ` · ${t.artifacts.length} file${t.artifacts.length > 1 ? "s" : ""}` : ""}{t.share_id ? " · shared" : ""}</span>
            {isActive(t.status) && t.plan?.length > 0 && (
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-aura transition-all" style={{ width: `${Math.max(8, (t.plan.filter((s) => s.status !== "pending").length / t.plan.length) * 100)}%` }} /></span>
            )}
          </span>
        </Button>
      ))}
    </div>
  );

  if (signedIn === false) {
    return (
      <div className="max-workspace flex min-h-dvh flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground">
        <AuraMaxBrand size={160} />
        <h1 className="font-serif text-4xl">MAX</h1>
        <p className="text-xs tracking-widest text-muted-foreground">by Neuron</p>
        <p className="text-sm text-muted-foreground">Sign in to AURA to give MAX tasks.</p>
        <Link to="/" className="rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground">Go to AURA</Link>
      </div>
    );
  }

  const newTask = () => { setSel(null); setView("workspace"); setShowList(false); setTimeout(() => inputRef.current?.focus(), 0); };
  const pickIdea = (g: string) => { setGoal(g); inputRef.current?.focus(); inputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); };
  const openTask = (id: string) => { setSel(id); setShowList(false); };
  const rail = <>
    <div className="max-rail-brand flex h-20 items-center gap-2 px-4">
      <Button asChild variant="ghost" size="icon" title="Back to AURA"><Link to="/" aria-label="Back to AURA"><ArrowLeft /></Link></Button>
      <AuraMaxBrand size={40} />
      <span className="min-w-0"><span className="block font-serif text-2xl">MAX</span><span className="block text-[10px] text-muted-foreground">by Neuron</span></span>
      {showList && <Button variant="ghost" size="icon" className="ml-auto lg:hidden" aria-label="Close recent tasks" onClick={() => setShowList(false)}><X /></Button>}
    </div>
    <div className="space-y-1 px-4">
      <Button variant="outline" onClick={newTask} className="max-new-task mb-5 w-full justify-between"><span>New task</span><Plus /></Button>
      <Button variant="ghost" aria-pressed={view === "workspace" && !current} className={`w-full justify-start ${view === "workspace" && !current ? "bg-muted" : "text-muted-foreground"}`} onClick={() => {setSel(null); setView("workspace"); setShowList(false);}}><LayoutGrid />Workspace</Button>
      <Button variant="ghost" aria-pressed={view === "activity" && !current} className={`w-full justify-start ${view === "activity" && !current ? "bg-muted" : "text-muted-foreground"}`} onClick={() => {setSel(null); setView("activity"); setShowList(false);}}><Activity />Activity<span className="ml-auto text-xs">{tasks.filter(t => isActive(t.status)).length || ""}</span></Button>
    </div>
    <div className="mt-7 flex items-center justify-between px-5"><span className="max-label">Recent tasks</span><History className="h-3.5 w-3.5 text-muted-foreground" /></div>
    <label className="mx-4 mb-3 mt-3 flex items-center gap-2 border-b border-border px-1 pb-2"><Search className="h-3.5 w-3.5 text-muted-foreground" /><input value={taskSearch} onChange={e => setTaskSearch(e.target.value)} aria-label="Search tasks" placeholder="Search tasks" className="min-w-0 w-full bg-transparent text-xs outline-none" /></label>
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">{list}</div>
    {ultra
      ? <div className="flex items-center gap-3 border-t border-border px-5 py-5 text-xs"><span className="flex h-8 w-8 items-center justify-center rounded-lg border border-aura/30 text-aura"><Sparkles className="h-4 w-4" /></span><div><span className="block font-medium">AURA Ultra</span><span className="mt-1 block text-[10px] text-muted-foreground">Personal workspace</span></div></div>
      : <button type="button" onClick={() => setUpgrade("")} className="m-3 rounded-xl border border-aura/35 bg-gradient-to-br from-aura/20 via-aura/5 to-transparent p-3 text-left text-xs transition hover:border-aura"><span className="flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-aura" />Get AURA Ultra</span><span className="mt-1 block text-[11px] text-muted-foreground">Unlimited tasks, Web Operator and more.</span></button>}
  </>;
  return (
    <div className="max-workspace flex h-dvh overflow-hidden bg-background text-foreground">
      <AuraUpgradeModal open={upgrade !== null} initial="AURA Ultra" reason={upgrade || undefined} onOpenChange={(v) => { if (!v) setUpgrade(null); }} />
      <aside className="max-sidebar hidden w-[232px] shrink-0 flex-col border-r border-border bg-max-rail lg:flex">{rail}</aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="max-topbar flex h-16 shrink-0 items-center gap-3 border-b border-border px-4 sm:px-7">
          <Button variant="ghost" size="icon" aria-label="Recent tasks" title="Recent tasks" className="lg:hidden" onClick={() => setShowList(true)}><History /></Button>
          <span className="flex items-center gap-2 lg:hidden"><AuraMaxBrand size={32} /><span className="font-serif text-xl">MAX</span></span>
          <span className="hidden items-center gap-3 text-xs text-muted-foreground sm:flex"><span className="text-foreground">MAX</span><span className="text-border">/</span> {current ? "Task" : view === "activity" ? "Activity" : "Workspace"}</span>
          <div className="ml-auto flex items-center gap-2">
            {!current && <Button variant="ghost" size="icon" title={view === "activity" ? "Workspace" : "Activity"} aria-label={view === "activity" ? "Workspace" : "Activity"} onClick={() => setView(v => v === "activity" ? "workspace" : "activity")}><Activity /></Button>}
            {current && isActive(current.status) && <Button variant="outline" size="sm" onClick={() => stop(current.id)}><Square />Stop</Button>}
            {current && !isActive(current.status) && <>
              {current.status === "done" && <Button variant="outline" size="sm" onClick={() => share(current)}><Share2 />{current.share_id ? "Shared" : "Share"}</Button>}
              <Button variant="ghost" size="icon" title="Delete task" aria-label="Delete task" onClick={() => remove(current.id)}><Trash2 /></Button>
            </>}
            <Button variant="ghost" size="icon" aria-label="New task" title="New task" onClick={newTask}><Plus /></Button>
          </div>
        </header>
        <div className="max-scroll min-h-0 flex-1 overflow-y-auto">
          {current ? <Thread task={current} parent={tasks.find(t => t.id === current.parent_id) ?? null} onOpen={openTask}
            onSuggest={pickIdea} onRepeat={setRepeat} onLink={() => shareLink(current)} /> : view === "activity" ? (
              <div className="max-activity mx-auto max-w-5xl px-5 py-8 sm:px-10">
                <span className="max-label text-aura">MAX / ACTIVITY</span><h1 className="mb-6 mt-3 font-serif text-5xl">A clear view of your work.</h1>
                <div className="max-activity-stats grid grid-cols-3 border-y border-border py-5">{[["Working", tasks.filter(t => isActive(t.status)).length], ["Completed", tasks.filter(t => t.status === "done").length], ["Files created", tasks.reduce((n,t) => n + (t.artifacts?.length ?? 0), 0)]].map(([label, count]) => <div key={label} className="border-r border-border px-4 last:border-0"><span className="block font-serif text-4xl">{count}</span><span className="max-label mt-2 block">{label}</span></div>)}</div>
                <MissionControl tasks={tasks} onOpen={openTask} act={async (action, id, text) => {
                  const r = await api(text ? { action, id, text } : { action, id });
                  if (!r.ok) toast.error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't do that.");
                  else toast.success(action === "pause" ? "Paused." : action === "resume" ? "Resumed." : action === "cancel" ? "Stopped." : "MAX got the new direction.");
                  await load();
                }} />
                <MaxSelfPanel onStart={(g) => { setView("workspace"); setTimeout(() => pickIdea(g), 50); }} />
                <div className="mt-8 border-t border-border pt-5"><h2 className="mb-4 font-serif text-2xl">All tasks</h2>{list}</div>
              </div>
          ) : (
            <div className="max-desk mx-auto w-full max-w-5xl px-5 pb-12 pt-8 sm:px-10 lg:pt-12">
              <section aria-labelledby="max-ask" className="max-hero mx-auto max-w-3xl text-center">
                <div className="mb-5 flex justify-center"><AuraMaxBrand size={112} /></div>
                <span className="max-label inline-flex items-center gap-2 text-aura"><span className="h-1.5 w-1.5 rounded-full bg-aura" />MAX · YOUR AI WORKER</span>
                <h1 id="max-ask" className="max-hero-title mt-4 font-serif">What should MAX get done for you?</h1>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">Describe the job in your own words. MAX plans it, does the work in the background and brings you the finished result — you can close the app meanwhile.</p>
                <div className="max-hero-rule" aria-hidden="true" />
                <div className="max-home-composer mt-7 text-left">{composer}</div>
                <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Popular tasks">
                  {["Price check", "Trip plan", "Budget + chart", "Morning brief"].map((t) => { const x = IDEAS.find((i) => i.t === t)!; return (
                    <Button key={t} variant="outline" size="sm" onClick={() => pickIdea(x.g)} className="max-chip h-8 rounded-full text-xs font-normal">{t}</Button>
                  ); })}
                </div>
              </section>

              <ol aria-label="How MAX works" className="max-how mt-10 grid gap-3 sm:grid-cols-3">
                {([[PenLine, "1. Tell MAX the job", "Type it, attach a file, or pick a ready-made job below."], [Cpu, "2. MAX does the work", "It searches, reads your apps, calculates and writes — step by step."], [ShieldCheck, "3. You check and approve", "Nothing is sent, paid or submitted without your OK."]] as const).map(([I, t, d]) => (
                  <li key={t} className="flex gap-3 rounded-lg border border-border bg-card p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-aura/30 text-aura"><I className="h-4 w-4" /></span>
                    <span><span className="block text-sm font-medium">{t}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{d}</span></span>
                  </li>
                ))}
              </ol>

              {tasks.length > 0 && <section aria-labelledby="max-yours" className="mt-12">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div><h2 id="max-yours" className="font-serif text-2xl">Your tasks</h2><p className="text-xs text-muted-foreground">{tasks.filter(t => isActive(t.status)).length} working · {tasks.filter(t => t.status === "done").length} finished</p></div>
                  <Button variant="ghost" size="sm" onClick={() => setView("activity")} className="text-xs text-muted-foreground">See all<ArrowRight /></Button>
                </div>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  {[...tasks.filter(t => isActive(t.status)), ...tasks.filter(t => !isActive(t.status))].slice(0, 4).map(t => {
                    const live = isActive(t.status); const n = t.plan?.length ?? 0; const d = (t.plan ?? []).filter(s => s.status !== "pending").length;
                    return <Button key={t.id} variant="ghost" onClick={() => openTask(t.id)} className="h-auto w-full justify-start gap-3 whitespace-normal rounded-none border-b border-border px-4 py-3.5 text-left last:border-0">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${live ? "bg-aura/15 text-aura" : t.status === "done" ? "bg-max-mint/10 text-max-mint" : "bg-muted text-muted-foreground"}`}>{live ? <Loader2 className="h-4 w-4 animate-spin" /> : t.status === "done" ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-sm">{employeeLabel(t.goal)}</span>
                        <span className="text-[11px] text-muted-foreground">{statusWord(t.status)}{live && n ? ` · step ${Math.min(d + 1, n)} of ${n}` : ""} · {ago(t.created_at)} ago</span>
                        {live && n > 0 && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-aura transition-all" style={{ width: `${Math.max(8, (d / n) * 100)}%` }} /></span>}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Button>;
                  })}
                </div>
              </section>}

              <section aria-labelledby="max-library" className="mt-12">
                <h2 id="max-library" className="font-serif text-2xl">Or pick a ready-made job</h2>
                <p className="mt-1 text-xs text-muted-foreground">Tap one — MAX fills in the task for you to edit and start.</p>
                <div role="tablist" aria-label="Task categories" className="max-category-tabs mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                  {GROUPS.map(g => <Button variant="ghost" size="sm" role="tab" aria-selected={group === g.name} aria-controls="max-ideas" key={g.name} onClick={() => setGroup(g.name)} className={`max-category-pill shrink-0 rounded-full border px-4 ${group === g.name ? "border-aura/60 bg-aura/10 text-foreground" : "border-border text-muted-foreground"}`}><g.Icon />{GROUP_INFO[g.name]?.label ?? g.name}</Button>)}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{GROUP_INFO[group]?.desc}</p>
                {group === "DIGITAL EMPLOYEES" ? <div id="max-ideas" role="tabpanel"><EmployeeDesk onStart={pickIdea} /></div> :
                <div id="max-ideas" role="tabpanel">
                {group === "YOUR APPS" && <GoogleApps bar />}
                <div className="max-idea-grid mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {IDEAS.filter(x => GROUPS.find(g => g.name === group)?.items.includes(x.t)).map((x,i) => {
                    const icons = group === "YOUR APPS" ? [Mail, Mail, CalendarDays, FolderSearch] : group === "ADVANCED MODES" ? [FlaskConical, Layers, Blocks, Cpu, ShieldCheck, BarChart3] : group === "DEEP RESEARCH" ? [Globe, FileText, Search, Navigation] : [BarChart3, Search, BarChart3, Repeat];
                    const Icon = x.t === "My day" ? CalendarDays : x.t === "Drive finder" ? FolderSearch : x.t === "Morning brief" ? Mail : icons[i] ?? Sparkles;
                    return <Button variant="ghost" key={x.t} onClick={() => pickIdea(x.g)} className="max-idea group relative h-auto flex-col items-stretch justify-start gap-0 overflow-hidden whitespace-normal rounded-lg border border-border bg-card p-0 text-left">
                      <div className="max-art-surface relative w-full overflow-hidden border-b border-border"><MaxIdeaArtwork title={x.t} index={i} /></div>
                      <span className="flex min-w-0 items-center gap-2 px-4 pt-4"><Icon className={`!h-3.5 !w-3.5 ${i % 3 === 0 ? "text-aura" : i % 3 === 1 ? "text-max-mint" : "text-max-blue"}`} /><span className="flex-1 text-sm font-medium">{x.t}</span><ArrowRight className="!h-3.5 !w-3.5 text-muted-foreground transition-transform group-hover:translate-x-1" /></span>
                      <span className="block min-h-12 px-4 pb-4 pt-1.5 text-xs font-normal leading-relaxed text-muted-foreground">{IDEA_SUBTITLE[x.t] ?? "Explore a new task"}</span>
                    </Button>;
                  })}
                </div>
                </div>}
              </section>
            </div>
          )}
        </div>
        {current && <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">{composer}</div>}
      </main>
      {showList && <div className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm lg:hidden" onClick={() => setShowList(false)}><aside className="flex h-full w-[min(85%,320px)] flex-col border-r border-border bg-max-rail" onClick={e => e.stopPropagation()}>{rail}</aside></div>}
    </div>
  );
}

function Thread({ task, parent, onOpen, onSuggest, onRepeat, onLink }: {
  task: Task; parent: Task | null; onOpen: (id: string) => void; onSuggest: (g: string) => void; onRepeat: (id: string, r: "daily" | "weekly" | null) => void; onLink: () => Promise<string | null>;
}) {
  const steps = task.plan;
  const running = isActive(task.status);
  const doneCount = steps.filter((s) => s.status !== "pending").length;
  const activeIdx = running ? steps.findIndex((s) => s.status === "pending") : -1;
  const last = task.log[task.log.length - 1];
  const md = useMemo(() => task.result ?? "", [task.result]);
  const employee = employeeOf(task.goal);
  const queue = useMemo(() => splitHandoffs(md), [md]);

  const copy = () => { void navigator.clipboard?.writeText(md); toast.success("Copied"); };
  const [menu, setMenu] = useState(false);
  const base = `MAX-${employeeLabel(task.goal).slice(0, 40).replace(/[^\w]+/g, "-")}`;
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const tables = useMemo(() => mdTables(queue.report), [queue.report]);
  const exportAs = async (kind: "md" | "docx" | "pdf" | "csv") => {
    setMenu(false);
    try {
      if (kind === "csv") return save(new Blob([tablesCsv(tables)], { type: "text/csv;charset=utf-8" }), `${base}.csv`);
      if (kind === "md") return save(new Blob([md], { type: "text/markdown" }), `${base}.md`);
      const { buildDocx, buildPdf } = await import("@/lib/officeGen");
      const doc = mdToDoc(md, employeeLabel(task.goal));
      save(kind === "docx" ? await buildDocx(doc) : await buildPdf(doc), `${base}.${kind}`);
    } catch { toast.error("Couldn't make that file. Try another format."); }
  };

  return (
    <div className="max-thread mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      {task.parent_id && (
        <Button variant="ghost" type="button" onClick={() => parent && onOpen(parent.id)} disabled={!parent}
          className="ml-auto flex max-w-[85%] items-center gap-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground">
          <CornerDownRight className="h-3 w-3 shrink-0 text-aura" /><span className="line-clamp-1">Follow-up to: {parent ? employeeLabel(parent.goal) : "an earlier task"}</span>
        </Button>
      )}
      {!running && <div className="max-label flex items-center gap-2 text-aura"><span className="h-1.5 w-1.5 rounded-full bg-aura" />MAX / {statusWord(task.status)}</div>}
      <h1 className="max-task-title border-b border-border pb-6 font-serif text-3xl leading-snug sm:text-4xl">{employee ? modeOf(task.goal).text : task.goal}</h1>
      {employee && <EmployeeBanner employee={employee} task={task} />}
      {task.inputs?.length > 0 && (
        <div className="ml-auto flex max-w-[85%] flex-wrap justify-end gap-1.5">
          {task.inputs.map((f) => <span key={f.path} className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground"><Paperclip className="h-3 w-3 text-aura" />{f.name}</span>)}
        </div>
      )}
      {task.notes?.map((n) => (
        <div key={n.at} className="ml-auto flex max-w-[85%] items-start gap-2 rounded-3xl rounded-br-md border border-aura/30 bg-aura/10 px-4 py-2.5 text-sm">
          <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aura" /><span>{n.text}</span>
        </div>
      ))}

      {(running || task.status === "done") && (
        <MaxProcess phases={maxPhases(steps, running)} running={running} latest={last?.text}
          ms={new Date(task.updated_at).getTime() - new Date(task.created_at).getTime()} />
      )}

      <section className="max-step-panel border-y border-border py-2">
        <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3 text-sm">
          {running ? <ListChecks className="h-4 w-4 text-aura" /> : task.status === "done" ? <Check className="h-4 w-4 text-primary" /> : <X className="h-4 w-4 text-muted-foreground" />}
          <span className="font-medium">{running ? "Steps" : statusWord(task.status)}</span>
          {steps.length > 0 && <span className="text-xs text-muted-foreground">· {doneCount}/{steps.length} steps</span>}
          <span className="ml-auto text-xs text-muted-foreground">{ago(task.created_at)} ago</span>
        </div>
        {running && steps.length > 0 && <div className="h-0.5 bg-muted"><div className="h-full bg-aura transition-all" style={{ width: `${Math.max(6, (doneCount / steps.length) * 100)}%` }} /></div>}
        <ol className="space-y-0.5 p-2">
          {steps.length === 0 && running && (
            <li className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm"><ListChecks className="h-4 w-4 animate-pulse text-aura" />Planning the steps…</li>
          )}
          {steps.map((s, i) => {
            const a = ACTION[s.role] ?? ACTION.writer;
            const now = i === activeIdx;
            return (
              <li key={s.id} className={`flex items-start gap-3 rounded-xl px-2 py-2 ${now ? "bg-aura/10" : ""}`}>
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${s.status === "done" ? "bg-primary/15" : now ? "bg-aura/20" : "bg-muted/50"}`}>
                  {s.status === "done" ? <Check className="h-3.5 w-3.5 text-primary" /> : <a.Icon className={`h-3.5 w-3.5 ${now ? "animate-pulse text-aura" : "text-muted-foreground"}`} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{s.title}</span>
                  <span className="text-[11px] text-muted-foreground">{a.label}{s.app ? ` · ${s.app}` : ""}{s.query ? ` · “${s.query}”` : ""}{s.status === "failed" ? " · skipped" : now ? " · now" : ""}</span>
                  {s.role === "coder" && s.status === "done" && (s.code || s.output) && (
                    <details className="group mt-1.5">
                      <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] text-aura">
                        <ChevronDown className="h-3 w-3 transition group-open:rotate-180" />Code & output
                      </summary>
                      {s.code && <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg bg-muted/60 p-2.5 font-mono text-[11px] leading-relaxed">{s.code}</pre>}
                      {s.output && <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-border/60 p-2.5 font-mono text-[11px] text-muted-foreground">{s.output}</pre>}
                    </details>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {task.artifacts?.length > 0 && <Files items={task.artifacts} />}

      {task.result && (
        <section className="max-result-section border-t border-border py-5">
          <div className="mb-2 flex items-center gap-1">
            <span className="text-[11px] font-medium tracking-[0.2em] text-aura">RESULT</span>
            <Button variant="ghost" type="button" onClick={copy} aria-label="Copy result" className="ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-muted/40"><Copy className="h-4 w-4" /></Button>
            <div className="relative">
              <Button variant="ghost" type="button" onClick={() => setMenu((m) => !m)} aria-label="Download result" aria-expanded={menu} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/40"><Download className="h-4 w-4" /></Button>
              {menu && (
                <div className="absolute right-0 top-9 z-10 w-48 overflow-hidden rounded-xl border border-border bg-popover py-1 text-sm shadow-lg">
                  {([["docx", "Word document"], ["pdf", "PDF"], ...(tables.length ? [["csv", "Spreadsheet (Excel)"] as const] : []), ["md", "Markdown"]] as const).map(([k, l]) => (
                    <Button variant="ghost" key={k} type="button" onClick={() => exportAs(k)} className="block w-full px-3 py-2 text-left hover:bg-muted/50">{l}</Button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <RichAnswer text={queue.report} />
        </section>
      )}
      {task.result && <FactCheckCard check={factCheck(task.result, steps)} />}
      {task.result && steps.some((x) => x.role === "researcher") && <SourceCards items={sourceLinks(task.result)} />}
      {task.status === "done" && queue.actions.length > 0 && <ApprovalQueue actions={queue.actions} taskId={task.id} />}
      {task.status === "done" && task.result && <SendTo taskId={task.id} goal={employeeLabel(task.goal)} result={queue.report} getLink={onLink} />}
      {task.error && <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{task.error}</p>}

      {!running && task.suggestions?.length > 0 && (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 px-1 text-[11px] font-medium tracking-[0.2em] text-muted-foreground"><Sparkles className="h-3 w-3 text-aura" />MAX CAN DO NEXT</span>
          <div className="flex flex-wrap gap-2">
            {task.suggestions.map((g) => (
              <Button variant="ghost" key={g} type="button" onClick={() => onSuggest(g)} className="rounded-2xl border border-border bg-card/60 px-3 py-2 text-left text-[13px] transition hover:border-aura/50">{g}</Button>
            ))}
          </div>
        </div>
      )}

      {!running && task.status === "done" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 px-4 py-3 text-sm">
          <Repeat className="h-4 w-4 text-aura" />
          <span className="mr-auto">{task.repeat ? `Repeats ${task.repeat}${task.next_run_at ? ` · next ${new Date(task.next_run_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}` : "Redo this automatically and see what changed"}</span>
          {(["daily", "weekly"] as const).map((r) => (
            <Button variant="ghost" key={r} type="button" onClick={() => onRepeat(task.id, task.repeat === r ? null : r)} aria-pressed={task.repeat === r}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition ${task.repeat === r ? "border-aura bg-aura/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>{r}</Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Charts and files MAX made on its computer: charts preview inline, everything downloads. */
function Files({ items }: { items: MaxArtifact[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = items.map((a) => a.path).join("|");
  useEffect(() => {
    let off = false;
    supabase.storage.from("max-artifacts").createSignedUrls(items.map((a) => a.path), 3600).then(({ data }) => {
      if (off || !data) return;
      setUrls(Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string])));
    });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const charts = items.filter((a) => a.mime.startsWith("image/"));
  const files = items.filter((a) => !a.mime.startsWith("image/"));
  const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  return (
    <section className="max-result-section border-t border-border py-5">
      <span className="text-[11px] font-medium tracking-[0.2em] text-aura">FILES FROM MAX'S COMPUTER</span>
      {charts.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {charts.map((c) => (
            <a key={c.path} href={urls[c.path]} target="_blank" rel="noreferrer" download={c.name} className="block overflow-hidden rounded-xl border border-border/60 bg-background">
              {urls[c.path] ? <img src={urls[c.path]} alt={c.name} className="w-full" loading="lazy" /> : <div className="flex aspect-video items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>}
              <span className="block truncate px-3 py-1.5 text-[11px] text-muted-foreground">{c.name}</span>
            </a>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {files.map((f) => (
            <a key={f.path} href={urls[f.path]} download={f.name} target="_blank" rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2 text-sm transition hover:border-aura/50">
              <FileText className="h-4 w-4 shrink-0 text-aura" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-[11px] text-muted-foreground">{kb(f.size)}</span>
              <Download className="h-4 w-4 text-muted-foreground" />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function MissionControl({ tasks, onOpen, act }: { tasks: Task[]; onOpen: (id: string) => void; act: (action: "pause" | "resume" | "cancel" | "steer", id: string, text?: string) => Promise<void> }) {
  const live = tasks.filter((t) => isActive(t.status));
  const failed = tasks.filter((t) => t.status === "failed").slice(0, 3);
  const ev = evaluateTasks(tasks);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <section className="mt-6 space-y-4 border-t border-border pt-6">
      <h2 className="flex items-center gap-2 font-serif text-2xl"><Activity className="h-5 w-5 text-aura" />Mission control</h2>
      {live.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Nothing running right now.</p>}
      {live.map((t) => {
        const done = t.plan.filter((s) => s.status !== "pending").length; const total = Math.max(1, t.plan.length);
        const now = t.plan.find((s) => s.status === "pending"); const paused = isPaused(t); const last = t.log[t.log.length - 1];
        const errs = t.plan.filter((s) => s.status === "failed").length; const mode = employeeOf(t.goal)?.title ?? modeOf(t.goal).mode;
        return (
          <div key={t.id} className="rounded-lg border border-border bg-card/40 p-4">
            <Button variant="ghost" type="button" onClick={() => onOpen(t.id)} className="block h-auto w-full whitespace-normal p-0 text-left hover:bg-transparent">
              <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className={`h-2 w-2 rounded-full ${paused ? "bg-muted-foreground" : "animate-pulse bg-aura"}`} />{paused ? "Paused" : statusWord(t.status)}{mode ? ` · ${mode}` : ""} · {done}/{t.plan.length || "?"} steps{errs ? ` · ${errs} failed` : ""}
              </span>
              <span className="mt-1 line-clamp-1 block text-sm">{employeeLabel(t.goal)}</span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-aura transition-all" style={{ width: `${(done / total) * 100}%` }} /></span>
              <span className="mt-1.5 line-clamp-1 block text-[11px] text-muted-foreground">{now ? `${ROLE_LABEL[now.role]}: ${now.title}` : last?.text ?? "Planning…"}</span>
            </Button>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <Button variant="ghost" type="button" onClick={() => act(paused ? "resume" : "pause", t.id)} className="rounded-full border border-border px-3 py-1 hover:border-aura/60">{paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}{paused ? "Resume" : "Pause"}</Button>
              <Button variant="ghost" type="button" onClick={() => { const x = window.prompt("New direction for MAX:"); if (x && x.trim().length >= 2) void act("steer", t.id, x.trim()); }} className="rounded-full border border-border px-3 py-1 hover:border-aura/60">Redirect</Button>
              <Button variant="ghost" type="button" onClick={() => act("cancel", t.id)} className="rounded-full border border-border px-3 py-1 hover:border-destructive hover:text-destructive">Stop</Button>
            </div>
          </div>
        );
      })}
      {failed.length > 0 && <div className="mt-3 space-y-1">{failed.map((t) => (
        <Button variant="ghost" key={t.id} type="button" onClick={() => onOpen(t.id)} className="block w-full truncate text-left text-[11px] text-destructive">⚠ {employeeLabel(t.goal).slice(0, 50)} — {t.error ?? "failed"}</Button>
      ))}</div>}
      {ev.finished > 0 && (
        <div className="mt-4 border-t border-border/60 pt-3">
          <span className="text-[11px] font-medium tracking-[0.2em] text-muted-foreground">SELF-EVALUATION</span>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center">
            {[["Finished", pct(ev.completion)], ["Retries", pct(ev.retryRate)], ["Avg time", `${Math.round(ev.avgMinutes)}m`], ["Trend", ev.trend === null ? "—" : `${ev.trend >= 0 ? "+" : ""}${Math.round(ev.trend * 100)}%`]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-background/50 p-2"><span className="block font-serif text-lg text-aura">{v}</span><span className="text-[10px] text-muted-foreground">{k}</span></div>
            ))}
          </div>
          {ev.byMode.length > 1 && <p className="mt-2 text-[11px] text-muted-foreground">{ev.byMode.map((m) => `${m.mode} ${pct(m.completion)} (${m.total})`).join(" · ")}</p>}
          {ev.weaknesses.map((w) => <p key={w} className="mt-1 text-[11px] text-muted-foreground">• {w}</p>)}
        </div>
      )}
    </section>
  );
}
