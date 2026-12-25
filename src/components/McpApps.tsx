import { PLUGIN_WIDGETS } from "./PluginWidgets";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, ChevronRight, Link2, Loader2, Play, Plus, RefreshCw, Search, Settings2, ShieldCheck, Trash2, MessageSquare, Check,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadPrefs } from "@/lib/auraPrefs";
import { isPublicPlugin } from "@/lib/pluginChat";
import { GoogleApps } from "@/components/MaxExtras";

type McpTool = { name: string; title?: string; description?: string; readOnly: boolean };
export type Connection = { id: string; name: string; url: string; status: "pending" | "connected" | "error"; tools: McpTool[] };

type CatalogApp = {
  id: string;
  name: string;
  url: string;
  tagline: string;
  about: string;
  category: "Popular" | "Developer" | "Productivity" | "Learning";
  domain: string; // used to load the official logo
  color: string; // fallback squircle color
  example: string;
};

/** Apps that publish an official remote MCP link. Sign-in happens on the app's own page. */
const CATALOG: CatalogApp[] = [
  { id: "lovable", domain: "lovable.dev", name: "Lovable", url: "https://mcp.lovable.dev", category: "Popular", color: "oklch(0.65 0.22 20)", tagline: "Build apps and websites by chatting", about: "Check your Lovable projects and their status from AURA.", example: "@Lovable list my projects" },
  { id: "github", domain: "github.com", name: "GitHub", url: "https://api.githubcopilot.com/mcp/", category: "Popular", color: "oklch(0.3 0.01 265)", tagline: "Repos, issues and pull requests", about: "Read your repositories, issues and pull requests. Changes always ask first.", example: "@GitHub show my open pull requests" },
  { id: "notion", domain: "notion.so", name: "Notion", url: "https://mcp.notion.com/mcp", category: "Popular", color: "oklch(0.92 0 0)", tagline: "Search and write your notes", about: "Find pages in your Notion workspace and create new notes.", example: "@Notion find my exam notes" },
  { id: "linear", domain: "linear.app", name: "Linear", url: "https://mcp.linear.app/mcp", category: "Productivity", color: "oklch(0.55 0.18 275)", tagline: "Track issues and projects", about: "See and create issues in your Linear workspace.", example: "@Linear what's assigned to me?" },
  { id: "asana", domain: "asana.com", name: "Asana", url: "https://mcp.asana.com/sse", category: "Productivity", color: "oklch(0.68 0.18 15)", tagline: "Tasks and team projects", about: "Look up and manage your Asana tasks.", example: "@Asana my tasks due this week" },
  { id: "atlassian", domain: "atlassian.com", name: "Atlassian", url: "https://mcp.atlassian.com/v1/sse", category: "Productivity", color: "oklch(0.55 0.17 255)", tagline: "Jira and Confluence", about: "Search Jira issues and Confluence pages.", example: "@Atlassian open Jira bugs" },
  { id: "sentry", domain: "sentry.io", name: "Sentry", url: "https://mcp.sentry.dev/mcp", category: "Developer", color: "oklch(0.4 0.12 300)", tagline: "App errors and crashes", about: "Read recent errors from your Sentry projects.", example: "@Sentry latest errors" },
  { id: "stripe", domain: "stripe.com", name: "Stripe", url: "https://mcp.stripe.com", category: "Developer", color: "oklch(0.58 0.2 280)", tagline: "Payments and customers", about: "Look up payments, customers and products.", example: "@Stripe today's payments" },
  { id: "deepwiki", domain: "deepwiki.com", name: "DeepWiki", url: "https://mcp.deepwiki.com/mcp", category: "Learning", color: "oklch(0.6 0.14 200)", tagline: "Understand any GitHub repo", about: "Ask questions about open-source code. No sign-in needed.", example: "@DeepWiki explain facebook/react" },
  { id: "huggingface", domain: "huggingface.co", name: "Hugging Face", url: "https://huggingface.co/mcp", category: "Learning", color: "oklch(0.83 0.16 85)", tagline: "Models, datasets and papers", about: "Search AI models, datasets and research papers.", example: "@Hugging Face find a Telugu speech model" },
  { id: "context7", domain: "context7.com", name: "Context7", url: "https://mcp.context7.com/mcp", category: "Learning", color: "oklch(0.5 0.15 150)", tagline: "Up-to-date library docs", about: "Fresh documentation for coding libraries. No sign-in needed.", example: "@Context7 Tailwind v4 setup docs" },
  { id: "canva", domain: "canva.com", name: "Canva", url: "https://api.canva.com/connect/v1/mcp", category: "Popular", color: "oklch(0.62 0.17 200)", tagline: "Designs, posters and slides", about: "Find and create Canva designs from chat.", example: "@Canva make a poster for my college fest" },
  { id: "monday", domain: "monday.com", name: "monday.com", url: "https://mcp.monday.com/mcp", category: "Productivity", color: "oklch(0.65 0.2 25)", tagline: "Boards and team work", about: "See and update items on your monday boards.", example: "@monday.com what's due today?" },
  { id: "vercel", domain: "vercel.com", name: "Vercel", url: "https://mcp.vercel.com", category: "Developer", color: "oklch(0.2 0 0)", tagline: "Deployments and projects", about: "Check deployments, logs and projects.", example: "@Vercel did my last deploy pass?" },
  { id: "supabase", domain: "supabase.com", name: "Supabase", url: "https://mcp.supabase.com/mcp", category: "Developer", color: "oklch(0.7 0.16 155)", tagline: "Databases and tables", about: "Look at your database projects and tables. Changes always ask first.", example: "@Supabase list my tables" },
  { id: "exa", domain: "exa.ai", name: "Exa Search", url: "https://mcp.exa.ai/mcp", category: "Popular", color: "oklch(0.55 0.2 265)", tagline: "Deep web search for research", about: "Finds fresh articles, papers and company pages across the web. No sign-in needed.", example: "@Exa Search latest research on solar batteries in India" },
  { id: "clickup", domain: "clickup.com", name: "ClickUp", url: "https://mcp.clickup.com/mcp", category: "Productivity", color: "oklch(0.6 0.22 300)", tagline: "Tasks, docs and goals", about: "See and create tasks and docs in your ClickUp workspace. Changes always ask first.", example: "@ClickUp what's due this week?" },
  { id: "airtable", domain: "airtable.com", name: "Airtable", url: "https://mcp.airtable.com/mcp", category: "Productivity", color: "oklch(0.75 0.16 85)", tagline: "Bases, tables and records", about: "Read and add records in your Airtable bases. Changes always ask first.", example: "@Airtable show my leads table" },
  { id: "buffer", domain: "buffer.com", name: "Buffer", url: "https://mcp.buffer.com/mcp", category: "Popular", color: "oklch(0.3 0.02 265)", tagline: "Plan social media posts", about: "Draft and schedule posts for Instagram, LinkedIn, X and more. Posting always asks first.", example: "@Buffer draft 3 LinkedIn posts for my launch" },
  { id: "mslearn", domain: "learn.microsoft.com", name: "Microsoft Learn", url: "https://learn.microsoft.com/api/mcp", category: "Learning", color: "oklch(0.6 0.15 240)", tagline: "Official Microsoft docs", about: "Answers from Microsoft's official docs. No sign-in needed.", example: "@Microsoft Learn how to use Excel XLOOKUP" },
];

