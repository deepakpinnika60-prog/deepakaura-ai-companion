import { createFileRoute, Link } from "@tanstack/react-router";
import { maxScheduledTasks } from "@/lib/auraMaxFeed";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  MaxFeed,
  MaxGoals,
  MaxLibrary,
  MaxStatusHub,
  MaxSectionTitle,
  MaxTaskCard,
} from "@/components/AuraMaxPanels";
import {
  conversationTasks,
  conversationParent,
  taskLink,
  type MaxConversation,
  type MaxObjective,
  type MaxReminder,
  type MaxTaskLink,
  type MaxWorkspaceData,
  type WorkspaceRecord,
  type WorkspaceRow,
  type MaxRule,
} from "@/lib/auraMaxWorkspace";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MessageSquare,
  Link2,
  Menu,
  ChevronRight,
  Target,
  Activity,
  Bell,
  Phone,
  ArrowRight,
  Briefcase,
  Cpu,
  FlaskConical,
  Layers,
  LayoutGrid,
  Mail,
  CalendarDays,
  FolderSearch,
  Search,
  Pause,
  Play,
  ArrowLeft,
  ArrowUp,
  History,
  BarChart3,
  Blocks,
  Share2,
  Check,
  ChevronDown,
  Copy,
  CornerDownRight,
  Download,
  FileText,
  Globe,
  ListChecks,
  Loader2,
  Navigation,
  Paperclip,
  PenLine,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders, requireAccountHeaders } from "@/lib/authHeaders";
import { Button } from "@/components/ui/button";
import { DictationMic } from "@/components/DictationMic";
import { AuraMaxConnectors } from "@/components/AuraMaxConnectors";
import { AuraMaxBrowser } from "@/components/AuraMaxBrowser";
import { AuraMaxBrand } from "@/components/AuraMaxBrand";
import { AuraMaxAppIcon } from "@/components/AuraMaxAppIcon";
import { AuraMaxVoice } from "@/components/AuraMaxVoice";
import { AuraMaxReminders } from "@/components/AuraMaxReminders";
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
import {
  evaluateTasks,
  factCheck,
  isActive,
  isPaused,
  modeOf,
  ROLE_LABEL,
  mdToDoc,
  sourceLinks,
  MAX_GOAL_MIN,
  MAX_INPUT_BYTES,
  MAX_INPUTS,
  type MaxArtifact,
  type MaxInput,
  type MaxLog,
  type MaxNote,
  type MaxRole,
  type MaxStep,
} from "@/lib/maxCore";

export const Route = createFileRoute("/max")({
  validateSearch: z.object({
    tab: z.string().optional(),
    task: z.string().optional(),
    chat: z.string().optional(),
    detail: z.string().optional(),
    q: z.string().optional(),
    type: z.string().optional(),
    category: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "MAX by Neuron — your AI worker" },
      {
        name: "description",
        content:
          "Give MAX a task. It plans, searches the web, runs real code on its own cloud computer, makes charts and files, and writes the result in the background.",
      },
      { property: "og:title", content: "MAX by Neuron — your AI worker" },
      {
        property: "og:description",
        content: "Autonomous background tasks with live progress and a finished report.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#090909" },
      { name: "apple-mobile-web-app-title", content: "MAX" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/max-favicon.png" },
      { rel: "manifest", href: "/max.webmanifest" },
      { rel: "apple-touch-icon", href: "/max-icon-192.png" },
    ],
  }),
  component: MaxPage,
});

type Task = {
  id: string;
  goal: string;
  status: string;
  plan: MaxStep[];
  log: MaxLog[];
  result: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  parent_id: string | null;
  artifacts: MaxArtifact[];
  notes: MaxNote[];
  inputs: MaxInput[];
  suggestions: string[];
  repeat: "daily" | "weekly" | null;
  next_run_at: string | null;
  share_id: string | null;
  lease_until?: string | null;
};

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
  {
    t: "Inbox brief",
    g: "Check my unread emails from the last 2 days, summarize what matters and draft replies for the important ones",
  },
  {
    t: "My day",
    g: "What's on my calendar this week? Find clashes and suggest free slots for focused work",
  },
  {
    t: "Drive finder",
    g: "Search my Google Drive for my latest documents and give me a summary of each",
  },
  {
    t: "Morning brief",
    g: "Give me my morning brief: today's calendar events, urgent unread emails, and what I should follow up on after each meeting. Draft follow-up emails for meetings that already ended.",
  },
  {
    t: "Price check",
    g: "Find the current best price for the product I name across Amazon, Flipkart and official stores in India, with links, and tell me if it's a good time to buy",
  },
  {
    t: "Deep compare",
    g: "Do a deep comparison of the options I name: research each from several sources, cross-check numbers, show a comparison table and give a clear winner with reasons, plus a Word report and chart",
  },
  {
    t: "Executive report",
    g: "Research the topic I name and create a polished executive report: Word document with summary, sections and tables, plus charts and an Excel sheet of the key numbers",
  },
  {
    t: "Phone deal hunt",
    g: "Compare the best 5G phones under ₹25,000 this month and recommend one",
  },
  { t: "Trip plan", g: "Plan a 3-day Hyderabad to Goa trip on a student budget with costs" },
  { t: "Market brief", g: "Research the top 5 AI tools for teachers and write a short guide" },
  {
    t: "Budget + chart",
    g: "Make a monthly budget for a ₹35,000 salary in Hyderabad with a pie chart and an Excel sheet",
  },
  {
    t: "Data compare",
    g: "Compare petrol vs EV running cost for 1,200 km a month over 5 years, with a chart",
  },
  {
    t: "Simulation Lab",
    g: "[Simulate] Should I open a small cafe in Hyderabad or start a cloud kitchen with ₹8 lakh? Simulate both with risks and pick one",
  },
  {
    t: "Agent Swarm",
    g: "[Swarm] Build a full launch plan for a Telugu edtech app: market, pricing, marketing, tech and finance agents working together",
  },
  {
    t: "Project Brain",
    g: "[Project: My App] Remember this project: goals, features and decisions so far are — ",
  },
  {
    t: "Engineer",
    g: "[Engineer] Build and test a Python expense tracker with categories, monthly totals and CSV export",
  },
  {
    t: "Adversarial Review",
    g: "[Verify] Is it true that electric scooters are cheaper than petrol scooters over 5 years in India? Challenge every claim",
  },
  {
    t: "Desktop Workflow",
    g: "[Desktop] Collect this month's expense mails from my Gmail, build an Excel summary with a pie chart, export a PDF report and draft an email to my accountant with it",
  },
  {
    t: "Data Intelligence",
    g: "[Data] Analyse my attached sales file: find patterns, anomalies, forecast next 3 months, cluster customers and build an interactive dashboard",
  },
  {
    t: "Weekend weather",
    g: "Hyderabad lo ee weekend weather ela untundi, outdoor plan suggestions ivvu",
  },
];

const GROUPS = [
  { name: "DIGITAL EMPLOYEES", Icon: Briefcase, items: [] as string[] },
  {
    name: "DEEP RESEARCH",
    Icon: Globe,
    items: ["Deep compare", "Executive report", "Market brief", "Trip plan"],
  },
  {
    name: "MONEY & NUMBERS",
    Icon: BarChart3,
    items: ["Price check", "Phone deal hunt", "Budget + chart", "Data compare"],
  },
  {
    name: "YOUR APPS",
    Icon: Mail,
    items: ["Morning brief", "Inbox brief", "My day", "Drive finder"],
  },
  {
    name: "ADVANCED MODES",
    Icon: Sparkles,
    items: [
      "Simulation Lab",
      "Agent Swarm",
      "Project Brain",
      "Engineer",
      "Adversarial Review",
      "Data Intelligence",
    ],
  },
];

/** Plain names and one-line explanations for each ready-made job group. */
const GROUP_INFO: Record<string, { label: string; desc: string }> = {
  "DIGITAL EMPLOYEES": {
    label: "Digital employees",
    desc: "Give a whole job to a trained role — it follows a fixed checklist, double-checks every figure and asks before anything leaves AURA.",
  },
  "DEEP RESEARCH": {
    label: "Research & reports",
    desc: "MAX reads many websites, compares them and writes a report with tables, charts and files.",
  },
  "MONEY & NUMBERS": {
    label: "Money & numbers",
    desc: "Prices, budgets and calculations — worked out with real code, with a chart and a spreadsheet.",
  },
  "YOUR APPS": {
    label: "Email & calendar",
    desc: "MAX reads your connected Gmail, Calendar and Drive. It never sends or changes anything without your OK.",
  },
  "ADVANCED MODES": {
    label: "Expert modes",
    desc: "Special ways of working: simulate options, a team of agents, build code, or challenge every claim.",
  },
};

const IDEA_SUBTITLE: Record<string, string> = {
  "Inbox brief": "Important emails & draft replies",
  "My day": "Meetings, clashes & focus time",
  "Drive finder": "Find the documents that matter",
  "Morning brief": "Today's priorities, all in one place",
  "Price check": "Compare stores & current prices",
  "Deep compare": "Evidence, trade-offs & a clear verdict",
  "Executive report": "A researched report with charts",
  "Phone deal hunt": "The best phones for your budget",
  "Trip plan": "An itinerary with a realistic budget",
  "Market brief": "Research a market or industry",
  "Budget + chart": "A monthly plan with a spreadsheet",
  "Data compare": "Put the numbers side by side",
  "Simulation Lab": "Scenarios, uncertainty & risk",
  "Agent Swarm": "Explore a problem from every angle",
  "Project Brain": "Continue with your project context",
  Engineer: "Build, run & check real code",
  "Adversarial Review": "Challenge claims & examine evidence",
  "Data Intelligence": "Patterns, anomalies & forecasts",
};

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60
    ? `${s}s`
    : s < 3600
      ? `${Math.round(s / 60)}m`
      : s < 86400
        ? `${Math.round(s / 3600)}h`
        : `${Math.round(s / 86400)}d`;
};
const statusWord = (s: string) =>
  s === "queued"
    ? "Starting"
    : s === "running"
      ? "Working"
      : s === "done"
        ? "Done"
        : s === "cancelled"
          ? "Stopped"
          : "Couldn't finish";