const CATEGORIES: CatalogApp["category"][] = ["Popular", "Productivity", "Developer", "Learning"];

/** Shared catalog; MAX supplies its own connector interface. */
export const MCP_APP_CATALOG = CATALOG;

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

const norm = (u: string) => (u === "https://mcp.canva.com/mcp" ? "https://api.canva.com/connect/v1/mcp" : u).replace(/\/+$/, "").toLowerCase();

const logoUrl = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^(mcp|api|docs\.mcp|api\.githubcopilot)\./, ""); } catch { return ""; } };

export function AppIcon({ name, color, domain, size = 44 }: { name: string; color: string; domain?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (domain && !failed) {
    return (
      <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] bg-foreground ring-1 ring-foreground/10" style={{ width: size, height: size }}>
        <img src={logoUrl(domain)} alt={`${name} logo`} loading="lazy" onError={() => setFailed(true)} className="h-[72%] w-[72%] object-contain" />
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center justify-center rounded-[28%] font-semibold text-foreground ring-1 ring-foreground/10" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden>
      {name[0]}
    </span>
  );
}

/** ChatGPT-style Plugins store shown inside the Plugins sheet. */
/** Domain used for an app's logo: the catalog entry if known, otherwise the link's host. */
export function appLogo(url: string): { domain: string; color: string } {
  const app = CATALOG.find((a) => norm(a.url) === norm(url));
  return { domain: app?.domain ?? hostOf(url), color: app?.color ?? "oklch(0.6 0.12 290)" };
}

/** The user's connected apps, for the "Added" list in Settings → Plugins. */
export function useConnectedApps() {
  const [apps, setApps] = useState<Connection[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const headers = await authHeaders();
      if (!headers.Authorization) { if (active) setApps([]); return; }
      const res = await fetch("/api/mcp/list", { headers }).catch(() => null);
      const next = res?.ok ? ((await res.json()) as { connections: Connection[] }).connections : [];
      if (active) setApps(next);
    };
    const refresh = () => { void load(); };
    refresh();
    window.addEventListener("aura-apps-changed", refresh);
    const { data } = supabase.auth.onAuthStateChange(refresh);
    return () => { active = false; window.removeEventListener("aura-apps-changed", refresh); data.subscription.unsubscribe(); };
  }, []);
  return apps;
}

type Preview = { prompt: string; kind: "list" | "poster" | "chart" | "code" | "doc"; title: string; rows: string[]; badge?: string };
const PREVIEWS: Record<string, Preview[]> = {
  lovable: [
    { prompt: "@Lovable build me a customer support app", kind: "code", title: "support-hub.lovable.app", rows: ["Generating your codebase…", "✓ Tickets dashboard", "✓ Live chat widget"], badge: "Live" },
    { prompt: "@Lovable list my projects", kind: "list", title: "Your projects", rows: ["AURA · Published", "Portfolio · Draft", "Shop · Published"] },
  ],
  github: [
    { prompt: "@GitHub show my open pull requests", kind: "list", title: "Pull requests", rows: ["#142 feat: voice mode  +248 −36", "#139 fix: login redirect  +12 −4", "#131 docs: README  +40 −2"], badge: "3 open" },
    { prompt: "@GitHub list urgent bugs this week", kind: "list", title: "Issues", rows: ["#89 Memory leak in canvas", "#87 Crash on Android 14"], badge: "High" },
  ],
  canva: [
    { prompt: "@Canva make a poster for my college fest", kind: "poster", title: "FEST 2026", rows: ["Music · Dance · Food", "Nov 28 · Main Ground"], badge: "Edit in Canva" },
    { prompt: "@Canva 3-slide pitch deck for my startup", kind: "chart", title: "Pitch deck", rows: ["Problem", "Market", "Growth"] },
  ],
  notion: [
    { prompt: "@Notion find my exam notes", kind: "doc", title: "📘 Exam notes — Physics", rows: ["☑ Kinematics", "☑ Laws of motion", "☐ Thermodynamics"] },
    { prompt: "@Notion create a weekly plan", kind: "doc", title: "🗓 Week plan", rows: ["Mon — Gym, DSA", "Wed — Project demo", "Fri — Revision"] },
  ],
  stripe: [
    { prompt: "@Stripe today's payments", kind: "chart", title: "₹48,205 gross volume", rows: ["Mon", "Tue", "Wed", "Thu", "Fri"], badge: "+12%" },
    { prompt: "@Stripe recent customers", kind: "list", title: "Customers", rows: ["Ravi K · ₹1,999", "Priya S · ₹499", "Arjun M · ₹2,499"] },
  ],
  linear: [{ prompt: "@Linear what's assigned to me?", kind: "list", title: "My issues", rows: ["ENG-21 Onboarding flow", "ENG-18 Fix search", "ENG-12 Dark mode"], badge: "In progress" }],
  vercel: [{ prompt: "@Vercel did my last deploy pass?", kind: "code", title: "aura-prod · main", rows: ["✓ Build completed 42s", "✓ Deployed to production"], badge: "Ready" }],
  supabase: [{ prompt: "@Supabase list my tables", kind: "list", title: "public schema", rows: ["profiles · 1.2k rows", "messages · 48k rows", "orders · 320 rows"] }],
  deepwiki: [{ prompt: "@DeepWiki explain facebook/react", kind: "doc", title: "facebook/react", rows: ["Reconciler → Fiber tree", "Scheduler → priorities", "Hooks → state per fiber"] }],
  huggingface: [{ prompt: "@Hugging Face find a Telugu speech model", kind: "list", title: "Models", rows: ["ai4bharat/indic-tts ★ 2.1k", "openai/whisper-large-v3 ★ 4k"] }],
};