async function api(body: object) {
  return fetch("/api/max", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
}

const MAX_NAV = [
  { id: "chat", label: "Main chat", Icon: MessageSquare },
  { id: "feed", label: "Feed", Icon: Activity },
  { id: "ideas", label: "Ideas", Icon: Sparkles },
  { id: "goals", label: "Goals", Icon: Target },
  { id: "library", label: "Library", Icon: FolderSearch },
];
type InstallPrompt = Event & { prompt: () => Promise<void> };
function MaxPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const pane = [...MAX_NAV.map((x) => x.id), "connectors", "browser"].includes(search.tab ?? "chat")
    ? (search.tab ?? "chat")
    : "chat";
  const sel = search.task ?? null;
  const conversationId = search.chat ?? null;
  const detail = ["simple", "steps", "logs"].includes(search.detail ?? "")
    ? (search.detail ?? "simple")
    : "simple";
  const query = search.q ?? "";
  const fileType = ["all", "documents", "data", "images"].includes(search.type ?? "")
    ? (search.type ?? "all")
    : "all";
  const setPane = (tab: string) => {
    setVoiceOpen(false);
    void navigate({ to: ".", search: (prev) => ({ ...prev, tab }) });
  };
  const setSel = (task: string | null) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, task: task ?? undefined }) });
  const setConversationId = (chat: string | null) =>
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, chat: chat ?? undefined, task: undefined }),
    });
  const setDetail = (detail: string) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, detail }) });
  const setQuery = (q: string) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, q: q || undefined }), replace: true });
  const setFileType = (type: string) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, type }) });
  const [records, setRecords] = useState<WorkspaceRow[]>([]);
  const [rules, setRules] = useState<MaxRule[]>([]);
  const [workspaceMore, setWorkspaceMore] = useState(false);
  const workspaceOffset = useRef(0);
  const [workspaceError, setWorkspaceError] = useState("");
  const [groupingError, setGroupingError] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [linksReady, setLinksReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [hasMoreTasks, setHasMoreTasks] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const olderLoaded = useRef(false);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [hub, setHub] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [browserGoal, setBrowserGoal] = useState("");
  const [browserVisited, setBrowserVisited] = useState(false);
  useEffect(() => {
    if (pane === "browser") setBrowserVisited(true);
  }, [pane]);
  const openBrowser = (value = "") => {
    setBrowserGoal(value);
    setBrowserVisited(true);
    setPane("browser");
    setShowList(false);
  };
  const [hubTab, setHubTab] = useState("activity");
  const [conversationDialog, setConversationDialog] = useState(false);
  const [conversationTitle, setConversationTitle] = useState("");
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const listener = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", listener);
    return () => window.removeEventListener("beforeinstallprompt", listener);
  }, []);
  const workspace = useCallback(
    async (body: object): Promise<MaxWorkspaceData & { record?: WorkspaceRow; rule?: MaxRule }> => {
      const headers = await requireAccountHeaders().catch((error: Error) => {
        toast.info(error.message);
        throw error;
      });
      const r = await fetch("/api/max-workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) {
        toast.error(j.error ?? "MAX workspace unavailable.");
        throw new Error(j.error ?? "MAX workspace unavailable.");
      }
      return j;
    },
    [],
  );
  const loadWorkspace = useCallback(
    async (reset = true) => {
      try {
        const offset = reset ? 0 : workspaceOffset.current;
        const j = await workspace({ op: "list", offset });
        setRecords((r) =>
          reset
            ? [...j.records, ...r.filter((x) => x.kind === "link")]
            : [...r, ...j.records.filter((x) => !r.some((y) => y.id === x.id))],
        );
        setRules((r) =>
          reset ? j.rules : [...r, ...j.rules.filter((x) => !r.some((y) => y.id === x.id))],
        );
        workspaceOffset.current = offset + 50;
        setWorkspaceMore(j.hasMore);
        setWorkspaceReady(true);
        setWorkspaceError("");
      } catch {
        setWorkspaceError("Your saved workspace couldn't be loaded. Nothing has been changed.");
      }
    },
    [workspace],
  );
  const loadLinks = useCallback(
    async (ids: string[]) => {
      try {
        const j = await workspace({ op: "links", taskIds: ids });
        setGroupingError(false);
        setLinksReady(true);
        setRecords((r) => [
          ...r.filter((x) => x.kind !== "link" || !ids.includes(x.taskId)),
          ...j.records,
        ]);
      } catch {
        setGroupingError(true);
      }
    },
    [workspace],
  );
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goal, setGoal] = useState("");
  const [sending, setSending] = useState(false);
  // Why the Ultra popup is open (free daily MAX tasks used up, or the user tapped Upgrade).
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [ultra, setUltra] = useState(true);
  useEffect(() => {
    if (signedIn !== true) return;
    void supabase
      .from("aura_subscriptions")
      .select("id")
      .eq("status", "active")
      .in("plan", ["ultra", "flash"])
      .gt("current_period_end", new Date().toISOString())
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setUltra(!!data));
  }, [signedIn]);
  const [need, setNeed] = useState<string[]>([]);
  const [files, setFiles] = useState<MaxInput[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [, setNow] = useState(0);
  const ticking = useRef(false);
  const seen = useRef(new Map<string, string>());
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [wide, setWide] = useState(false);
  const [showList, setShowList] = useState(false);
  const group = GROUPS.some((g) => g.name === search.category)
    ? (search.category ?? "DIGITAL EMPLOYEES")
    : "DIGITAL EMPLOYEES";
  const setGroup = (category: string) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, category }) });
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("max_tasks")
      .select(
        "id,goal,status,plan,log,result,error,created_at,updated_at,parent_id,artifacts,notes,inputs,suggestions,repeat,next_run_at,share_id,lease_until",
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(40);
    if (error) {
      setLoadError("Your tasks couldn’t be loaded. Your saved work has not been changed.");
      return;
    }
    setLoadError("");
    const next = (data as unknown as Task[]) ?? [];
    // Tell the user when a task they watched start finishes while the page is open.
    for (const t of next) {
      const was = seen.current.get(t.id);
      if (was && isActive(was) && t.status === "done") {
        toast.success(`MAX finished: ${employeeLabel(t.goal).slice(0, 60)}`);
        // Phone alert when AURA is in the background (only if the user allowed notifications).
        try {
          if (document.hidden && "Notification" in window && Notification.permission === "granted")
            new Notification("MAX finished your task", {
              body: employeeLabel(t.goal).slice(0, 120),
              tag: t.id,
            });
        } catch {
          /* not supported */
        }
      }
      seen.current.set(t.id, t.status);
    }
    setTasks((old) => [...next, ...old.filter((t) => !next.some((n) => n.id === t.id))]);
    if (!olderLoaded.current) setHasMoreTasks(next.length === 40);
    await loadLinks(next.map((t) => t.id));
  }, [loadLinks]);
  async function loadMoreTasks() {
    setLoadingMore(true);
    try {
      const { data, error } = await supabase
        .from("max_tasks")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(tasks.length, tasks.length + 39);
      if (error) {
        toast.error("Couldn’t load older tasks.");
        return;
      }
      const next = (data ?? []) as unknown as Task[];
      setTasks((old) => [...old, ...next.filter((t) => !old.some((x) => x.id === t.id))]);
      setHasMoreTasks(next.length === 40);
      olderLoaded.current = true;
      await loadLinks(next.map((t) => t.id));
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSignedIn(!!data.session);
        if (data.session) {
          void load();
          void loadWorkspace(true);
        } else {
          setWorkspaceReady(true);
          setLinksReady(true);
        }
      })
      .catch(() => {
        setSignedIn(false);
        setWorkspaceReady(true);
        setLinksReady(true);
      });
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [load, loadWorkspace]);

  useEffect(() => {
    if (!sel || signedIn !== true || tasks.some((t) => t.id === sel)) return;
    let off = false;
    void supabase
      .from("max_tasks")
      .select("*")
      .eq("id", sel)
      .maybeSingle()
      .then(({ data, error }) => {
        if (off) return;
        if (error) {
          setLoadError("This task couldn’t be loaded. Try again.");
          return;
        }
        if (data) {
          setTasks((old) =>
            old.some((t) => t.id === sel) ? old : [...old, data as unknown as Task],
          );
          void loadLinks([sel]);
        }
      });
    return () => {
      off = true;
    };
  }, [sel, signedIn, tasks, loadLinks]);
  const current = tasks.find((t) => t.id === sel) ?? null;
  // While open, help the visible (or newest) running task along; background runners cover the rest.
  const driveId =
    (current && isActive(current.status) && !isPaused(current)
      ? current.id
      : tasks.find((t) => isActive(t.status) && !isPaused(t))?.id) ?? null;
  useEffect(() => {
    if (!driveId) return;
    let stop = false;
    const tick = async () => {
      if (stop || ticking.current) return;
      ticking.current = true;
      try {
        await api({ action: "tick", id: driveId });
      } catch {
        /* background continues */
      } finally {
        ticking.current = false;
      }
      if (!stop) load();
    };
    tick();
    const poll = setInterval(() => {
      void tick();
    }, 2000);
    return () => {
      stop = true;
      clearInterval(poll);
    };
  }, [driveId, load]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [goal]);

  const steering = !!current && isActive(current.status);
  async function send() {
    if (signedIn !== true) {
      toast.info("Sign in with your AURA account to start MAX tasks.");
      return;
    }
    if (loadError || workspaceError || groupingError || !workspaceReady || !linksReady) {
      toast.error("Wait for your workspace to load, or retry its connection.");
      return;
    }
    const g = goal.trim();
    if (g.length < (steering ? 2 : MAX_GOAL_MIN)) {
      toast.error("Tell MAX a little more about the task.");
      return;
    }
    setSending(true);
    try {
      if (steering && current) {
        // Change direction while MAX is still working — later steps follow it.
        const r = await api({ action: "steer", id: current.id, text: g });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          toast.error(j.error ?? "Couldn't send that to MAX.");
          return;
        }
        setGoal("");
        toast.success("MAX got it — adjusting the next steps.");
        await load();
        return;
      }
      const metadata = records.filter((r): r is MaxTaskLink => r.kind === "link");
      const parent = current ?? conversationParent(tasks, metadata, conversationId, fresh);
      const linkedGoal = goalId ?? (parent ? taskLink(parent, tasks, metadata)?.goalId : null);
      const r = await api({
        action: "create",
        goal: g,
        ...(parent ? { parentId: parent.id } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(linkedGoal ? { goalId: linkedGoal } : {}),
        ...(files.length ? { inputs: files } : {}),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409 && Array.isArray(j.needApps)) {
        setNeed(j.needApps);
        return;
      }
      if (r.status === 429 || r.status === 403) {
        setUpgrade(j.error ?? "MAX's free tasks for today are used up.");
        return;
      }
      if (!r.ok) {
        toast.error(j.error ?? "Couldn't start MAX.");
        return;
      }
      setNeed([]);
      setGoal("");
      setFiles([]);
      setSel(j.task.id);
      setFresh(false);
      await load();
    } catch {
      toast.error("Couldn’t reach MAX. Your message is still here — try again.");
    } finally {
      setSending(false);
    }
  }
  async function attach(list: FileList | null) {
    if (!list?.length) return;
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    if (!uid) return;
    setUploading(true);
    try {
      for (const f of Array.from(list).slice(0, MAX_INPUTS - files.length)) {
        if (f.size > MAX_INPUT_BYTES) {
          toast.error(`${f.name} is bigger than 10 MB.`);
          continue;
        }
        const name =
          f.name
            .replace(/[^\w .\-]+/g, "_")
            .replace(/^[^\w]+/, "")
            .slice(-80) || "file.txt";
        const path = `${uid}/inputs/${crypto.randomUUID()}-${name}`;
        const { error } = await supabase.storage
          .from("max-artifacts")
          .upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (error) {
          toast.error(`Couldn't attach ${f.name}.`);
          continue;
        }
        setFiles((x) => [
          ...x,
          { name, path, mime: f.type || "application/octet-stream", size: f.size },
        ]);
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function setRepeat(id: string, repeat: "daily" | "weekly" | null) {
    try {
      const r = await api({ action: "repeat", id, repeat });
      if (r.ok) {
        toast.success(
          repeat ? `MAX will redo this ${repeat} and tell you what changed.` : "Repeat turned off.",
        );
        load();
      } else toast.error("Couldn't change the repeat.");
    } catch {
      toast.error("Couldn’t reach MAX to change the repeat.");
    }
  }
  async function shareLink(t: Task): Promise<string | null> {
    let shareId = t.share_id;
    if (!shareId) {
      const r = await api({ action: "share", id: t.id, on: true });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.shareId) {
        toast.error(j.error ?? "Couldn't make a share link.");
        return null;
      }
      shareId = j.shareId as string;
      load();
    }
    return shareUrl(`/max/share/${shareId}`);
  }
  async function share(t: Task) {
    const url = await shareLink(t);
    if (!url) return;
    try {
      if (navigator.share && !wide)
        await navigator.share({
          title: "MAX result",
          text: employeeLabel(t.goal).slice(0, 100),
          url,
        });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Share link copied — anyone with it can read this result.");
      }
    } catch {
      /* closed the share sheet */
    }
  }
  async function taskAction(
    action: "pause" | "resume" | "cancel" | "steer",
    id: string,
    text?: string,
  ) {
    try {
      const r = await api({ action, id, ...(text ? { text } : {}) });
      if (!r.ok) {
        const j = await r.json();
        toast.error(j.error ?? "Couldn’t change this task.");
        return;
      }
      toast.success(
        action === "pause"
          ? "Paused."
          : action === "resume"
            ? "Resumed."
            : action === "cancel"
              ? "Stopped."
              : "MAX got the new direction.",
      );
      await load();
    } catch {
      toast.error("Couldn’t reach MAX. Try again.");
    }
  }
  async function stop(id: string) {
    await taskAction("cancel", id);
  }
  async function remove(id: string) {
    const files = tasks.find((x) => x.id === id)?.artifacts ?? [];
    const { error } = await supabase.from("max_tasks").delete().eq("id", id);
    if (error) {
      toast.error("Couldn’t remove that task.");
      return;
    }
    if (files.length) {
      const { error: storageError } = await supabase.storage
        .from("max-artifacts")
        .remove(files.map((f) => f.path));
      if (storageError) toast.error("The task was deleted, but some files could not be removed.");
    }
    setTasks((t) => t.filter((x) => x.id !== id));
    if (sel === id) setSel(null);
  }

  const composer = (
    <div>
      {need.length > 0 && (
        <div className="mb-2 rounded-2xl border border-aura/50 bg-aura/10 p-3">
          <p className="text-[13px]">
            This task needs your{" "}
            {need
              .map((n) =>
                n === "google_mail"
                  ? "Gmail"
                  : n === "google_calendar"
                    ? "Google Calendar"
                    : "Google Drive",
              )
              .join(" & ")}
            . Connect once — MAX reads it, and asks you before sending or creating anything.
          </p>
          <GoogleApps
            only={need}
            onConnected={(left) => {
              setNeed(left);
              if (!left.length) {
                toast.success("Connected — starting your task.");
                void send();
              }
            }}
          />
        </div>
      )}
      <div className="max-composer rounded-lg border border-border bg-card p-3 focus-within:border-aura/50">
        {files.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-2 pt-1">
            {files.map((f) => (
              <span
                key={f.path}
                className="flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-2.5 pr-1 text-[11px]"
              >
                <FileText className="h-3 w-3 text-aura" />
                <span className="max-w-[140px] truncate">{f.name}</span>
                <Button
                  variant="ghost"
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((x) => x.filter((y) => y.path !== f.path))}
                  className="rounded-full p-0.5 hover:bg-muted"
                >
                  <X className="h-3 w-3" />
                </Button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={inputRef}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          rows={1}
          maxLength={2000}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              window.matchMedia("(min-width: 1024px)").matches
            ) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={
            steering
              ? "Change direction or add details…"
              : current
                ? "Ask a follow-up…"
                : "What would you like to get done?"
          }
          aria-label="Task for MAX"
          className="block max-h-[180px] w-full resize-none bg-transparent px-3 py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-1 px-1 pb-1">
          {!steering && (
            <>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => attach(e.target.files)}
                accept=".csv,.xlsx,.xls,.json,.txt,.md,.pdf,.docx,.pptx,.png,.jpg,.jpeg"
              />
              <Button
                variant="ghost"
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading || files.length >= MAX_INPUTS}
                aria-label="Attach files"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted/50 hover:text-foreground disabled:opacity-40"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
              </Button>
            </>
          )}
          <DictationMic value={goal} onChange={setGoal} />
          <span className="min-w-0 flex-1 truncate px-1 text-[11px] text-muted-foreground">
            {steering ? (
              "New instruction"
            ) : current ? (
              "Follow-up"
            ) : goal.length > 1500 ? (
              <span className="text-aura">{goal.length} / 2000</span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-aura" />
                MAX <span className="mx-1 text-border">/</span> Ultra
                <span className="ml-2 hidden text-[10px] text-muted-foreground/70 lg:inline">
                  · Enter to start
                </span>
              </span>
            )}
          </span>
          <Button
            variant="ghost"
            type="button"
            onClick={send}
            disabled={
              signedIn !== true ||
              !!loadError ||
              !!workspaceError ||
              groupingError ||
              !workspaceReady ||
              !linksReady ||
              sending ||
              uploading ||
              goal.trim().length < (steering ? 2 : MAX_GOAL_MIN)
            }
            aria-label={steering ? "Send instruction" : "Start task"}
            className="max-send flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground transition disabled:opacity-40"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : steering ? (
              <Navigation className="h-4 w-4" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );

  const newTask = () => {
    setFresh(true);
    void navigate({ to: ".", search: (prev) => ({ ...prev, task: undefined, tab: "chat" }) });
    setShowList(false);
    setGoal("");
    setGoalId(null);
    inputRef.current?.focus();
  };
  const pickIdea = (g: string) => {
    setFresh(true);
    setGoalId(null);
    void navigate({ to: ".", search: (prev) => ({ ...prev, task: undefined, tab: "chat" }) });
    setGoal(g);
    setHub(false);
    setShowList(false);
  };
  const openTask = (id: string) => {
    setFresh(false);
    const t = tasks.find((t) => t.id === id);
    const chat = t
      ? (taskLink(
          t,
          tasks,
          records.filter((r): r is MaxTaskLink => r.kind === "link"),
        )?.conversationId ?? null)
      : null;
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, chat: chat ?? undefined, task: id, tab: "chat" }),
    });
    setShowList(false);
    setHub(false);
  };

  const conversations = records.filter((r): r is MaxConversation => r.kind === "conversation");
  const objectives = records.filter((r): r is MaxObjective => r.kind === "goal");
  const links = records.filter((r): r is MaxTaskLink => r.kind === "link");
  const visibleTasks =
    groupingError || !linksReady ? [] : conversationTasks(tasks, links, conversationId);
  const active = tasks.filter((t) => isActive(t.status));
  const finished = tasks.filter((t) => t.status === "done");
  const upcoming = maxScheduledTasks(tasks);
  const openHub = (tab: string) => {
    if (tab === "apps") {
      setPane("connectors");
      setShowList(false);
      return;
    }
    setHubTab(tab);
    setHub(true);
  };
  const title = conversations.find((c) => c.id === conversationId)?.title ?? "Main conversation";
  async function createConversation() {
    setFresh(false);
    const title = conversationTitle.trim();
    if (!title) return;
    setWorkspaceBusy(true);
    try {
      const j = await workspace({ op: "save", record: { kind: "conversation", title } });
      if (j.record) {
        setRecords((r) => [j.record!, ...r]);
        void navigate({
          to: ".",
          search: (prev) => ({ ...prev, chat: j.record!.id, task: undefined, tab: "chat" }),
        });
        setConversationDialog(false);
        setConversationTitle("");
        setShowList(false);
      }
    } catch {
      /* The workspace request already shows its error. Keep the name for retry. */
    } finally {
      setWorkspaceBusy(false);
    }
  }
  async function saveRecord(record: WorkspaceRecord, id?: string) {
    try {
      const j = await workspace({ op: "save", record, ...(id ? { id } : {}) });
      if (!j.record) return false;
      setRecords((r) => [j.record!, ...r.filter((x) => x.id !== j.record!.id)]);
      return true;
    } catch {
      return false;
    }
  }
  async function deleteRecord(id: string) {
    try {
      await workspace({ op: "delete", id });
      setRecords((r) =>
        r
          .filter((x) => x.id !== id)
          .map((x) =>
            x.kind === "link"
              ? {
                  ...x,
                  conversationId: x.conversationId === id ? null : x.conversationId,
                  goalId: x.goalId === id ? null : x.goalId,
                }
              : x,
          ),
      );
      setRules((r) => r.filter((x) => x.id !== id));
      if (goalId === id) setGoalId(null);
      if (conversationId === id) {
        setConversationId(null);
        setSel(null);
      }
      return true;
    } catch {
      return false;
    }
  }
  async function saveRule(text: string, id?: string) {
    try {
      const j = await workspace({ op: "rule", text, ...(id ? { id } : {}) });
      if (!j.rule) return false;
      setRules((r) => [j.rule!, ...r.filter((x) => x.id !== j.rule!.id)]);
      return true;
    } catch {
      return false;
    }
  }
  const navigatePane = (value: string) => {
    setPane(value);
    setShowList(false);
  };
  const navigation = (
    <nav aria-label="MAX navigation" className="mx-navigation">
      {MAX_NAV.map(({ id, label, Icon }) => (
        <Link
          key={id}
          to="/max"
          search={(prev) => ({ ...prev, tab: id })}
          className={pane === id ? "mx-nav-active" : ""}
          aria-current={pane === id ? "page" : undefined}
          onClick={() => { setVoiceOpen(false); setShowList(false); }}
        >
          <Icon size={19} />
          <span>{label}</span>
          {id === "feed" && active.length > 0 && <small>{active.length}</small>}
        </Link>
      ))}
    </nav>
  );
  const rail = (
    <>
      <Link to="/max" search={{ tab: "chat" }} className="mx-product">
        <AuraMaxBrand size={43} />
        <span>
          <strong>MAX</strong>
          <small>by Neuron</small>
        </span>
        <span className="mx-product-tag">PERSONAL AI</span>
      </Link>
      <Button className="mx-new" variant="outline" onClick={newTask}>
        <Plus size={16} />
        New task<span>↗</span>
      </Button>
      {navigation}
      <button
        type="button"
        className={`mx-rail-connectors ${pane === "connectors" ? "mx-nav-active" : ""}`}
        onClick={() => openHub("apps")}
      >
        <Link2 size={18} />
        Connectors
        <ChevronRight size={14} />
      </button>
      <button
        type="button"
        className={`mx-rail-connectors ${pane === "browser" ? "mx-nav-active" : ""}`}
        onClick={() => openBrowser()}
      >
        <Globe size={18} />
        Open browser
        <ChevronRight size={14} />
      </button>
      <button
        type="button"
        className="mx-create-space"
        onClick={() => {
          setConversationDialog(true);
          setShowList(false);
        }}
      >
        <Plus size={18} />
        Create a space
      </button>
      <button type="button" className="mx-rail-connectors" onClick={() => { setShowList(false); openHub("upcoming"); }}>
        <Bell size={18} />Reminders<ChevronRight size={14} />
      </button>
      <div className="mx-rail-divider" />
      <div className="mx-rail-caption">
        YOUR SPACES
        <button
          type="button"
          aria-label="New side chat"
          onClick={() => setConversationDialog(true)}
        >
          <Plus size={15} />
        </button>
      </div>
      <button
        type="button"
        className={`mx-conversation ${!conversationId ? "mx-current" : ""}`}
        onClick={() => {
          void navigate({
            to: ".",
            search: (prev) => ({ ...prev, chat: undefined, task: undefined, tab: "chat" }),
          });
          setShowList(false);
          setFresh(false);
          setGoalId(null);
          setGoal("");
          setFiles([]);
        }}
      >
        <MessageSquare size={15} />
        <span>Main conversation</span>
      </button>
      <div className="mx-conversations">
        {conversations.map((c) => (
          <div key={c.id} className="mx-conversation-row">
            <button
              type="button"
              className={`mx-conversation ${conversationId === c.id ? "mx-current" : ""}`}
              onClick={() => {
                void navigate({
                  to: ".",
                  search: (prev) => ({ ...prev, chat: c.id, task: undefined, tab: "chat" }),
                });
                setFresh(false);
                setGoalId(null);
                setGoal("");
                setFiles([]);
                setShowList(false);
              }}
            >
              <MessageSquare size={15} />
              <span>{c.title}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete conversation ${c.title}`}
              onClick={() => {
                if (
                  window.confirm(
                    "Remove this side chat? Its tasks and files will stay in your main conversation.",
                  )
                )
                  void deleteRecord(c.id);
              }}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
      <div className="mx-rail-bottom">
        <button
          type="button"
          className="mx-status-launch"
          onClick={() => {
            setHubTab("activity");
            setHub(true);
          }}
        >
          <AuraMaxBrand size={30} />
          <span>
            <strong>Your MAX</strong>
            <small>
              {active.length ? `${active.length} tasks in progress` : "Ready when you are"}
            </small>
          </span>
          <ChevronDown size={15} />
        </button>
        <Link to="/" className="mx-back">
          <ArrowLeft size={14} />
          AURA account
        </Link>
      </div>
    </>
  );
  if (signedIn === null)
    return (
      <div className="max-workspace mx-signin" role="status">
        <AuraMaxBrand size={72} />
        <p>Opening your MAX workspace…</p>
        <Loader2 size={18} />
      </div>
    );
  if (signedIn === false)
    return (
      <div className="max-workspace mx-signin">
        <AuraMaxBrand size={100} />
        <span className="mx-eyebrow">NEURON / MAX</span>
        <h1>Your ambition.<br />A little more possible.</h1>
        <p>A personal workspace for research, analysis and work that moves forward.</p>
        <Link to="/" className="mx-signin-button">
          Continue with your AURA account<ArrowRight size={17} />
        </Link>
        <small>One account. Your MAX tasks, kept privately.</small>
      </div>
    );
  return (
    <div className="max-workspace mx-app" data-pane={pane}>
      <AuraUpgradeModal
        open={upgrade !== null}
        initial="AURA Ultra"
        reason={upgrade || undefined}
        onOpenChange={(v) => {
          if (!v) setUpgrade(null);
        }}
      />
      <aside className="mx-sidebar">{rail}</aside>
      <main className="mx-main">
        <header className="mx-header">
          <Button
            variant="ghost"
            size="icon"
            className="mx-menu-button"
            aria-label="Open MAX menu"
            onClick={() => setShowList(true)}
          >
            <Menu size={19} />
          </Button>
          <div className="mx-breadcrumb">
            <button
              type="button"
              className="mx-agent-status"
              aria-label="Open MAX status"
              onClick={() => { setHubTab("activity"); setHub(true); }}
            >
              <AuraMaxBrand size={46} />
              <span>MAX {active.length > 0 && <small>{active.length} working</small>}</span>
            </button>
          </div>
          <div className="mx-header-actions">
            <Button variant="ghost" size="icon" aria-label="Talk to MAX" onClick={() => setVoiceOpen(true)}><Phone size={18} /></Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Show workspace overview"
              aria-expanded={overviewOpen}
              onClick={() => setOverviewOpen((open) => !open)}
            >
              <LayoutGrid size={18} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open MAX connectors"
              onClick={() => openHub("apps")}
            >
              <Link2 size={18} />
            </Button>
            <span className="mx-private">
              <ShieldCheck size={13} />
              Private workspace
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Install MAX"
              onClick={() => setInstallOpen(true)}
            >
              <Download size={18} />
            </Button>
          </div>
        </header>
        {(loadError || workspaceError || groupingError) && (
          <div role="alert" className="mx-error-banner">
            <span>
              {loadError ||
                workspaceError ||
                "Conversation grouping is unavailable. Retry before starting a follow-up."}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void load();
                void loadWorkspace(true);
              }}
            >
              Retry
            </Button>
          </div>
        )}
        <div className="mx-work-area">
          <div className="mx-body">
            <div className="mx-content">
              {pane === "connectors" ? (
                <AuraMaxConnectors onBrowse={openBrowser} />
              ) : pane === "browser" ? null : pane === "chat" ? (
                <div className="mx-chat">
                  <div className="mx-chat-heading">
                    <div>
                      <span className="mx-eyebrow">YOUR CONVERSATION</span>
                      <h2>{title}</h2>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setConversationDialog(true)}>
                      <Plus size={14} />
                      Side chat
                    </Button>
                  </div>
                  {current ? (
                    <>
                      <div className="mx-selected-toolbar">
                        <Button variant="ghost" size="sm" onClick={() => setSel(null)}>
                          <ArrowLeft size={14} />
                          Conversation
                        </Button>
                        <div className="mx-segment" aria-label="Progress detail">
                          {["simple", "steps", "logs"].map((d) => (
                            <button
                              type="button"
                              key={d}
                              aria-pressed={detail === d}
                              onClick={() => setDetail(d)}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                        {isActive(current.status) ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void taskAction(isPaused(current) ? "resume" : "pause", current.id)
                              }
                            >
                              {isPaused(current) ? <Play size={13} /> : <Pause size={13} />}{" "}
                              {isPaused(current) ? "Resume" : "Pause"}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => void stop(current.id)}>
                              <Square size={13} />
                              Stop
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Share task"
                              disabled={current.status !== "done"}
                              onClick={() => void share(current)}
                            >
                              <Share2 size={15} />
                            </Button>
                            {current.share_id && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  const r = await api({
                                    action: "share",
                                    id: current.id,
                                    on: false,
                                  });
                                  if (r.ok) {
                                    toast.success("Sharing turned off.");
                                    void load();
                                  } else toast.error("Couldn't stop sharing.");
                                }}
                              >
                                Revoke link
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Delete task"
                              onClick={() => {
                                if (window.confirm("Delete this task and its files?"))
                                  void remove(current.id);
                              }}
                            >
                              <Trash2 size={15} />
                            </Button>
                          </>
                        )}
                      </div>
                      <Thread
                        task={current}
                        parent={tasks.find((t) => t.id === current.parent_id) ?? null}
                        onOpen={openTask}
                        onSuggest={pickIdea}
                        onRepeat={setRepeat}
                        onLink={() => shareLink(current)}
                        detail={detail}
                      />
                    </>
                  ) : groupingError ? (
                    <div className="mx-empty">
                      <h3>Conversation history is temporarily unavailable</h3>
                      <p>
                        Your saved tasks have not changed. Retry to restore their correct
                        conversations.
                      </p>
                    </div>
                  ) : visibleTasks.length ? (
                    <div className="mx-conversation-history">
                      <p className="mx-history-note">
                        <MessageSquare size={13} />
                        Your work stays here. Open a task to see its result or add a follow-up.
                      </p>
                      {visibleTasks.map((t) => (
                        <MaxTaskCard key={t.id} task={t} onOpen={openTask} />
                      ))}
                    </div>
                  ) : (
                    <div className="mx-welcome">
                      <div className="mx-agent-intro">
                        <h1>Hi, I’m MAX.</h1>
                        <p>Your personal agent for research, plans and projects.</p>
                      </div>
                      <div className="mx-agent-intro">
                        <p>A few things we can do together:</p>
                        <ul>
                          <li>Research a question and compare sources.</li>
                          <li>Work through data, charts and documents.</li>
                          <li>Keep tasks and goals in your workspace.</li>
                        </ul>
                        <p>What would you like to work on?</p>
                      </div>
                      <div className="mx-starter-grid">
                        {[
                          {
                            Icon: Globe,
                            title: "Go deeper",
                            text: "Research with sources",
                            goal: IDEAS[5]?.g ?? "",
                          },
                          {
                            Icon: BarChart3,
                            title: "Make it add up",
                            text: "Analyse data & create charts",
                            goal: IDEAS[10]?.g ?? "",
                          },
                          {
                            Icon: CalendarDays,
                            title: "Clear my day",
                            text: "Your personal morning brief",
                            goal: IDEAS[3]?.g ?? "",
                          },
                        ].map((x) => (
                          <button type="button" key={x.title} onClick={() => pickIdea(x.goal)}>
                            <x.Icon size={19} />
                            <strong>{x.title}</strong>
                            <small>{x.text}</small>
                            <ArrowRight size={14} />
                          </button>
                        ))}
                      </div>
                      <div className="mx-home-apps">
                        <span>Connect your apps</span>
                        <div>
                          {[
                            { id: "gmail", name: "Gmail" },
                            { id: "google-calendar", name: "Google Calendar" },
                            { id: "google-drive", name: "Google Drive" },
                            { id: "notion", name: "Notion" },
                            { id: "github", name: "GitHub" },
                            { id: "slack", name: "Slack" },
                          ].map((app) => (
                            <button
                              type="button"
                              key={app.id}
                              aria-label={`Explore ${app.name} connection`}
                              onClick={() => openHub("apps")}
                            >
                              <AuraMaxAppIcon id={app.id} name={app.name} />
                            </button>
                          ))}
                          <button type="button" aria-label="Explore all connectors" onClick={() => openHub("apps")}>
                            <Plus size={19} />
                          </button>
                        </div>
                      </div>
                      <p className="mx-welcome-note">
                        <ShieldCheck size={13} />
                        Built around your ambition. Important actions stay in your hands.
                      </p>
                    </div>
                  )}
                </div>
              ) : pane === "feed" ? (
                <>
                  <MaxFeed tasks={tasks} goals={objectives} links={links} loaded={signedIn === true && workspaceReady && !workspaceError && !loadError} onGoals={() => setPane("goals")} onOpen={openTask} onBrief={() => pickIdea(IDEAS[3]?.g ?? "")} />
                  <AuraMaxReminders reminders={records.filter((r): r is MaxReminder => r.kind === "reminder")} signedIn={signedIn === true} onSave={saveRecord} onDelete={deleteRecord} />
                </>
              ) : pane === "goals" ? (
                <MaxGoals
                  goals={objectives}
                  tasks={tasks}
                  links={links}
                  onSave={saveRecord}
                  onDelete={deleteRecord}
                  onOpen={openTask}
                  onStart={(g) => {
                    setFresh(true);
                    setGoalId(g.id);
                    void navigate({
                      to: ".",
                      search: (prev) => ({
                        ...prev,
                        chat: undefined,
                        task: undefined,
                        tab: "chat",
                      }),
                    });
                    setGoal(
                      `Help me make progress on this goal: ${g.title}\nContext: ${g.notes}\nSuggest and complete the next concrete research or planning task.`,
                    );
                  }}
                />
              ) : pane === "library" ? (
                <MaxLibrary
                  tasks={tasks}
                  query={query}
                  type={fileType}
                  onQuery={setQuery}
                  onType={setFileType}
                  onOpen={openTask}
                />
              ) : (
                <>
                  <MaxSectionTitle
                    eyebrow="A SPARK IS ALL IT TAKES"
                    title="What could we do today?"
                    description="Start with a direction. Make it yours. MAX does the work — you set the ambition."
                  />
                  <div className="mx-idea-tabs">
                    {GROUPS.map((g) => (
                      <button
                        type="button"
                        key={g.name}
                        aria-pressed={group === g.name}
                        onClick={() => setGroup(g.name)}
                      >
                        <g.Icon size={16} />
                        {GROUP_INFO[g.name]?.label}
                      </button>
                    ))}
                  </div>
                  <p className="mx-idea-description">{GROUP_INFO[group]?.desc}</p>
                  {group === "DIGITAL EMPLOYEES" ? (
                    <EmployeeDesk onStart={pickIdea} setups={records.filter((r) => r.kind === "employee")} canSave={signedIn === true && workspaceReady && !workspaceMore && !workspaceError} onSave={saveRecord} />
                  ) : (
                    <div className="mx-ideas-grid">
                      {IDEAS.filter((x) =>
                        GROUPS.find((g) => g.name === group)?.items.includes(x.t),
                      ).map((x, i) => {
                        const Icon = [Globe, BarChart3, FileText, CalendarDays][i % 4] ?? Globe;
                        return (
                          <button
                            type="button"
                            key={x.t}
                            className="mx-idea-card"
                            onClick={() => pickIdea(x.g)}
                          >
                            <span className="mx-idea-number">0{i + 1}</span>
                            <Icon size={26} />
                            <h2>{x.t}</h2>
                            <p>{IDEA_SUBTITLE[x.t]}</p>
                            <span className="mx-idea-cta">
                              Make this yours
                              <ArrowRight size={16} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
              {(browserVisited || pane === "browser") && (
                <div hidden={pane !== "browser"}>
                  <AuraMaxBrowser signedIn={signedIn === true} initialGoal={browserGoal} />
                </div>
              )}
              {tasks.length > 0 && (
                <div className="mx-history-more">
                  <small>Showing {tasks.length} saved tasks</small>
                  {hasMoreTasks && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={loadingMore}
                      onClick={() => void loadMoreTasks()}
                    >
                      {loadingMore ? <Loader2 size={14} /> : <History size={14} />}Load older tasks
                    </Button>
                  )}
                </div>
              )}
            </div>
            {pane === "chat" && (
              <div className="mx-composer-dock">
                {goalId && (
                  <div className="mx-goal-context">
                    <Target size={13} />
                    Working toward {objectives.find((g) => g.id === goalId)?.title ?? "your goal"}
                    <button
                      type="button"
                      aria-label="Remove goal context"
                      onClick={() => setGoalId(null)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                {composer}
                <div className="mx-composer-caption">
                  <span>
                    <span className="mx-status-dot" />
                    Background work. Clear progress.
                  </span>
                  <span>Results can be imperfect. Check important details.</span>
                </div>
              </div>
            )}
          </div>
          <aside className="mx-overview" aria-label="Workspace overview" hidden={!overviewOpen}>
            <div className="mx-overview-title">
              <span className="mx-eyebrow">THE BIG PICTURE</span>
              <h2>Your workspace</h2>
              <p>
                {signedIn
                  ? "A clear view of your loaded work."
                  : "Your work appears after account sign-in."}
              </p>
            </div>
            <div className="mx-overview-stats">
              <div>
                <strong>{signedIn ? active.length : "—"}</strong>
                <span>In progress</span>
              </div>
              <div>
                <strong>{signedIn ? finished.length : "—"}</strong>
                <span>Completed</span>
              </div>
            </div>
            <button
              type="button"
              className="mx-overview-action"
              onClick={() => openHub("approvals")}
            >
              <ShieldCheck size={20} />
              <span>
                <strong>Your decisions</strong>
                <small>Review proposed actions</small>
              </span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="mx-overview-action"
              onClick={() => openHub("upcoming")}
            >
              <CalendarDays size={20} />
              <span>
                <strong>On the horizon</strong>
                <small>
                  {signedIn ? `${upcoming.length} scheduled reruns` : "Repeats & goal dates"}
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
            <section className="mx-overview-recent">
              <h3>Recent work</h3>
              {tasks.length ? (
                tasks.slice(0, 3).map((t) => (
                  <button type="button" key={t.id} onClick={() => openTask(t.id)}>
                    <span className="mx-status-dot" />
                    <span>
                      <strong>{employeeLabel(t.goal)}</strong>
                      <small>{statusWord(t.status)}</small>
                    </span>
                    <ChevronRight size={14} />
                  </button>
                ))
              ) : (
                <p>
                  No tasks to show yet.
                  <br />
                  Start with an idea that matters to you.
                </p>
              )}
            </section>
            <div className="mx-overview-connect">
              <Blocks size={24} />
              <h3>Bring your apps along.</h3>
              <p>Find context across your connected accounts. Choose what MAX can access.</p>
              <Button variant="outline" onClick={() => openHub("apps")}>
                Explore connectors
                <ArrowRight size={15} />
              </Button>
            </div>
            <button type="button" className="mx-overview-memory" onClick={() => openHub("memory")}>
              <Sparkles size={16} />
              Make MAX more yours
              <ArrowRight size={14} />
            </button>
          </aside>
        </div>
        <div className="mx-mobile-nav">{navigation}</div>
      </main>
      <Dialog open={showList} onOpenChange={setShowList}>
        <DialogContent
          className="max-workspace mx-dialog mx-menu-dialog"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">MAX menu</DialogTitle>
          <div className="mx-mobile-rail">{rail}</div>
        </DialogContent>
      </Dialog>
      <MaxStatusHub
        open={hub}
        onClose={() => setHub(false)}
        tab={hubTab}
        onTab={setHubTab}
        tasks={tasks}
        goals={objectives}
        rules={rules}
        onSaveRule={saveRule}
        onDelete={deleteRecord}
        onOpen={openTask}
        onStart={pickIdea}
        reminderPanel={<AuraMaxReminders reminders={records.filter((r): r is MaxReminder => r.kind === "reminder")} signedIn={signedIn === true} onSave={saveRecord} onDelete={deleteRecord} />}
        activity={
          <>
            <MissionControl tasks={tasks} onOpen={openTask} act={taskAction} />
            <section className="mx-panel-section">
              <h2>Recent activity</h2>
              {tasks.slice(0, 12).map((t) => (
                <MaxTaskCard key={t.id} task={t} onOpen={openTask} />
              ))}
            </section>
            {workspaceMore && (
              <Button variant="outline" onClick={() => void loadWorkspace(false)}>
                Load more workspace items
              </Button>
            )}
          </>
        }
      />
      <AuraMaxVoice open={voiceOpen} signedIn={signedIn === true} onClose={() => setVoiceOpen(false)} onUse={(text) => { setPane("chat"); setGoal(text); inputRef.current?.focus(); }} />
      <Dialog open={conversationDialog} onOpenChange={setConversationDialog}>
        <DialogContent className="max-workspace mx-dialog">
          <DialogTitle>Create a space</DialogTitle>
          <DialogDescription>
            A space is a dedicated conversation for a topic or project. Tasks stay linked to it;
            your working preferences remain shared. Requires a verified account and active Cloud.
          </DialogDescription>
          <label className="mx-field">
            Space name
            <input
              aria-label="Side chat name"
              value={conversationTitle}
              maxLength={120}
              onChange={(e) => setConversationTitle(e.target.value)}
              placeholder="A project, a question, a possibility…"
              onKeyDown={(e) => {
                if (e.key === "Enter") void createConversation();
              }}
            />
          </label>
          <Button
            disabled={signedIn !== true || !conversationTitle.trim() || workspaceBusy}
            onClick={() => void createConversation()}
          >
            {workspaceBusy ? <Loader2 size={15} /> : <Plus size={15} />}Create space
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={installOpen} onOpenChange={setInstallOpen}>
        <DialogContent className="max-workspace mx-dialog">
          <DialogTitle>Make room for MAX</DialogTitle>
          <DialogDescription>
            Open MAX directly from your home screen with its own icon and workspace.
          </DialogDescription>
          <AuraMaxBrand size={68} />
          {installPrompt ? (
            <Button
              onClick={async () => {
                await installPrompt.prompt();
                setInstallPrompt(null);
              }}
            >
              Install MAX
              <Download size={16} />
            </Button>
          ) : (
            <div className="mx-install-instructions">
              <p>
                <strong>iPhone / iPad:</strong> open the published MAX page in Safari, tap Share,
                then Add to Home Screen.
              </p>
              <p>
                <strong>Android / desktop:</strong> open the published MAX page, then use your
                browser's Install app or Add to Home screen option when available.
              </p>
            </div>
          )}
          <div className="mx-install-instructions">
            <p>
              <strong>Separate Android MAX:</strong> in GitHub Actions, open Build MAX APK. After a
              successful run, download MAX-apk and install MAX-debug.apk. MAX installs alongside
              AURA and opens the published MAX workspace.
            </p>
            <a
              className="mx-website-link"
              href="https://github.com/deepakpinnika60-prog/deepakaura-ai-companion/actions/workflows/build-max-apk.yml"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open MAX Android downloads
              <Download size={15} />
            </a>
            <p className="mx-footnote">
              The Android job must finish before an APK exists. This is a debug APK for testing, not
              a Play Store release. Publish the website changes first.
            </p>
          </div>
          <p className="mx-footnote">
            Uses your existing AURA account and requires internet. Account access, task storage and
            private app connections still need active Lovable Cloud.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Thread({
  task,
  parent,
  onOpen,
  onSuggest,
  onRepeat,
  onLink,
  detail = "steps",
}: {
  task: Task;
  parent: Task | null;
  onOpen: (id: string) => void;
  onSuggest: (g: string) => void;
  onRepeat: (id: string, r: "daily" | "weekly" | null) => void;
  onLink: () => Promise<string | null>;
  detail?: string;
}) {
  const steps = task.plan;
  const running = isActive(task.status);
  const doneCount = steps.filter((s) => s.status !== "pending").length;
  const activeIdx = running ? steps.findIndex((s) => s.status === "pending") : -1;
  const last = task.log[task.log.length - 1];
  const md = useMemo(() => task.result ?? "", [task.result]);
  const employee = employeeOf(task.goal);
  const queue = useMemo(() => splitHandoffs(md), [md]);

  const copy = () => {
    void navigator.clipboard?.writeText(md);
    toast.success("Copied");
  };
  const [menu, setMenu] = useState(false);
  const base = `MAX-${employeeLabel(task.goal)
    .slice(0, 40)
    .replace(/[^\w]+/g, "-")}`;
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const tables = useMemo(() => mdTables(queue.report), [queue.report]);
  const exportAs = async (kind: "md" | "docx" | "pdf" | "csv") => {
    setMenu(false);
    try {
      if (kind === "csv")
        return save(
          new Blob([tablesCsv(tables)], { type: "text/csv;charset=utf-8" }),
          `${base}.csv`,
        );
      if (kind === "md") return save(new Blob([md], { type: "text/markdown" }), `${base}.md`);
      const { buildDocx, buildPdf } = await import("@/lib/officeGen");
      const doc = mdToDoc(md, employeeLabel(task.goal));
      save(kind === "docx" ? await buildDocx(doc) : await buildPdf(doc), `${base}.${kind}`);
    } catch {
      toast.error("Couldn't make that file. Try another format.");
    }
  };

  return (
    <div className="max-thread mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      {task.parent_id && (
        <Button
          variant="ghost"
          type="button"
          onClick={() => parent && onOpen(parent.id)}
          disabled={!parent}
          className="ml-auto flex max-w-[85%] items-center gap-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
        >
          <CornerDownRight className="h-3 w-3 shrink-0 text-aura" />
          <span className="line-clamp-1">
            Follow-up to: {parent ? employeeLabel(parent.goal) : "an earlier task"}
          </span>
        </Button>
      )}
      {!running && (
        <div className="max-label flex items-center gap-2 text-aura">
          <span className="h-1.5 w-1.5 rounded-full bg-aura" />
          MAX / {statusWord(task.status)}
        </div>
      )}
      <h1 className="max-task-title border-b border-border pb-6 font-serif text-3xl leading-snug sm:text-4xl">
        {employee ? modeOf(task.goal).text : task.goal}
      </h1>
      {employee && <EmployeeBanner employee={employee} task={task} />}
      {task.inputs?.length > 0 && (
        <div className="ml-auto flex max-w-[85%] flex-wrap justify-end gap-1.5">
          {task.inputs.map((f) => (
            <span
              key={f.path}
              className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground"
            >
              <Paperclip className="h-3 w-3 text-aura" />
              {f.name}
            </span>
          ))}
        </div>
      )}
      {task.notes?.map((n) => (
        <div
          key={n.at}
          className="ml-auto flex max-w-[85%] items-start gap-2 rounded-3xl rounded-br-md border border-aura/30 bg-aura/10 px-4 py-2.5 text-sm"
        >
          <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aura" />
          <span>{n.text}</span>
        </div>
      ))}

      {(running || task.status === "done") && (
        <MaxProcess
          phases={maxPhases(steps, running)}
          running={running}
          latest={last?.text}
          ms={new Date(task.updated_at).getTime() - new Date(task.created_at).getTime()}
        />
      )}

      {detail !== "simple" && (
        <section className="max-step-panel border-y border-border py-2">
          <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3 text-sm">
            {running ? (
              <ListChecks className="h-4 w-4 text-aura" />
            ) : task.status === "done" ? (
              <Check className="h-4 w-4 text-primary" />
            ) : (
              <X className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="font-medium">{running ? "Steps" : statusWord(task.status)}</span>
            {steps.length > 0 && (
              <span className="text-xs text-muted-foreground">
                · {doneCount}/{steps.length} steps
              </span>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {ago(task.created_at)} ago
            </span>
          </div>
          {running && steps.length > 0 && (
            <div className="h-0.5 bg-muted">
              <div
                className="h-full bg-aura transition-all"
                style={{ width: `${Math.max(6, (doneCount / steps.length) * 100)}%` }}
              />
            </div>
          )}
          <ol className="space-y-0.5 p-2">
            {steps.length === 0 && running && (
              <li className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm">
                <ListChecks className="h-4 w-4 animate-pulse text-aura" />
                Planning the steps…
              </li>
            )}
            {steps.map((s, i) => {
              const a = ACTION[s.role] ?? ACTION.writer;
              const now = i === activeIdx;
              return (
                <li
                  key={s.id}
                  className={`flex items-start gap-3 rounded-xl px-2 py-2 ${now ? "bg-aura/10" : ""}`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${s.status === "done" ? "bg-primary/15" : now ? "bg-aura/20" : "bg-muted/50"}`}
                  >
                    {s.status === "done" ? (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <a.Icon
                        className={`h-3.5 w-3.5 ${now ? "animate-pulse text-aura" : "text-muted-foreground"}`}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{s.title}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {a.label}
                      {s.app ? ` · ${s.app}` : ""}
                      {s.query ? ` · “${s.query}”` : ""}
                      {s.status === "failed" ? " · skipped" : now ? " · now" : ""}
                    </span>
                    {s.role === "coder" && s.status === "done" && (s.code || s.output) && (
                      <details className="group mt-1.5">
                        <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] text-aura">
                          <ChevronDown className="h-3 w-3 transition group-open:rotate-180" />
                          Code & output
                        </summary>
                        {s.code && (
                          <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg bg-muted/60 p-2.5 font-mono text-[11px] leading-relaxed">
                            {s.code}
                          </pre>
                        )}
                        {s.output && (
                          <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-border/60 p-2.5 font-mono text-[11px] text-muted-foreground">
                            {s.output}
                          </pre>
                        )}
                      </details>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {detail === "logs" && (
        <section className="mx-raw-log" aria-label="Execution log">
          <h2>Execution log</h2>
          {task.log.length ? (
            task.log.map((l, i) => (
              <div key={`${l.at}-${i}`}>
                <time>{new Date(l.at).toLocaleTimeString("en-IN")}</time>
                <strong>{l.role}</strong>
                <p>{l.text}</p>
              </div>
            ))
          ) : (
            <p>No execution events yet.</p>
          )}
        </section>
      )}
      {task.artifacts?.length > 0 && <Files items={task.artifacts} />}

      {task.result && (
        <section className="max-result-section border-t border-border py-5">
          <div className="mb-2 flex items-center gap-1">
            <span className="text-[11px] font-medium tracking-[0.2em] text-aura">RESULT</span>
            <Button
              variant="ghost"
              type="button"
              onClick={copy}
              aria-label="Copy result"
              className="ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-muted/40"
            >
              <Copy className="h-4 w-4" />
            </Button>
            <div className="relative">
              <Button
                variant="ghost"
                type="button"
                onClick={() => setMenu((m) => !m)}
                aria-label="Download result"
                aria-expanded={menu}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/40"
              >
                <Download className="h-4 w-4" />
              </Button>
              {menu && (
                <div className="absolute right-0 top-9 z-10 w-48 overflow-hidden rounded-xl border border-border bg-popover py-1 text-sm shadow-lg">
                  {(
                    [
                      ["docx", "Word document"],
                      ["pdf", "PDF"],
                      ...(tables.length ? [["csv", "Spreadsheet (Excel)"] as const] : []),
                      ["md", "Markdown"],
                    ] as const
                  ).map(([k, l]) => (
                    <Button
                      variant="ghost"
                      key={k}
                      type="button"
                      onClick={() => exportAs(k)}
                      className="block w-full px-3 py-2 text-left hover:bg-muted/50"
                    >
                      {l}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <RichAnswer text={queue.report} />
        </section>
      )}
      {task.result && <FactCheckCard check={factCheck(task.result, steps)} />}
      {task.result && steps.some((x) => x.role === "researcher") && (
        <SourceCards items={sourceLinks(task.result)} />
      )}
      {task.status === "done" && queue.actions.length > 0 && (
        <ApprovalQueue actions={queue.actions} taskId={task.id} />
      )}
      {task.status === "done" && task.result && (
        <SendTo
          taskId={task.id}
          goal={employeeLabel(task.goal)}
          result={queue.report}
          getLink={onLink}
        />
      )}
      {task.error && (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {task.error}
        </p>
      )}

      {!running && task.suggestions?.length > 0 && (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 px-1 text-[11px] font-medium tracking-[0.2em] text-muted-foreground">
            <Sparkles className="h-3 w-3 text-aura" />
            MAX CAN DO NEXT
          </span>
          <div className="flex flex-wrap gap-2">
            {task.suggestions.map((g) => (
              <Button
                variant="ghost"
                key={g}
                type="button"
                onClick={() => onSuggest(g)}
                className="rounded-2xl border border-border bg-card/60 px-3 py-2 text-left text-[13px] transition hover:border-aura/50"
              >
                {g}
              </Button>
            ))}
          </div>
        </div>
      )}

      {!running && task.status === "done" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 px-4 py-3 text-sm">
          <Repeat className="h-4 w-4 text-aura" />
          <span className="mr-auto">
            {task.repeat
              ? `Repeats ${task.repeat}${task.next_run_at ? ` · next ${new Date(task.next_run_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}`
              : "Redo this automatically and see what changed"}
          </span>
          {(["daily", "weekly"] as const).map((r) => (
            <Button
              variant="ghost"
              key={r}
              type="button"
              onClick={() => onRepeat(task.id, task.repeat === r ? null : r)}
              aria-pressed={task.repeat === r}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition ${task.repeat === r ? "border-aura bg-aura/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {r}
            </Button>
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
    supabase.storage
      .from("max-artifacts")
      .createSignedUrls(
        items.map((a) => a.path),
        3600,
      )
      .then(({ data }) => {
        if (off || !data) return;
        setUrls(
          Object.fromEntries(
            data
              .filter((d) => d.signedUrl && d.path)
              .map((d) => [d.path as string, d.signedUrl as string]),
          ),
        );
      });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const charts = items.filter((a) => a.mime.startsWith("image/"));
  const files = items.filter((a) => !a.mime.startsWith("image/"));
  const kb = (n: number) =>
    n > 1024 * 1024 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  return (
    <section className="max-result-section border-t border-border py-5">
      <span className="text-[11px] font-medium tracking-[0.2em] text-aura">
        FILES FROM MAX'S COMPUTER
      </span>
      {charts.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {charts.map((c) => (
            <a
              key={c.path}
              href={urls[c.path]}
              target="_blank"
              rel="noreferrer"
              download={c.name}
              className="block overflow-hidden rounded-xl border border-border/60 bg-background"
            >
              {urls[c.path] ? (
                <img src={urls[c.path]} alt={c.name} className="w-full" loading="lazy" />
              ) : (
                <div className="flex aspect-video items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              )}
              <span className="block truncate px-3 py-1.5 text-[11px] text-muted-foreground">
                {c.name}
              </span>
            </a>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {files.map((f) => (
            <a
              key={f.path}
              href={urls[f.path]}
              download={f.name}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2 text-sm transition hover:border-aura/50"
            >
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

function MissionControl({
  tasks,
  onOpen,
  act,
}: {
  tasks: Task[];
  onOpen: (id: string) => void;
  act: (
    action: "pause" | "resume" | "cancel" | "steer",
    id: string,
    text?: string,
  ) => Promise<void>;
}) {
  const live = tasks.filter((t) => isActive(t.status));
  const failed = tasks.filter((t) => t.status === "failed").slice(0, 3);
  const ev = evaluateTasks(tasks);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <section className="mt-6 space-y-4 border-t border-border pt-6">
      <h2 className="flex items-center gap-2 font-serif text-2xl">
        <Activity className="h-5 w-5 text-aura" />
        Mission control
      </h2>
      {live.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Nothing running right now.</p>
      )}
      {live.map((t) => {
        const done = t.plan.filter((s) => s.status !== "pending").length;
        const total = Math.max(1, t.plan.length);
        const now = t.plan.find((s) => s.status === "pending");
        const paused = isPaused(t);
        const last = t.log[t.log.length - 1];
        const errs = t.plan.filter((s) => s.status === "failed").length;
        const mode = employeeOf(t.goal)?.title ?? modeOf(t.goal).mode;
        return (
          <div key={t.id} className="rounded-lg border border-border bg-card/40 p-4">
            <Button
              variant="ghost"
              type="button"
              onClick={() => onOpen(t.id)}
              className="block h-auto w-full whitespace-normal p-0 text-left hover:bg-transparent"
            >
              <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${paused ? "bg-muted-foreground" : "animate-pulse bg-aura"}`}
                />
                {paused ? "Paused" : statusWord(t.status)}
                {mode ? ` · ${mode}` : ""} · {done}/{t.plan.length || "?"} steps
                {errs ? ` · ${errs} failed` : ""}
              </span>
              <span className="mt-1 line-clamp-1 block text-sm">{employeeLabel(t.goal)}</span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full bg-aura transition-all"
                  style={{ width: `${(done / total) * 100}%` }}
                />
              </span>
              <span className="mt-1.5 line-clamp-1 block text-[11px] text-muted-foreground">
                {now ? `${ROLE_LABEL[now.role]}: ${now.title}` : (last?.text ?? "Planning…")}
              </span>
            </Button>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <Button
                variant="ghost"
                type="button"
                onClick={() => act(paused ? "resume" : "pause", t.id)}
                className="rounded-full border border-border px-3 py-1 hover:border-aura/60"
              >
                {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                {paused ? "Resume" : "Pause"}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  const x = window.prompt("New direction for MAX:");
                  if (x && x.trim().length >= 2) void act("steer", t.id, x.trim());
                }}
                className="rounded-full border border-border px-3 py-1 hover:border-aura/60"
              >
                Redirect
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => act("cancel", t.id)}
                className="rounded-full border border-border px-3 py-1 hover:border-destructive hover:text-destructive"
              >
                Stop
              </Button>
            </div>
          </div>
        );
      })}
      {failed.length > 0 && (
        <div className="mt-3 space-y-1">
          {failed.map((t) => (
            <Button
              variant="ghost"
              key={t.id}
              type="button"
              onClick={() => onOpen(t.id)}
              className="block w-full truncate text-left text-[11px] text-destructive"
            >
              ⚠ {employeeLabel(t.goal).slice(0, 50)} — {t.error ?? "failed"}
            </Button>
          ))}
        </div>
      )}
      {ev.finished > 0 && (
        <div className="mt-4 border-t border-border/60 pt-3">
          <span className="text-[11px] font-medium tracking-[0.2em] text-muted-foreground">
            SELF-EVALUATION
          </span>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center">
            {[
              ["Finished", pct(ev.completion)],
              ["Retries", pct(ev.retryRate)],
              ["Avg time", `${Math.round(ev.avgMinutes)}m`],
              [
                "Trend",
                ev.trend === null
                  ? "—"
                  : `${ev.trend >= 0 ? "+" : ""}${Math.round(ev.trend * 100)}%`,
              ],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-background/50 p-2">
                <span className="block font-serif text-lg text-aura">{v}</span>
                <span className="text-[10px] text-muted-foreground">{k}</span>
              </div>
            ))}
          </div>
          {ev.byMode.length > 1 && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              {ev.byMode.map((m) => `${m.mode} ${pct(m.completion)} (${m.total})`).join(" · ")}
            </p>
          )}
          {ev.weaknesses.map((w) => (
            <p key={w} className="mt-1 text-[11px] text-muted-foreground">
              • {w}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