function Mockup({ p, color, name, domain }: { p: Preview; color: string; name: string; domain: string }) {
  if (p.kind === "poster") return (
    <span className="mt-3 flex h-40 flex-col items-center justify-center rounded-2xl text-center" style={{ background: `linear-gradient(160deg, ${color}, color-mix(in oklab, ${color} 40%, var(--primary)))` }}>
      <span className="font-serif text-3xl font-bold text-background">{p.title}</span>
      {p.rows.map((r) => <span key={r} className="text-[12px] text-background/85">{r}</span>)}
      {p.badge && <span className="mt-2 rounded-full bg-background px-3 py-1 text-[11px] font-semibold text-foreground">{p.badge}</span>}
    </span>
  );
  return (
    <span className="mt-3 flex min-h-36 flex-col gap-2 rounded-2xl bg-background/90 p-3">
      <span className="flex items-center gap-2">
        <AppIcon name={name} color={color} domain={domain} size={22} />
        <span className={`flex-1 truncate text-[12px] font-semibold text-foreground ${p.kind === "code" ? "font-mono" : ""}`}>{p.title}</span>
        {p.badge && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-background" style={{ background: color }}>{p.badge}</span>}
      </span>
      {p.kind === "chart" ? (
        <span className="flex h-20 items-end gap-2">
          {p.rows.map((r, i) => <span key={r} className="flex flex-1 flex-col items-center gap-1"><span className="w-full rounded-t-md" style={{ height: 20 + ((i * 37) % 50), background: `color-mix(in oklab, ${color} ${55 + i * 9}%, var(--background))` }} /><span className="text-[9px] text-muted-foreground">{r}</span></span>)}
        </span>
      ) : p.rows.map((r) => (
        <span key={r} className={`truncate rounded-lg px-2 py-1.5 text-[11px] text-foreground/85 ${p.kind === "code" ? "bg-foreground/5 font-mono" : p.kind === "doc" ? "" : "border border-foreground/10"}`}>{r}</span>
      ))}
    </span>
  );
}

export function McpApps({ initialOpen }: { initialOpen?: string } = {}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialOpen ?? null); // catalog id or "conn:<id>" or "custom"
  const [busy, setBusy] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, string>>({});
  const [customName, setCustomName] = useState("");
  const [customUrl, setCustomUrl] = useState("");

  const load = useCallback(async () => {
    const headers = await authHeaders();
    if (!headers.Authorization) return setSignedIn(false);
    setSignedIn(true);
    const res = await fetch("/api/mcp/list", { headers });
    if (res.ok) setConnections(((await res.json()) as { connections: Connection[] }).connections);
  }, []);

  useEffect(() => {
    void load();
    const onMsg = (ev: MessageEvent) => {
      if (ev.origin === window.location.origin && (ev.data as { type?: string })?.type === "aura-mcp") {
        void load();
        window.dispatchEvent(new Event("aura-apps-changed"));
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [load]);

  const connFor = useCallback(
    (app: CatalogApp) => connections.find((c) => norm(c.url) === norm(app.url)),
    [connections],
  );

  const connect = async (name: string, url: string): Promise<boolean | undefined> => {
    if (!signedIn) return void toast.info("Sign in to connect apps.");
    setBusy(url);
    try {
      const res = await fetch("/api/mcp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ name, url }),
      });
      const data = (await res.json()) as { status?: string; authorizationUrl?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not connect.");
      if (data.status === "api_key_required") {
        toast.info(`${name} needs an official sign-in setup. No API key is requested.`);
        return false;
      }
      if (data.status === "oauth" && data.authorizationUrl) {
        window.open(data.authorizationUrl, "aura-app-signin", "width=520,height=720,popup=yes");
        toast.info(`Finish signing in to ${name} in the popup.`);
      } else toast.success(`${name} connected`);
      await load();
      window.dispatchEvent(new Event("aura-apps-changed"));
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not connect.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async (c: Connection) => {
    try {
    const response = await fetch("/api/mcp/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ id: c.id }),
    });
    if (!response.ok) throw new Error("Could not disconnect the app. Please retry.");
    setConnections((l) => l.filter((x) => x.id !== c.id));
    window.dispatchEvent(new Event("aura-apps-changed"));
    toast.success(`${c.name} disconnected`);
    return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not disconnect the app.");
      return false;
    }
  };

  const runTool = async (c: Connection, t: McpTool) => {
    const key = `${c.id}:${t.name}`;
    const raw = window.prompt(`Details for "${t.title ?? t.name}" as JSON (leave {} for none)`, "{}");
    if (raw === null) return;
    let args: Record<string, unknown> = {};
    try {
      args = raw.trim() ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      return toast.error("That was not valid JSON.");
    }
    const askAll = loadPrefs().pluginPermission === "ask";
    if ((askAll || !t.readOnly) && !window.confirm(
      t.readOnly ? `${c.name} will read: ${t.title ?? t.name}. Allow?` : `${c.name} will make a change: ${t.title ?? t.name}. Allow?`,
    )) return;
    setRunning(key);
    try {
      const res = await fetch("/api/mcp/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ id: c.id, tool: t.name, args }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "The app returned an error.");
      setResults((r) => ({ ...r, [key]: data.text ?? "(no result)" }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Run failed.");
    } finally {
      setRunning(null);
    }
  };

  const tryInChat = (text: string) => {
    window.dispatchEvent(new CustomEvent("aura-prefill", { detail: text }));
    toast.success("Added to your message box");
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? CATALOG.filter((a) => `${a.name} ${a.tagline} ${a.category}`.toLowerCase().includes(q)) : CATALOG;
    return [...list].sort((a, b) => Number(isPublicPlugin(b.url)) - Number(isPublicPlugin(a.url)));
  }, [query]);

  const customConns = connections.filter((c) => !CATALOG.some((a) => norm(a.url) === norm(c.url)));

  if (signedIn === null) return null;

  // ---------- Detail view ----------
  const openApp = openId ? CATALOG.find((a) => a.id === openId) : undefined;
  const openConn = openId?.startsWith("conn:") ? connections.find((c) => `conn:${c.id}` === openId) : openApp && connFor(openApp);

  if (openId === "custom") {
    return (
      <Shell onBack={() => setOpenId(null)} title="Add by link">
        <p className="mb-3 text-[12px] text-muted-foreground">Public apps connect directly. Private accounts require supported sign-in.</p>
        <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="App name" className="mb-2 w-full rounded-xl border border-[color:var(--aura-lav)]/30 bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-[color:var(--aura-lav)]" />
        <input value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="https://…" className="mb-3 w-full rounded-xl border border-[color:var(--aura-lav)]/30 bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-[color:var(--aura-lav)]" />
        <button
          type="button"
          disabled={!!busy || !customName.trim() || !customUrl.trim()}
          onClick={async () => {
            if (await connect(customName.trim().slice(0, 60), customUrl.trim())) {
              setCustomName(""); setCustomUrl(""); setOpenId(null);
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-foreground py-3 text-sm font-medium text-background disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Connect
        </button>
      </Shell>
    );
  }

  if (openId && (openApp || openConn)) {
    const name = openApp?.name ?? openConn?.name ?? "App";
    const color = openApp?.color ?? "oklch(0.6 0.12 290)";
    const url = openApp?.url ?? openConn?.url ?? "";
    const c = openConn;
    const domain = openApp?.domain ?? hostOf(url);
    const dev = name.split(" ")[0];
    const prompts = [openApp?.example ?? `@${name} help me`, `@${name} ${openApp?.tagline?.toLowerCase() ?? "show what you can do"}`];
    const previews: Preview[] = (openApp && PREVIEWS[openApp.id]) ?? prompts.map((pr, i) => ({ prompt: pr, kind: i ? "doc" : "list", title: i ? name : openApp?.tagline ?? name, rows: i ? [openApp?.about ?? "Ask anything"] : [`Ask ${name} in chat`, "Results show here"] }));
    const info: [string, string, string?][] = [
      ["Capabilities", c && c.tools.some((t) => !t.readOnly) ? "Interactive and Write" : "Interactive"],
      ["Developer", dev],
      ["Website", domain, `https://${domain}`],
      ["Privacy Policy", domain, `https://${domain}`],
      ["Terms of Service", domain, `https://${domain}`],
    ];
    if (c) info.splice(2, 0, ["Actions", String(c.tools.length)]);
    return (
      <div className="mt-5 border-t border-foreground/10 pb-24 pt-3">
        <div className="mb-4 flex items-center justify-between">
          <button type="button" onClick={() => setOpenId(null)} aria-label={`Back from ${name}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/10 text-foreground"><ArrowLeft className="h-5 w-5" /></button>
          <span className="text-sm font-semibold text-foreground">{name}</span>
          {c ? (
            <button type="button" aria-label={`Disconnect ${name}`} onClick={() => { void disconnect(c).then((ok) => { if (ok) setOpenId(null); }); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/10 text-foreground"><Trash2 className="h-4 w-4" /></button>
          ) : <span className="h-10 w-10" />}
        </div>
        <AppIcon name={name} color={color} domain={domain} size={64} />
        <p className="mt-3 text-3xl font-semibold text-foreground">{name}</p>
        <p className="mb-4 text-sm text-muted-foreground">By {dev}</p>

        <div className="-mx-1 mb-4 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
          {previews.map((p, i) => (
            <div key={i} className="w-[82%] shrink-0 snap-start rounded-3xl p-4 text-left" style={{ background: `linear-gradient(140deg, color-mix(in oklab, ${color} 75%, var(--background)), color-mix(in oklab, ${color} 30%, var(--background)))` }}>
              <button type="button" onClick={() => tryInChat(p.prompt)} className="ml-auto block w-fit max-w-[90%] rounded-2xl bg-background/70 px-3 py-2 text-left text-[13px] text-foreground backdrop-blur">{p.prompt} ↗</button>
              {(() => { const Wg = openApp ? PLUGIN_WIDGETS[openApp.id]?.[i] : undefined; return Wg ? <Wg color={color} /> : <Mockup p={p} color={color} name={name} domain={domain} />; })()}
            </div>
          ))}
        </div>

        {openApp && <p className="mb-5 text-[15px] leading-relaxed text-foreground/80">{openApp.about}</p>}

        {c && (
          <div className="mb-5">
            <p className="mb-2 text-base font-semibold text-foreground">App</p>
            <div className="flex items-center gap-3">
              <AppIcon name={name} color={color} domain={domain} size={48} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">{name}</p>
                <p className="text-[12px] text-muted-foreground">{c.status === "connected" ? "Connected" : c.status === "pending" ? "Waiting for sign-in" : "Needs reconnect"}</p>
              </div>
              {c.status !== "connected" && (
                <button type="button" onClick={async () => { if (await disconnect(c)) await connect(name, url); }} className="flex items-center gap-1 text-[12px] text-primary"><RefreshCw className="h-3 w-3" /> Reconnect</button>
              )}
            </div>
          </div>
        )}

        <p className="mb-1 text-base font-semibold text-foreground">Information</p>
        <div>
          {info.map(([k, v, href]) => (
            <div key={k} className="flex border-b border-foreground/10 py-3 text-sm last:border-b-0">
              <span className="w-1/2 text-muted-foreground">{k}</span>
              {href ? <a href={href} target="_blank" rel="noreferrer" className="w-1/2 truncate text-primary">{v}</a> : <span className="w-1/2 text-foreground">{v}</span>}
            </div>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Reading runs automatically; changes always ask first</p>

        <div className="fixed inset-x-0 bottom-0 z-50 bg-gradient-to-t from-background via-background to-transparent px-6 pb-5 pt-6">
          {c ? (
            <button type="button" onClick={() => tryInChat(openApp?.example ?? `@${name} `)} className="flex w-full items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-[15px] font-semibold text-background"><MessageSquare className="h-4 w-4" /> Try in chat</button>
          ) : (
            <button type="button" disabled={!!busy} onClick={() => void connect(name, url)} className="flex w-full items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-[15px] font-semibold text-background disabled:opacity-40">
              {busy === url && <Loader2 className="h-4 w-4 animate-spin" />} {signedIn ? "Install plugin" : "Sign in to install"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------- Store view ----------
  const installed = [
    ...CATALOG.filter((a) => connFor(a)).map((a) => ({ key: a.id, name: a.name, color: a.color, domain: a.domain })),
    ...customConns.map((c) => ({ key: `conn:${c.id}`, name: c.name, color: "oklch(0.6 0.12 290)", domain: hostOf(c.url) })),
  ];

  return (
    <div className="mt-5 border-t border-[color:var(--aura-lav)]/15 pt-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-hud text-[11px] tracking-widest text-[color:var(--aura-lav)]">APPS</span>
        <button type="button" onClick={() => setOpenId("custom")} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
          <Settings2 className="h-3.5 w-3.5" /> Add by link
        </button>
      </div>

      <label className="mb-4 flex items-center gap-2 rounded-full border border-[color:var(--aura-lav)]/25 bg-background/60 px-3.5 py-2.5">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search apps" className="flex-1 bg-transparent text-sm outline-none" />
      </label>

      {!signedIn && (
        <p className="mb-4 rounded-xl border border-[color:var(--aura-lav)]/20 bg-background/50 px-3 py-2.5 text-center text-[11px] text-muted-foreground">Sign in to connect apps.</p>
      )}

      {installed.length > 0 && !query && (
        <div className="mb-5">
          <p className="mb-2 flex items-center text-sm font-semibold text-foreground">Installed <ChevronRight className="h-4 w-4" /></p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {installed.map((i) => (
              <button key={i.key} type="button" onClick={() => setOpenId(i.key)} className="flex w-16 shrink-0 flex-col items-center gap-1">
                <AppIcon name={i.name} color={i.color} domain={i.domain} size={52} />
                <span className="w-full truncate text-center text-[11px] text-foreground/85">{i.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}


      {CATEGORIES.map((cat) => {
        const apps = filtered.filter((a) => a.category === cat);
        if (!apps.length && cat !== "Popular") return null;
        return (
          <div key={cat} className="mb-5">
            <p className="mb-1 flex items-center text-sm font-semibold text-foreground">{cat} <ChevronRight className="h-4 w-4" /></p>
            <ul>
              {cat === "Popular" && signedIn && <GoogleApps rows q={query.trim()} />}
              {apps.map((a) => {
                const c = connFor(a);
                return (
                  <li key={a.id} className="flex items-center gap-3 py-2">
                    <button type="button" onClick={() => setOpenId(a.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <AppIcon name={a.name} color={a.color} domain={a.domain} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{a.name}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">{a.tagline}</span>
                        <span className="block text-[10px] text-primary">{isPublicPlugin(a.url) ? "No external login · No API key" : "Account sign-in required"}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={c ? `${a.name} connected` : `Connect ${a.name}`}
                      disabled={!!busy}
                      onClick={() => (c ? setOpenId(a.id) : void connect(a.name, a.url))}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-40"
                    >
                      {busy === a.url ? <Loader2 className="h-4 w-4 animate-spin" /> : c ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {filtered.length === 0 && <p className="py-4 text-center text-[12px] text-muted-foreground">No apps found.</p>}
    </div>
  );
}

function Shell({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-[color:var(--aura-lav)]/15 pt-3">
      <button type="button" onClick={onBack} className="mb-3 flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground" aria-label={`Back from ${title}`}>
        <ArrowLeft className="h-4 w-4" /> Apps
      </button>
      {children}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <p className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="overflow-hidden rounded-2xl border border-foreground/10 bg-background/50">{children}</div>
    </div>
  );
}
