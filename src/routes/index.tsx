import { ArtifactInlineCards, ChatArtifacts } from "@/components/ChatArtifacts";
import { detectArtifacts, ndjsonParser, type ChatArtifact } from "@/lib/chatArtifacts";
import { authHeaders } from "@/lib/authHeaders";
import { speechLocaleFor } from "@/lib/voiceLanguage";
import { requestsImageGeneration } from "@/lib/chatPictures";
import { Button } from "@/components/ui/button";
import { ChatWorkspace, type CanvasSeed } from "@/components/ChatWorkspace";
import { ChatMaxTask } from "@/components/ChatMaxTask";
import { chatTool } from "@/lib/chatWorkspace";
import { mergeArtifactRevisions } from "@/lib/artifactVersions";
import { workspaceAction } from "@/lib/workspace.functions";
import { PluginPicker } from "@/components/PluginPicker";
import { PluginResult } from "@/components/PluginResult";
import { pluginMention } from "@/lib/pluginChat";
import { wantsEmail } from "@/lib/chatMail";
import { shareUrl } from "@/lib/siteUrl";
import type { Connection } from "@/components/McpApps";
import { stripSiteCode } from "@/lib/stripSiteCode";
import { setChatThemeActive } from "@/lib/chatTheme";
import { RichAnswer } from "@/components/RichAnswer";
import { placeConceptPictures, stripConceptAnchor } from "@/lib/heroPictures";
import { ImageSketching } from "@/components/ImageSketching";
import { createFileRoute, Link } from "@tanstack/react-router";
import { memoryEnabled, hapticsEnabled, webSearchEnabled, librarySearchEnabled, loadPrefs, applyAccent, resolveTheme, PREFS_EVENT } from "@/lib/auraPrefs";
import { useServerFn } from "@tanstack/react-start";
import { retrieveKnowledge, ingestKnowledgeText } from "@/lib/rag.functions";
import { useCallback, useEffect, useRef, useState } from "react";

import { AuraLogo, AuraWordmark } from "@/components/AuraMark";
import { AdminPage } from "./admin";
import { AuraLogin } from "@/components/AuraLogin";
import { IntelligentBlock, IntelligentPending, hasIntelligent, splitIntelligent } from "@/components/IntelligentUI";
import { encodeWav } from "@/lib/wav";
import { supabase } from "@/integrations/supabase/client";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { toast } from "sonner";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Trash2, Search, User, LogOut, Settings as SettingsIcon, Send, X, Moon, Sun, EyeOff, Paperclip, Camera, Image as ImageIcon, FileText, AlertTriangle, Save, ChevronDown, Sparkles, Code2, Palette, AudioLines, Plus, ShieldCheck, Menu, Zap, Brain, Copy, ThumbsUp, ThumbsDown, Share2, MoreHorizontal, Volume2, Square, Pencil, TextSelect, Lightbulb, Compass, ArrowUp, Mic, Download, MonitorUp } from "lucide-react";
import { DictationMic } from "@/components/DictationMic";
import { AuraSidebar } from "@/components/AuraSidebar";
import { DesktopRail } from "@/components/DesktopRail";
import { HomeScreen } from "@/components/HomeScreen";
import { type Source } from "@/components/SourceCards";
import { cleanAnswerCitations } from "@/lib/auraAnswerFormat";
import { AuraProfileSheet } from "@/components/AuraProfileSheet";
import {
  AuraWorkspace,
  saveGeneratedImage,
  type WorkspaceView,
  type Plugins,
} from "@/components/AuraWorkspace";
import { Switch } from "@/components/ui/switch";
// Website-builder workspace only inside the downloaded AURA Desktop (.exe) app — Electron puts "Electron/" in its user agent.
import { deleteMyAccount } from "@/lib/account.functions";
import {
  PinLockGate,
  PinSetupDialog,
  LiveVisionOverlay,
  WaveformRing,
  PIN_KEY,
  PIN_ENABLED_KEY,
} from "@/components/AuraExtras";
import { AuraDataControls } from "@/components/AuraDataControls";
import { AccountPanel, type AccountPlan } from "@/components/AccountPanel";
import { AuraStorageSheet } from "@/components/AuraStorageSheet";
import { AuraScreenShare } from "@/components/AuraScreenShare";
import { AuraUpgradeModal, AURA_PLANS, type PaidModel } from "@/components/AuraUpgradeModal";

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
  stop: () => void;
};
import {
  PERSONA_LIST,
  resolvePersona,
  type PersonaId,
} from "@/lib/auraPersonas";
import {
  addMemory,
  createConversation,
  deleteMemory,
  extractMemory,
  listMemories,
  loadProfile,
  saveDataUrlImage,
  saveMessage,
  savePersona,
  setConversationTitle,
} from "@/lib/auraCloud";
import { imageRef, getImage } from "@/lib/imageStore";
import { loadRefPhotos, wantsSelf } from "@/lib/refPhotos";
import { OperatorCard, OperatorWatches } from "@/components/OperatorCard";
import { employeeLabel } from "@/lib/maxEmployees";
import { OperatorRoutines } from "@/components/OperatorRoutines";
import { closeOperator, OperatorHttpError, operatorProfile, reduceOperator, runOperator, type OperatorView } from "@/lib/operatorClient";
import { operatorLocked, stripOperatorPrefix, wantsOperator, type OpResume } from "@/lib/operatorCore";




export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AuraMax — AURA Autonomous AI Assistant | auramax.space" },
      { name: "description", content: "AuraMax (auramax.space) is AURA, an autonomous AI assistant by Deepak for chat, live voice, web tasks, research and meetings." },
      { property: "og:title", content: "AuraMax — AURA Autonomous AI Assistant | auramax.space" },
      { property: "og:description", content: "AuraMax (auramax.space) is AURA, an autonomous AI assistant by Deepak for chat, live voice, web tasks, research and meetings." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://auramax.space/" },
      { property: "og:site_name", content: "AuraMax" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "AuraMax — AURA Autonomous AI Assistant | auramax.space" },
      { name: "twitter:description", content: "AuraMax (auramax.space) is AURA, an autonomous AI assistant by Deepak for chat, live voice, web tasks, research and meetings." },
    ],
    links: [{ rel: "canonical", href: "https://auramax.space/" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify([
        { "@context": "https://schema.org", "@type": "WebSite", name: "AuraMax", alternateName: ["AURA", "AURA MAX", "AuraMax AI", "auramax.space"], url: "https://auramax.space/" },
        { "@context": "https://schema.org", "@type": "Organization", name: "AuraMax", alternateName: "AURA", url: "https://auramax.space/", founder: { "@type": "Person", name: "Deepak" } },
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "AuraMax", applicationCategory: "ProductivityApplication", operatingSystem: "Web, Android", url: "https://auramax.space/", offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
      ]),
    }],
  }),
  component: HomeGate,
});

function HomeGate() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const check = (e?: string | null) => setAdmin((e ?? "").toLowerCase() === "justdeepak000@gmail.com");
    supabase.auth.getSession().then(({ data }) => check(data.session?.user.email));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => check(s?.user.email));
    return () => sub.subscription.unsubscribe();
  }, []);
  return admin ? <AdminPage /> : <JarvisPage />;
}

const GUEST_LIMIT = 10;
const GUEST_COUNT_KEY = "aura.guest.message_count";
const GUEST_CHAT_KEY = "aura.guest.chat";
function readGuestCount() {
  if (typeof window === "undefined") return 0;
  const n = Number(localStorage.getItem(GUEST_COUNT_KEY) || 0);
  return Number.isFinite(n) ? n : 0;
}
type McpConfirm = { id: string; tool: string; args: Record<string, unknown>; description?: string };
type Msg = { role: "user" | "assistant"; content: string; ts: number; followups?: string[]; qualityKey?: string; turn?: string; maxTaskId?: string; imageUrl?: string; videoUrl?: string; generating?: boolean; sources?: Source[]; docName?: string; docText?: string; mcp?: { app: string; tool?: string; confirm?: McpConfirm }; operator?: OperatorView; watchesList?: boolean; routinesList?: boolean };
type State = "idle" | "listening" | "thinking" | "speaking";
type HistoryItem = { id: string; query: string; reply?: string; title?: string; ts: number; messages?: Msg[] };
const HISTORY_KEY = "jarvis.history";
const MAX_HISTORY = 100;

function JarvisPage() {
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [status, setStatus] = useState("Tap the core to begin");
  // Real work steps shown under the question while AURA answers.
  const [error, setError] = useState<string | null>(null);
  const [handsFree, setHandsFree] = useState(true);
  const [voiceSpeed, setVoiceSpeed] = useState<number>(() => {
    if (typeof window === "undefined") return 0.95;
    const v = parseFloat(localStorage.getItem("jarvis.speed") ?? "");
    return Number.isFinite(v) ? Math.min(1.3, Math.max(0.7, v)) : 0.95;
  });
  const [voicePitch, setVoicePitch] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    const v = parseInt(localStorage.getItem("jarvis.pitch") ?? "", 10);
    return Number.isFinite(v) ? Math.min(3, Math.max(-3, v)) : 0;
  });
  const [showSettings, setShowSettings] = useState(false);
  const [user, setUser] = useState<{ name: string; email: string; avatarUrl?: string | null } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const userRef = useRef(user);
  userRef.current = user;
  const [guestCount, setGuestCount] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  useEffect(() => { setGuestCount(readGuestCount()); }, []);
  /** Returns true when a guest may send; otherwise opens the sign-in modal. */
  const guestGate = useCallback(() => {
    if (userRef.current) return true;
    const n = readGuestCount();
    if (n >= GUEST_LIMIT) { setAuthOpen(true); return false; }
    try { localStorage.setItem(GUEST_COUNT_KEY, String(n + 1)); } catch { /* noop */ }
    setGuestCount(n + 1);
    return true;
  }, []);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [textInput, setTextInput] = useState("");
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const projectRef = useRef<string | null>(null);
  projectRef.current = projectId;
  const [canvasSeed, setCanvasSeed] = useState<CanvasSeed | null>(null);
  const [artifacts, setArtifacts] = useState<ChatArtifact[]>([]);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [thinkingMode, setThinkingMode] = useState(false);
  const thinkingRef = useRef(false);
  thinkingRef.current = thinkingMode;
  const workspace = useServerFn(workspaceAction);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [textInput]);
  // "Try in chat" from the Plugins store pre-fills the composer.
  useEffect(() => {
    const onPrefill = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      if (typeof t === "string") setTextInput(t);
    };
    window.addEventListener("aura-prefill", onPrefill);
    return () => window.removeEventListener("aura-prefill", onPrefill);
  }, []);
  const [auraModel, setAuraModel] = useState("AURA Lite");
  const auraModelRef = useRef(auraModel);
  auraModelRef.current = auraModel;
  if (typeof window !== "undefined") { try { localStorage.setItem("jarvis.auraModel", auraModel); } catch { /* noop */ } }
  const [paidPlans, setPaidPlans] = useState<string[]>([]);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeFor, setUpgradeFor] = useState<PaidModel>("AURA Ultra");
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>();
  /** Opens the Ultra popup, optionally saying why (e.g. today's free images are used up). */
  const askUpgrade = (reason?: string) => { setUpgradeReason(reason); setUpgradeFor("AURA Ultra"); setUpgradeOpen(true); };
  const paidPlansRef = useRef<string[]>([]);
  paidPlansRef.current = paidPlans;
  useEffect(() => {
    if (!user) { setPaidPlans([]); return; }
    supabase
      .from("aura_subscriptions")
      .select("plan,current_period_end")
      .eq("status", "active")
      .then(({ data }) => {
        const now = Date.now();
        setPaidPlans(
          (data ?? [])
            .filter((r) => new Date(r.current_period_end).getTime() > now)
            // Earlier Flash subscriptions keep their paid access under AURA Ultra.
            .map(() => "AURA Ultra"),
        );
      });
  }, [user, upgradeOpen]);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingDoc, setPendingDoc] = useState<{ name: string; text: string; file?: File } | null>(null);
  const [showAccount, setShowAccount] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinChecked, setPinChecked] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(false);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [liveVisionOpen, setLiveVisionOpen] = useState(false);
  // AURA Live is one screen: opens on the aurora (voice) view or straight into the camera.
  const [liveCam, setLiveCam] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [screenShareOpen, setScreenShareOpen] = useState(false);
  const [dataControlsOpen, setDataControlsOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView | null>(null);

  // ── Voice persona ────────────────────────────────────────────────────
  const [persona, setPersonaState] = useState<PersonaId>(() => {
    if (typeof window === "undefined") return "jarvis";
    const v = localStorage.getItem("jarvis.persona");
    return (["jarvis", "friday", "veronica", "edith"].includes(v ?? "") ? v : "jarvis") as PersonaId;
  });
  const personaRef = useRef<PersonaId>(persona);
  const setPersona = useCallback((p: PersonaId) => {
    setPersonaState(p);
    personaRef.current = p;
    try { localStorage.setItem("jarvis.persona", p); } catch { /* noop */ }
    void savePersona(p);
  }, []);
  useEffect(() => { personaRef.current = persona; }, [persona]);

  // ── Persistent memory + cloud conversation ───────────────────────────
  const memoriesRef = useRef<string[]>([]);
  const conversationIdRef = useRef<string | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  // ── RAG retrieval (user-scoped; feeds context into the existing flow) ─
  const retrieve = useServerFn(retrieveKnowledge);
  const retrieveRef = useRef(retrieve);
  const ingestText = useServerFn(ingestKnowledgeText);
  const ingestRef = useRef(ingestText);
  useEffect(() => { ingestRef.current = ingestText; }, [ingestText]);
  useEffect(() => { retrieveRef.current = retrieve; }, [retrieve]);
  const getKnowledge = useCallback(async (query: string) => {
    try {
      const res = await retrieveRef.current({ data: { query, topK: 6 } });
      return res?.chunks ?? [];
    } catch {
      return [];
    }
  }, []);

  const rememberFrom = useCallback((text: string) => {
    if (incognitoRef.current || !memoryEnabled()) return;
    const signedIn = !!userRef.current;
    const save = (list: string[]) => {
      memoriesRef.current = list.slice(0, 150);
      if (!signedIn) { try { localStorage.setItem("aura.guestMemory", JSON.stringify(memoriesRef.current)); } catch { /* noop */ } }
    };
    // Instant regex catch (English), then AI manager for any language.
    const fact = extractMemory(text);
    if (fact && !memoriesRef.current.includes(fact)) {
      save([fact, ...memoriesRef.current]);
      if (signedIn) void addMemory(fact);
    }
    void (async () => {
      try {
        const before = [...memoriesRef.current];
        const r = await fetch("/api/memory-extract", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ message: text, memories: before, auraModel: auraModelRef.current, previous: [...messagesRef.current].reverse().find((m) => m.role === "assistant")?.content?.slice(0, 600) ?? "" }),
        });
        if (!r.ok) return;
        const j = (await r.json()) as { add: string[]; delete: number[] };
        const removed = new Set(j.delete.map((i) => before[i]).filter(Boolean));
        const added = j.add.filter((a) => !before.includes(a));
        if (!removed.size && !added.length) return;
        save([...added, ...memoriesRef.current.filter((m) => !removed.has(m))]);
        if (signedIn) {
          if (removed.size) {
            const rows = await listMemories();
            await Promise.all(rows.filter((x) => removed.has(x.content)).map((x) => deleteMemory(x.id)));
          }
          for (const a of added) await addMemory(a);
        }
      } catch { /* best effort */ }
    })();
  }, []);
  const persistTurn = useCallback(
    async (role: "user" | "assistant", content: string, imageUrl?: string | null) => {
      if (incognitoRef.current || !userRef.current) return;
      try {
        if (!conversationIdRef.current) {
          conversationIdRef.current = await createConversation(content.slice(0, 60));
        }
        if (conversationIdRef.current) {
          await saveMessage(conversationIdRef.current, role, content, imageUrl ?? null);
          if (projectRef.current) await workspaceRef.current({ data: { action: "linkChat", projectId: projectRef.current, conversationId: conversationIdRef.current, name: content.slice(0, 80) } });
        }
      } catch { /* best effort */ }
    },
    [],
  );

  const [voiceReplies, setVoiceReplies] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("jarvis.voiceReplies") !== "0";
  });
  const [imageGen, setImageGen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("jarvis.imageGen") !== "0";
  });
  const voiceRepliesRef = useRef(voiceReplies);
  const imageGenRef = useRef(imageGen);
  useEffect(() => {
    voiceRepliesRef.current = voiceReplies;
    try { localStorage.setItem("jarvis.voiceReplies", voiceReplies ? "1" : "0"); } catch { /* noop */ }
  }, [voiceReplies]);
  useEffect(() => {
    imageGenRef.current = imageGen;
    try { localStorage.setItem("jarvis.imageGen", imageGen ? "1" : "0"); } catch { /* noop */ }
  }, [imageGen]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    let on = false;
    try {
      on = localStorage.getItem(PIN_ENABLED_KEY) === "1" && !!localStorage.getItem(PIN_KEY);
    } catch { /* noop */ }
    setPinEnabled(on);
    setPinUnlocked(!on);
    setPinChecked(true);
  }, []);

  const [mode, setMode] = useState<"general" | "developer" | "creative">(() => {
    if (typeof window === "undefined") return "general";
    const v = localStorage.getItem("jarvis.mode");
    return v === "developer" || v === "creative" ? v : "general";
  });
  const modeRef = useRef<"general" | "developer" | "creative">(mode);
  useEffect(() => {
    modeRef.current = mode;
    try { localStorage.setItem("jarvis.mode", mode); } catch { /* noop */ }
  }, [mode]);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return (localStorage.getItem("jarvis.theme") as "dark" | "light") || "dark";
  });
  const [incognito, setIncognito] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("jarvis.incognito") === "1";
  });
  // Settings → General: accent color and "System" appearance follow the saved choice.
  useEffect(() => {
    const p = loadPrefs();
    applyAccent(p.accent);
    if (p.appearance !== "system") return;
    setTheme(resolveTheme("system"));
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    const on = () => { if (loadPrefs().appearance === "system") setTheme(resolveTheme("system")); };
    mq?.addEventListener?.("change", on);
    return () => mq?.removeEventListener?.("change", on);
  }, []);
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("light", theme === "light");
    try { localStorage.setItem("jarvis.theme", theme); } catch { /* noop */ }
  }, [theme]);
  useEffect(() => {
    try { localStorage.setItem("jarvis.incognito", incognito ? "1" : "0"); } catch { /* noop */ }
  }, [incognito]);
  const incognitoRef = useRef(incognito);
  useEffect(() => { incognitoRef.current = incognito; }, [incognito]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw) as HistoryItem[]);
    } catch { /* noop */ }
  }, []);
  const persistHistory = useCallback((next: HistoryItem[]) => {
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* noop */ }
  }, []);
  const historyRef = useRef<HistoryItem[]>([]);
  useEffect(() => { historyRef.current = history; }, [history]);
  // One history entry per conversation thread (ChatGPT-style). A new entry is
  // only created after New Chat / Branch reset threadIdRef.
  const threadIdRef = useRef<string | null>(null);
  const addHistoryQuery = useCallback((query: string, imageUrl?: string) => {
    const now = Date.now();
    const userMsg: Msg = { role: "user", content: query, ts: now, imageUrl: incognitoRef.current ? undefined : imageRef(`u${now}`, imageUrl) };
    const current = threadIdRef.current ? historyRef.current.find((h) => h.id === threadIdRef.current) : undefined;
    if (current) {
      if (incognitoRef.current) return current.id;
      const updated: HistoryItem = { ...current, ts: now, messages: [...(current.messages ?? []), userMsg] };
      persistHistory([updated, ...historyRef.current.filter((h) => h.id !== current.id)]);
      return current.id;
    }
    const item: HistoryItem = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      query,
      ts: now,
      messages: [userMsg],
    };
    threadIdRef.current = item.id;
    if (incognitoRef.current) return item.id;
    persistHistory([item, ...historyRef.current].slice(0, MAX_HISTORY));
    return item.id;
  }, [persistHistory]);
  const generateTitle = useCallback(async (id: string, query: string, reply?: string) => {
    try {
      const res = await fetch("/api/chat-title", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
        body: JSON.stringify({ query, reply }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      const title = data.title?.trim();
      if (!title) return;
      persistHistory(historyRef.current.map((h) => (h.id === id ? { ...h, title } : h)));
    } catch { /* noop */ }
  }, [persistHistory]);
  const attachReplyToHistory = useCallback((id: string, reply: string, imageUrl?: string, details?: { qualityKey?: string; maxTaskId?: string }) => {
    if (incognitoRef.current) return;
    const existing = historyRef.current.find((h) => h.id === id);
    const now = Date.now();
    const aMsg: Msg = { role: "assistant", content: reply, ts: now, imageUrl: imageRef(`a${now}`, imageUrl), ...details };
    persistHistory(historyRef.current.map((h) => (h.id === id ? { ...h, reply: h.reply ?? reply, messages: [...(h.messages ?? []), aMsg] } : h)));
    if (existing && !existing.title) void generateTitle(id, existing.query, reply);
  }, [persistHistory, generateTitle]);
  /** Device tasks are not saved in history: drop the last user turn (and the thread if it only held that). */
  const dropTaskFromHistory = useCallback((id: string) => {
    const h = historyRef.current.find((x) => x.id === id);
    if (!h) return;
    const msgs = (h.messages ?? []).slice(0, -1);
    if (!msgs.length) {
      if (threadIdRef.current === id) threadIdRef.current = null;
      persistHistory(historyRef.current.filter((x) => x.id !== id));
    } else persistHistory(historyRef.current.map((x) => (x.id === id ? { ...x, messages: msgs } : x)));
  }, [persistHistory]);
  const syncThread = useCallback((msgs: Msg[]) => {
    const id = threadIdRef.current;
    if (!id || incognitoRef.current) return;
    persistHistory(historyRef.current.map((h) => (h.id === id ? { ...h, messages: msgs } : h)));
  }, [persistHistory]);
  const disablePin = useCallback(() => {
    try {
      localStorage.removeItem(PIN_KEY);
      localStorage.removeItem(PIN_ENABLED_KEY);
    } catch { /* noop */ }
    setPinEnabled(false);
    setPinUnlocked(true);
  }, []);
  const startNewChat = useCallback(() => {
    setMessages([]);
    setArtifacts([]);
    setArtifactsOpen(false);
    setPendingImage(null);
    setTextInput("");
    setError(null);
    conversationIdRef.current = null;
    threadIdRef.current = null;
    setStatus("New session — tap the core or type to begin");
    setState("idle");
  }, []);

  // Pull persona + long-term memory from the cloud once signed in.
  useEffect(() => {
    if (!user) {
      try { memoriesRef.current = JSON.parse(localStorage.getItem("aura.guestMemory") || "[]"); } catch { /* noop */ }
      return;
    }
    let alive = true;
    void (async () => {
      const profile = await loadProfile();
      if (alive && profile?.persona) {
        setPersonaState(profile.persona);
        personaRef.current = profile.persona;
      }
      const mem = await listMemories();
      if (alive) memoriesRef.current = mem.map((m) => m.content);
    })();
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    let mounted = true;
    const applySession = (session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]) => {
      if (!mounted) return;
      const recovering =
        typeof window !== "undefined" && sessionStorage.getItem("jarvis.recovery") === "1";
      if (session?.user && !recovering) {
        const email = session.user.email ?? "operator";
        const meta = session.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string } | undefined;
        const fromEmail = (() => {
          let s = (email.split("@")[0] || "").toLowerCase().replace(/[^a-z]/g, "");
          s = s.replace(/^(just|iam|itss|its|im|mr|ms|the|real|official)/, "") || s;
          return s ? s[0].toUpperCase() + s.slice(1) : "Friend";
        })();
        const name = meta?.full_name || meta?.name || fromEmail;
        setUser({ name, email, avatarUrl: meta?.avatar_url ?? null });
      } else {
        setUser(null);
      }
      setAuthReady(true);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => applySession(session));
    supabase.auth.getSession().then(({ data }) => applySession(data.session));
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  const voiceSpeedRef = useRef(voiceSpeed);
  const voicePitchRef = useRef(voicePitch);
  useEffect(() => {
    voiceSpeedRef.current = voiceSpeed;
    if (typeof window !== "undefined") localStorage.setItem("jarvis.speed", String(voiceSpeed));
  }, [voiceSpeed]);
  useEffect(() => {
    voicePitchRef.current = voicePitch;
    if (typeof window !== "undefined") localStorage.setItem("jarvis.pitch", String(voicePitch));
  }, [voicePitch]);

  // Recording refs
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nodeRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const recogRef = useRef<SpeechRec | null>(null);
  const recogTextRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const messagesRef = useRef<Msg[]>([]);
  // Guest chat lives on this device until sign-in, then moves into the account.
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      try { localStorage.setItem(GUEST_CHAT_KEY, JSON.stringify(messages.map(({ role, content, ts }) => ({ role, content, ts })))); } catch { /* noop */ }
      return;
    }
    setAuthOpen(false);
    let saved: Msg[] = [];
    try { saved = JSON.parse(localStorage.getItem(GUEST_CHAT_KEY) || "[]"); } catch { /* noop */ }
    try { localStorage.removeItem(GUEST_CHAT_KEY); } catch { /* noop */ }
    if (!saved.length) return;
    void (async () => {
      try {
        const id = await createConversation((saved.find((m) => m.role === "user")?.content || "Guest chat").slice(0, 60));
        if (!id) return;
        for (const m of saved) await saveMessage(id, m.role, m.content, null);
        if (messagesRef.current.length && !conversationIdRef.current) conversationIdRef.current = id;
      } catch { /* best effort */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authReady, messages]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // VAD refs
  const speechDetectedRef = useRef(false);
  const silenceStartRef = useRef<number | null>(null);
  const autoStopRef = useRef<(() => void) | null>(null);
  const handsFreeRef = useRef(handsFree);
  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  // Spoken output is reserved for Live Voice / Live Vision. Typed chat on the
  // home screen stays silent (text-only), like a normal chat app.
  const liveModeRef = useRef(false);
  useEffect(() => {
    liveModeRef.current = liveVisionOpen;
  }, [liveVisionOpen]);

  // Guards against overlapping mic sessions, the main source of the
  // "voice stops working after a while" behaviour.
  const listeningRef = useRef(false);
  const stoppingRef = useRef(false);


  // Voice-activity thresholds (tuned to ignore background noise)
  const SPEECH_THRESHOLD = 0.06;      // must exceed to count as voice
  const SPEECH_FRAMES_REQUIRED = 5;   // sustained frames of voice before "speaking"
  const MIN_SPEECH_MS = 350;          // minimum voice duration to accept
  const SILENCE_MS = 340;
  const MAX_RECORD_MS = 15000;
  const IDLE_TIMEOUT_MS = 6000;       // give up if no speech detected at all

  const speechFramesRef = useRef(0);
  const speechStartRef = useRef<number | null>(null);

  const stopMeter = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const startMeter = (analyser: AnalyserNode) => {
    const data = new Uint8Array(analyser.frequencyBinCount);
    const startedAt = performance.now();
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const lvl = Math.min(1, Math.sqrt(sum / data.length) * 3);
      setLevel(lvl);

      const now = performance.now();
      // Voice activity detection — require sustained energy to count as speech.
      if (lvl > SPEECH_THRESHOLD) {
        speechFramesRef.current += 1;
        if (speechFramesRef.current >= SPEECH_FRAMES_REQUIRED) {
          if (!speechDetectedRef.current) {
            speechDetectedRef.current = true;
            speechStartRef.current = now;
          }
          silenceStartRef.current = null;
        }
      } else {
        speechFramesRef.current = Math.max(0, speechFramesRef.current - 1);
        if (speechDetectedRef.current) {
          if (silenceStartRef.current == null) silenceStartRef.current = now;
          else if (now - silenceStartRef.current > SILENCE_MS) {
            autoStopRef.current?.();
            return;
          }
        } else if (now - startedAt > IDLE_TIMEOUT_MS) {
          // No voice detected in the initial window — abandon this session.
          autoStopRef.current?.();
          return;
        }
      }
      if (now - startedAt > MAX_RECORD_MS && speechDetectedRef.current) {
        autoStopRef.current?.();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const startListening = useCallback(async () => {
    // A second session while one is already open leaves an orphaned mic
    // stream behind and the assistant slowly stops responding.
    if (listeningRef.current || stoppingRef.current) return;
    listeningRef.current = true;
    // Stop any barge-in monitor still holding the microphone.
    bargeInRef.current?.();
    setError(null);
    speechDetectedRef.current = false;
    silenceStartRef.current = null;
    speechFramesRef.current = 0;
    speechStartRef.current = null;
    try {

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AC: typeof AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyserRef.current = analyser;
      const node = ctx.createScriptProcessor(4096, 1, 1);
      nodeRef.current = node;
      chunksRef.current = [];
      node.onaudioprocess = (e) => {
        chunksRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      source.connect(analyser);
      source.connect(node);
      node.connect(ctx.destination);
      recogTextRef.current = "";
      recogRef.current = null;
      setState("listening");
      setStatus("Listening… speak now");
      startMeter(analyser);
    } catch {
      listeningRef.current = false;
      setError("Microphone access denied. Enable it in your browser.");
      setState("idle");
    }
  }, []);

  const stopListeningAndSend = useCallback(async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    listeningRef.current = false;
    stopMeter();
    const hadSpeech = speechDetectedRef.current;
    const speechDurationMs =
      speechStartRef.current != null ? performance.now() - speechStartRef.current : 0;
    const ctx = ctxRef.current;
    const stream = streamRef.current;
    const node = nodeRef.current;
    const chunks = chunksRef.current;
    node?.disconnect();
    stream?.getTracks().forEach((t) => t.stop());
    const sampleRate = ctx?.sampleRate ?? 48000;
    await ctx?.close();
    ctxRef.current = null;
    streamRef.current = null;
    nodeRef.current = null;
    analyserRef.current = null;
    stoppingRef.current = false;
    setLevel(0);


    // Reject sessions where no real voice was detected, or the voice was too short.
    if (!chunks.length || !hadSpeech || speechDurationMs < MIN_SPEECH_MS) {
      setState("idle");
      setStatus(handsFreeRef.current ? "Listening for your voice…" : "Tap the core to speak");
      if (handsFreeRef.current) setTimeout(() => void startListening(), 300);
      return;
    }
    const blob = encodeWav(chunks, sampleRate);
    if (blob.size < 2048) {
      setState("idle");
      setStatus("Didn't catch that.");
      if (handsFreeRef.current) setTimeout(() => void startListening(), 400);
      return;
    }

    setState("thinking");
    setStatus("Transcribing…");
    try {
      // Free on-device recognition first; paid STT only if the browser has none.
      const rec = recogRef.current;
      recogRef.current = null;
      let userText = "";
      if (rec) {
        try { rec.stop(); } catch { /* noop */ }
        await new Promise((r) => setTimeout(r, 350));
        userText = recogTextRef.current.trim();
      } else {
        const form = new FormData();
        form.append("file", blob, "recording.wav");
        const sttRes = await fetch("/api/stt", { method: "POST", body: form, headers: await usageAuthHeaders() });
        if (!sttRes.ok) throw new Error(`STT ${sttRes.status}`);
        const sttData = (await sttRes.json()) as { text?: string };
        userText = (sttData.text ?? "").trim();
      }
      if (!userText) {
        setState("idle");
        setStatus("Didn't catch that.");
        if (handsFreeRef.current) setTimeout(() => void startListening(), 400);
        return;
      }

      if (!guestGate()) { setState("idle"); setStatus("Sign in to keep chatting"); return; }
      const nextMsgs: Msg[] = [...messagesRef.current, { role: "user", content: userText, ts: Date.now() }];
      setMessages(nextMsgs);
      setStatus("Thinking…");
      const historyId = addHistoryQuery(userText);
      rememberFrom(userText);
      void persistTurn("user", userText);

      // Intercept image-generation requests.
      const vidPrompt = extractVideoPrompt(userText);
      if (vidPrompt) {
        setStatus("Thinking about your video…");
        setMessages((m) => [...m, { role: "assistant", content: "", generating: true, ts: Date.now() }]);
        try {
          const headers = { "Content-Type": "application/json", ...(await usageAuthHeaders()) };
          const res = await fetch("/api/generate-video", { method: "POST", headers, body: JSON.stringify({ prompt: vidPrompt }) });
          const job = (await res.json().catch(() => ({}))) as { provider?: string; id?: string; error?: string };
          if (res.status === 429) askUpgrade(job.error);
          if (!res.ok || !job.provider || !job.id) throw new Error(job.error === "VIDEO_NOT_CONFIGURED" ? "Video making isn't set up yet." : job.error || "Video servers are busy. Try again soon.");
          setStatus("Making your video… this takes 1–3 minutes");
          let url = "";
          for (let i = 0; i < 80 && !url; i++) {
            await new Promise((r) => setTimeout(r, 5000));
            const p = (await (await fetch(`/api/generate-video?provider=${encodeURIComponent(job.provider)}&id=${encodeURIComponent(job.id)}`, { headers })).json()) as { status?: string; url?: string };
            if (p.status === "failed") throw new Error("The video couldn't be made. Try a different description.");
            if (p.status === "done" && p.url) url = p.url;
          }
          if (!url) throw new Error("The video is taking too long. Please try again.");
          const reply = `Here is your video of ${vidPrompt}.`;
          setMessages((m) => [...m.filter((x) => !x.generating), { role: "assistant", content: reply, videoUrl: url, ts: Date.now() }]);
          attachReplyToHistory(historyId, reply);
          void persistTurn("assistant", `${reply}\n\n[Watch video](${url})`);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Video generation failed.";
          setMessages((m) => [...m.filter((x) => !x.generating), { role: "assistant", content: `I couldn't make that video. ${msg}`, ts: Date.now() }]);
        }
        setState("idle"); setStatus("Tap the core to speak");
        return;
      }
      const imgPrompt = imageGenRef.current ? extractImagePrompt(userText) : null;
      if (imgPrompt) {
        setStatus("Thinking about your image…");
        setMessages((m) => [...m, { role: "assistant", content: "", generating: true, ts: Date.now() }]);
        try {
          setTimeout(() => setStatus("Generating image…"), 900);
          const res = await fetch("/api/generate-image", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
            body: JSON.stringify({ prompt: imgPrompt, refs: wantsSelf(userText) ? loadRefPhotos() : undefined }),
          });
          const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
          if (res.status === 429 && !data.image) askUpgrade(data.error);
          if (!res.ok && !data.image) throw new Error(data.error || "Image servers are busy right now. Please try again in a minute.");
          if (!data.image) throw new Error(data.error || "No image returned");
          saveGeneratedImage(data.image, imgPrompt);
          void saveDataUrlImage(data.image, imgPrompt);
          const reply = `Here is your image of ${imgPrompt}, sir.`;
          setMessages((m) => [
            ...m.filter((x) => !x.generating),
            { role: "assistant", content: reply, imageUrl: data.image, ts: Date.now() },
          ]);
          attachReplyToHistory(historyId, reply, data.image);
          void persistTurn("assistant", reply, data.image);
          setState("speaking");
          setStatus("Rendering…");
          await speak(reply);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Image generation failed.";
          setError(msg);
          setMessages((m) => [
            ...m.filter((x) => !x.generating),
            { role: "assistant", content: `I couldn't generate that image, sir. ${msg}`, ts: Date.now() },
          ]);
        }
        setState("idle");
        if (handsFreeRef.current) { setStatus("Listening…"); void startListening(); }
        else setStatus("Tap the core to speak");
        return;
      }

      // Intercept device / launcher commands (open sites, call contacts, etc.)
      const commandReply: string | null = null; // app-opening shortcuts removed
      if (commandReply) {
        setMessages((m) => [...m, { role: "assistant", content: commandReply, ts: Date.now() }]);
        dropTaskFromHistory(historyId);
        setState("speaking");
        setStatus("Executing…");
        await speak(commandReply);
        setState("idle");
        if (handsFreeRef.current) {
          setStatus("Listening…");
          void startListening();
        } else {
          setStatus("Tap the core to speak");
        }
        return;
      }

      const chatRes = await fetch("/api/jarvis-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
        body: JSON.stringify({
          messages: nextMsgs.slice(-12),
          mode: modeRef.current,
          persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
          auraModel: auraModelRef.current,
          memories: memoryEnabled() ? memoriesRef.current : [],
          voice: true,
          grounding: false,
        }),
      });

      if (!chatRes.ok) {
        if (chatRes.status === 429) { const f = await chatRes.json().catch(() => ({})) as { error?: string; limit?: string }; if (f.limit) askUpgrade(f.error); throw new Error(f.error || "Rate limited. Try again in a moment."); }
        if (chatRes.status === 402) throw new Error("AI credits exhausted. Add credits in Settings.");
        const failure = await chatRes.json().catch(() => ({})) as { error?: string };
        throw new Error(failure.error || `Chat ${chatRes.status}`);
      }
      const chatData = (await chatRes.json()) as { reply?: string };
      const reply = (chatData.reply ?? "").trim();
      if (!reply) {
        setState("idle");
        setStatus("No response. Tap to try again.");
        return;
      }
      setMessages((m) => [...m, { role: "assistant", content: reply, ts: Date.now() }]);
      attachReplyToHistory(historyId, reply);
      void persistTurn("assistant", reply);

      setState("speaking");
      setStatus("Responding…");
      await speak(reply);
      setState("idle");
      if (handsFreeRef.current) {
        setStatus("Listening…");
        void startListening();
      } else {
        setStatus("Tap the core to speak");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      setError(msg);
      setState("idle");
      setStatus("Tap the core to speak");
    }
  }, [startListening, addHistoryQuery, attachReplyToHistory, getKnowledge]);

  useEffect(() => {
    autoStopRef.current = stopListeningAndSend;
  }, [stopListeningAndSend]);

  const stopGenerating = useCallback(() => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
    setState("idle");
    setStatus("Tap the core to speak");
  }, []);

  const operatorAbortRef = useRef<AbortController | null>(null);
  const operatorRunRef = useRef<Promise<void> | null>(null);
  /** Runs (or resumes) one Web Operator task inside the assistant message stamped `ts`. */
  const driveOperator = async (ts: number, input: { goal: string; resume?: OpResume; approve?: boolean; takeover?: boolean; grab?: boolean; steer?: string }, historyId?: string) => {
    // Take control / new instruction mid-task: let the previous run wind down first (same cloud browser).
    await operatorRunRef.current;
    const ctrl = new AbortController();
    operatorAbortRef.current = ctrl;
    let finishRun = () => {};
    operatorRunRef.current = new Promise<void>((r) => { finishRun = r; });
    const patch = (f: (v: OperatorView) => OperatorView, content?: string) =>
      setMessages((m) => m.map((x) => (x.ts === ts && x.operator ? { ...x, operator: f(x.operator), ...(content !== undefined ? { content } : {}) } : x)));
    patch((v) => ({ ...v, running: true, handoff: undefined, error: undefined, stopped: false }));
    setState("thinking");
    setStatus("Working on the web…");
    try {
      await runOperator({ ...input, profile: operatorProfile(userRef.current) }, (e) => {
        patch((v) => reduceOperator(v, e), e.type === "done" ? e.text : undefined);
        if (e.type === "done") {
          if (historyId) attachReplyToHistory(historyId, e.text);
          void persistTurn("assistant", e.text);
        }
      }, ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) patch((v) => ({ ...v, running: false, stopped: ctrl.signal.reason !== "redirect" }));
      else {
        if (e instanceof OperatorHttpError && e.status === 403) { setUpgradeFor("AURA Ultra"); setUpgradeOpen(true); }
        if (e instanceof OperatorHttpError && e.status === 401) setAuthOpen(true);
        patch((v) => ({ ...v, running: false, error: e instanceof Error ? e.message : "Web Operator failed." }));
      }
    }
    patch((v) => (v.running ? { ...v, running: false } : v));
    // A task paused for the user (approve / take control) isn't "unfinished" — the card says what's needed.
    if (ctrl.signal.reason !== "redirect") setMessages((m) => m.map((x) => (x.ts === ts && x.operator && !x.content && !x.operator.handoff ? { ...x, content: `(Web task not finished: ${input.goal})` } : x)));
    if (operatorAbortRef.current === ctrl) operatorAbortRef.current = null;
    finishRun();
    setState("idle");
    setStatus("Tap the core to speak");
  };
  const driveOperatorRef = useRef(driveOperator);
  driveOperatorRef.current = driveOperator;
  // A MAX approval card ("Approve & run on the web") opens AURA with /?operator=… — start that Web Operator task once.
  const operatorHandoffDone = useRef(false);
  useEffect(() => {
    if (!authReady || operatorHandoffDone.current) return;
    const url = new URL(window.location.href);
    const goal = url.searchParams.get("operator")?.trim().slice(0, 600);
    if (!goal) return;
    if (!user) { setAuthOpen(true); return; }
    operatorHandoffDone.current = true;
    url.searchParams.delete("operator");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    const ts = Date.now();
    setMessages((m) => [...m, { role: "user", content: goal, ts: ts - 1 }, { role: "assistant", content: "", ts, operator: { goal, steps: [], running: true } }]);
    void driveOperatorRef.current(ts, { goal });
  }, [authReady, user]);
  // Price/ticket watch alerts found by the hourly checker show up the next time AURA opens.
  useEffect(() => {
    if (!user?.email) return;
    void supabase.from("operator_watches").select("id,alert").eq("seen", false).not("alert", "is", null).then(({ data }) => {
      if (!data?.length) return;
      for (const w of data) toast(w.alert ?? "Watch update", { description: "AURA Web Operator", duration: 12000 });
      void supabase.from("operator_watches").update({ seen: true }).in("id", data.map((d) => d.id));
    });
    // MAX tasks that finished since the last visit: in-app banner + phone notification.
    const since = localStorage.getItem("aura_max_seen") ?? new Date(Date.now() - 864e5).toISOString();
    localStorage.setItem("aura_max_seen", new Date().toISOString());
    void supabase.from("max_tasks").select("id,goal,status").in("status", ["done", "failed"]).gt("updated_at", since).limit(5).then(({ data }) => {
      for (const t of data ?? []) {
        const title = t.status === "done" ? "MAX finished your task" : "MAX couldn't finish";
        toast(`${t.status === "done" ? "🎉" : "⚠️"} ${title}`, { description: employeeLabel(t.goal).slice(0, 80), duration: 15000, action: { label: "View", onClick: () => { window.location.href = `/max?task=${t.id}`; } } });
        try { if (document.hidden && Notification.permission === "granted") new Notification(title, { body: employeeLabel(t.goal).slice(0, 120), tag: t.id }); } catch { /* unsupported */ }
      }
    });
    // Results of routines AURA ran by itself while the app was closed.
    void supabase.from("operator_routines").select("id,goal,last_result").eq("seen", false).not("last_result", "is", null).then(({ data }) => {
      if (!data?.length) return;
      for (const r of data) {
        toast(`Routine ready: ${r.goal.slice(0, 70)}`, {
          description: "AURA ran this for you",
          duration: 15000,
          action: { label: "View", onClick: () => setMessages((m) => [...m, { role: "assistant", content: `**Routine · ${r.goal}**\n\n${r.last_result ?? ""}`, ts: Date.now() }]) },
        });
      }
      void supabase.from("operator_routines").update({ seen: true }).in("id", data.map((d) => d.id));
    });
  }, [user?.email]);

  const sendUserMessage = useCallback(async (raw: string, imageUrl?: string, doc?: { name: string; text: string; file?: File }) => {
    const userText = raw.trim();
    if (!userText && !imageUrl) return;
    if (!guestGate()) return;
    setError(null);
    const dataFile = doc?.file && /\.(csv|json|xlsx|xls)$/i.test(doc.name) ? doc.file : undefined;
    if (dataFile && !userRef.current) { setAuthOpen(true); return; }
    if (doc && !dataFile) {
      const r = await fetch("/api/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
        body: JSON.stringify({ kind: "file" }),
      }).catch(() => null);
      if (r && !r.ok) {
        const d = (await r.json().catch(() => ({}))) as { error?: string };
        if (r.status === 429) askUpgrade(d.error); else toast.error(d.error || "File limit reached for today.");
        return;
      }
    }
    const userMsg: Msg = { role: "user", content: userText || (doc ? "" : "(image attached)"), ts: Date.now(), imageUrl, ...(doc ? { docName: doc.name, docText: doc.text } : {}) };
    const nextMsgs: Msg[] = [...messagesRef.current, userMsg];
    setMessages(nextMsgs);
    setState("thinking");
    setStatus(doc ? "Reading document…" : "Thinking…");
    const historyId = addHistoryQuery(imageUrl ? userText || "(image attached)" : doc ? `[${doc.name}] ${userText}` : userText, imageUrl);
    rememberFrom(userText);
    void persistTurn("user", doc ? `📎 ${doc.name}\n${userText}` : userText || "(image attached)", imageUrl ?? null);
    if (imageUrl) void saveDataUrlImage(imageUrl, userText || "chat-image");
    if (doc && !dataFile && !incognitoRef.current) void ingestRef.current({ data: { name: doc.name, text: doc.text } }).catch(() => {});

    if (!imageUrl && !doc && userRef.current && wantsEmail(userText)) {
      setStatus("Writing your email…");
      let reply: string;
      try {
        const res = await fetch("/api/chat-mail", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ text: userText }) });
        const d = (await res.json().catch(() => ({}))) as { to?: string[]; subject?: string; body?: string; error?: string; needsGoogle?: boolean };
        if (res.ok && d.to) reply = `✓ Sent from your Gmail to **${d.to.join(", ")}**\n\n**Subject:** ${d.subject}\n\n${d.body}`;
        else if (d.needsGoogle) reply = "To send emails from chat, connect your Gmail first: open **Plugins**, tap **Gmail → Connect**, then ask me again.";
        else reply = d.error || "I couldn't send that email.";
      } catch { reply = "I couldn't reach Gmail. Please try again."; }
      setMessages((m) => [...m, { role: "assistant", content: reply, ts: Date.now() }]);
      attachReplyToHistory(historyId, reply);
      void persistTurn("assistant", reply);
      setState("idle"); setStatus("Tap the core to speak");
      return;
    }

    const tool = !imageUrl && !doc ? chatTool(userText) : null;
    if (tool) {
      if (!userRef.current) { setAuthOpen(true); setState("idle"); return; }
      let reply = "";
      let maxTaskId: string | undefined;
      try {
        if (tool.tool === "max") {
          const res = await fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ action: "create", goal: tool.goal }) });
          const data = await res.json() as { task?: { id: string }; error?: string };
          if (!res.ok || !data.task) throw new Error(data.error || "Couldn't start MAX.");
          maxTaskId = data.task.id; reply = `MAX started your research. [Open task](/max?task=${maxTaskId})`;
        } else if (tool.tool === "meetings") {
          reply = `[Open meeting](/meetings?meeting=${encodeURIComponent(tool.goal)})`;
        } else {
          setLiveCam(false); setLiveVisionOpen(true); reply = "Live voice opened. Camera stays off.";
        }
        setMessages(m => [...m, { role: "assistant", content: reply, ts: Date.now(), ...(maxTaskId ? { maxTaskId } : {}) }]);
        attachReplyToHistory(historyId, reply, undefined, maxTaskId ? { maxTaskId } : {});
        void persistTurn("assistant", reply);
      } catch (e) { setError(e instanceof Error ? e.message : "Couldn't start this task."); }
      finally { setState("idle"); setStatus("Tap the core to speak"); }
      return;
    }

    if (userText.startsWith("@") && !imageUrl && !doc) {
      try {
        const headers = await authHeaders();
        const list = await fetch("/api/mcp/list", { headers });
        if (!list.ok) throw new Error("Could not load your connected apps. Please sign in again.");
        const { connections } = await list.json() as { connections: Connection[] };
        const mention = pluginMention(userText, connections);
        if (!mention || mention.app.status !== "connected") throw new Error("Connect this app in Plugins first, then choose it using @.");
        if (!mention.prompt) throw new Error(`What would you like ${mention.app.name} to do?`);
        setStatus(`Using ${mention.app.name}…`);
        const res = await fetch("/api/mcp/agent", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ id: mention.app.id, prompt: mention.prompt }) });
        const data = await res.json() as { reply?: string; ran?: string; error?: string; needsConfirm?: boolean; tool?: string; args?: Record<string, unknown>; description?: string };
        if (!res.ok) throw new Error(data.error || "The app could not complete your request.");
        const reply = data.reply ?? "Please approve this app action.";
        setMessages((m) => [...m, { role: "assistant", content: reply, ts: Date.now(), mcp: { app: mention.app.name, tool: data.ran, ...(data.needsConfirm && data.tool ? { confirm: { id: mention.app.id, tool: data.tool, args: data.args ?? {}, description: data.description } } : {}) } }]);
        attachReplyToHistory(historyId, reply);
        void persistTurn("assistant", reply);
      } catch (e) {
        setMessages((m) => [...m, { role: "assistant", content: e instanceof Error ? e.message : "Plugin request failed.", ts: Date.now() }]);
      } finally { setState("idle"); setStatus("Tap the core to speak"); }
      return;
    }

    // If no image/document is attached, allow image-generation and command routing.
    if (!imageUrl && !doc) {
      const imgPrompt = imageGenRef.current ? extractImagePrompt(userText) : null;
      if (imgPrompt) {
        setStatus("Generating image…");
        setMessages((m) => [...m, { role: "assistant", content: "", generating: true, ts: Date.now() }]);
        try {
          const res = await fetch("/api/generate-image", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
            body: JSON.stringify({ prompt: imgPrompt, refs: wantsSelf(userText) ? loadRefPhotos() : undefined }),
          });
          const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
          if (res.status === 429 && !data.image) askUpgrade(data.error);
          if (!res.ok && !data.image) throw new Error(data.error || "Image servers are busy right now. Please try again in a minute.");
          if (!data.image) throw new Error(data.error || "No image returned");
          saveGeneratedImage(data.image, imgPrompt);
          void saveDataUrlImage(data.image, imgPrompt);
          const reply = `Here is your image of ${imgPrompt}, sir.`;
          setMessages((m) => [...m.filter((x) => !x.generating), { role: "assistant", content: reply, imageUrl: data.image, ts: Date.now() }]);
          attachReplyToHistory(historyId, reply, data.image);
          void persistTurn("assistant", reply, data.image);
          setState("speaking");
          setStatus("Rendering…");
          await speak(reply);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Image generation failed.";
          setError(msg);
          setMessages((m) => [...m.filter((x) => !x.generating), { role: "assistant", content: `I couldn't generate that image, sir. ${msg}`, ts: Date.now() }]);
        }
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }

      if (/^\s*(show\s+)?(my\s+)?(watches|watch\s*list|price\s+watches)\s*\??\s*$|నా\s*వాచ్/i.test(userText)) {
        setMessages((m) => [...m, { role: "assistant", content: "Your web watches:", ts: Date.now(), watchesList: true }]);
        dropTaskFromHistory(historyId);
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }
      if (/^\s*(\/routines|(show\s+)?(my\s+)?routines|routine\s*list)\s*\??\s*$|నా\s*రొటీన్/i.test(userText)) {
        setMessages((m) => [...m, { role: "assistant", content: "Your routines — AURA runs these by itself:", ts: Date.now(), routinesList: true }]);
        dropTaskFromHistory(historyId);
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }
      if (operatorLocked(userText, auraModelRef.current)) {
        setMessages((m) => [...m, { role: "assistant", content: "Web Operator is an **AURA Ultra** feature. Switch the model to AURA Ultra and send it again.", ts: Date.now() }]);
        dropTaskFromHistory(historyId);
        if (!paidPlansRef.current.includes("AURA Ultra")) { setUpgradeFor("AURA Ultra"); setUpgradeOpen(true); }
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }
      if (wantsOperator(userText, auraModelRef.current)) {
        const goal = stripOperatorPrefix(userText) || userText;
        const ts = Date.now();
        setMessages((m) => [...m, { role: "assistant", content: "", ts, operator: { goal, steps: [], running: true } }]);
        await driveOperatorRef.current(ts, { goal }, historyId);
        return;
      }

      const commandReply: string | null = null; // app-opening shortcuts removed
      if (commandReply) {
        setMessages((m) => [...m, { role: "assistant", content: commandReply, ts: Date.now() }]);
        dropTaskFromHistory(historyId);
        setState("speaking");
        setStatus("Executing…");
        await speak(commandReply);
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }
    }

    const requestKey = crypto.randomUUID();
    setArtifactsOpen(false);
    const responseTs = Date.now();
    // A reply that failed or came back empty must not leave a blank bubble (sources arrive before text).
    const dropBlankReply = () => setMessages((m) => m.filter((x) => !(x.ts === responseTs && x.role === "assistant" && !x.content.trim())));
    const started = performance.now();
    let firstMs: number | null = null;
    let provider: string | null = null;
    let model: string | null = null;
    const saveQuality = (outcome: "success" | "failed" | "cancelled") => {
      if (!userRef.current || incognitoRef.current) return;
      void workspaceRef.current({ data: { action: "quality", key: requestKey, tier: auraModelRef.current, provider, model, firstMs, durationMs: Math.round(performance.now() - started), outcome } }).catch(() => {});
    };
    try {
      // Build API payload — convert the last user message to content blocks when an image is attached.
      // Documents stay in context for follow-ups, but only the latest one carries full text.
      const lastDocIdx = nextMsgs.map((m) => !!m.docText).lastIndexOf(true);
      const lastAssistantIdx = nextMsgs.map((m) => m.role === "assistant").lastIndexOf(true);
      const apiMessages = nextMsgs.map((m, i) => {
        if (i === nextMsgs.length - 1 && imageUrl) {
          return {
            role: "user" as const,
            content: [
              { type: "text" as const, text: userText || "What is in this image?" },
              { type: "image_url" as const, image_url: { url: imageUrl } },
            ],
          };
        }
        if (m.docText && i === lastDocIdx && i < nextMsgs.length - 1) {
          // Older document turn: keep the text as reference only, so its answer format doesn't leak into new questions.
          return { role: "user" as const, content: `(Earlier I shared "${m.docName}" for reference.)\n<document name="${m.docName}">\n${m.docText}\n</document>\n\n${m.content}` };
        }
        if (m.docText && i === lastDocIdx) {
          return {
            role: "user" as const,
            content:
              `DOCUMENT INTELLIGENCE MODE. The user uploaded "${m.docName}". Answer ONLY what they asked, directly in the first sentence, in the same language/style they wrote (Telugu, Tanglish or English). ` +
              `Ground every claim in the document and cite [Page N] / [Slide N] / [Sheet N] references. ${/\b(summar|overview|analy|explain (the|this|whole)|breakdown|key points|review|vivaram|motham)/i.test(m.content) || !m.content.trim() ? 'For this summary use the structure: "Executive Summary" (3 crisp points), "Detailed Breakdown" (cited), "Key Data" (markdown table of numbers/dates found, with page refs) and "Key Takeaways". ' : "This is a direct question: answer it in 1-3 sentences with the citation, no headings or summary sections. "}For tables in the document, reproduce them as markdown tables. If the answer is not in the document, say so, then add general knowledge clearly labelled. Never invent document content.\n\n` +
              `<document name="${m.docName}">\n${m.docText}\n</document>\n\nUSER QUESTION: ${m.content}`,
          };
        }
        // Compact older built websites so the next project starts instantly.
        if (m.role === "assistant" && i < lastAssistantIdx && typeof m.content === "string" && /<\/html>/i.test(m.content)) {
          return {
            role: m.role,
            content: m.content.replace(/```html\n[\s\S]*?```/gi, (b) => `[Built website: "${b.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "site"}"]`),
          };
        }
        return { role: m.role, content: m.content };
      });
      const useLibrary = !(projectRef.current || doc || imageUrl || incognitoRef.current || !librarySearchEnabled());
      const ctrl = new AbortController();
      chatAbortRef.current = ctrl;
      const { data: sess } = await supabase.auth.getSession();
      let dataInput: { path: string; name: string } | undefined;
      if (dataFile && doc) {
        if (!sess.session) throw new Error("Sign in to analyze data.");
        if (dataFile.size > 5 * 1024 * 1024) throw new Error("Data files must be 5 MB or smaller.");
        const name = doc.name.replace(/[^\w .-]/g, "_").slice(-80);
        const path = `${sess.session.user.id}/inputs/${crypto.randomUUID()}-${name}`;
        const { error } = await supabase.storage.from("max-artifacts").upload(path, dataFile, { contentType: dataFile.type || "application/octet-stream" });
        if (error) throw new Error("Couldn't upload your private data file.");
        dataInput = { path, name };
        apiMessages[apiMessages.length - 1] = { role: "user", content: userText || `Analyze ${name}` };
      }
      const chatRes = await fetch("/api/jarvis-chat", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          ...(sess.session ? { Authorization: `Bearer ${sess.session.access_token}` } : {}),
        },
        body: JSON.stringify({
          messages: apiMessages,
          projectId: projectRef.current ?? undefined,
          mode: modeRef.current,
          persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
          memories: memoryEnabled() ? memoriesRef.current : [],
          auraModel: auraModelRef.current,
          library: useLibrary,
          stream: true,
          thinking: thinkingRef.current,
          dataInput,
          intelligentUI: true,
          incognito: incognitoRef.current,
          ...(webSearchEnabled() ? {} : { grounding: false }),
        }),
      });
      if (!chatRes.ok) {
        if (chatRes.status === 403) {
          setUpgradeFor("AURA Ultra");
          setUpgradeOpen(true);
          throw new Error("Subscription required for this model.");
        }
        if (chatRes.status === 429) { const f = await chatRes.json().catch(() => ({})) as { error?: string; limit?: string }; if (f.limit) askUpgrade(f.error); throw new Error(f.error || "Rate limited. Try again in a moment."); }
        if (chatRes.status === 402) throw new Error("AI credits exhausted.");
        const failure = await chatRes.json().catch(() => ({})) as { error?: string };
        throw new Error(failure.error || `Chat ${chatRes.status}`);
      }
      let reply = "";
      let turnReceipt: string | undefined;
      if ((chatRes.headers.get("Content-Type") ?? "").includes("ndjson") && chatRes.body) {
        const ts = responseTs;
        let sources: Msg["sources"];
        let followups: string[] = [];
        const upsert = () => {
          const content = cleanAnswerCitations(reply, sources?.length ?? 0);
          setMessages((m) => {
            // Check the list itself (not a flag) so a repeated state update can never drop the answer.
            if (!m.some((x) => x.ts === ts && x.role === "assistant")) return [...m, { role: "assistant", content, ts, sources, followups, qualityKey: requestKey, ...(turnReceipt ? { turn: turnReceipt } : {}) }];
            return m.map((x) => (x.ts === ts && x.role === "assistant" ? { ...x, content, sources, followups } : x));
          });
        };
        let terminal = false;
        let responseArtifacts: ChatArtifact[] = [];
        const parser = ndjsonParser(ev => {
          if (ev.type === "meta") { provider = ev.provider ?? null; model = ev.model ?? null; }
          else if (ev.type === "brain") { if (typeof ev.turn === "string") turnReceipt = ev.turn; }
          else if (ev.type === "sources") { sources = ev.sources; upsert(); }
          else if (ev.type === "followups") { /* suggestions hidden by user request */ }
          else if (ev.type === "status" && ev.text) setStatus(ev.text);
          else if (ev.type === "execution") {
            responseArtifacts = ev.artifacts ?? [];
            setArtifacts(previous => mergeArtifactRevisions(previous, responseArtifacts));
            reply += `**Python output**\n\n\`\`\`text\n${ev.stdout || "(No stdout)"}\n${ev.stderr || ""}\n\`\`\`\n\n`;
            for (const artifact of responseArtifacts) if (artifact.url && artifact.mime?.startsWith("image/")) reply += `![${artifact.name}](${artifact.url})\n\n`;
            upsert();
          }
          else if (ev.type === "delta" && ev.text) { firstMs ??= Math.round(performance.now() - started); reply += ev.text; setState("speaking"); upsert(); }
          else if (ev.type === "done") terminal = true;
          else if (ev.type === "error") throw new Error(ev.error || "AI request failed");
        });
        const reader = chatRes.body.getReader();
        const dec = new TextDecoder();
        try {
          for (;;) { const { value, done } = await reader.read(); if (done) break; parser.push(dec.decode(value, { stream: true })); }
          parser.push(dec.decode()); parser.finish();
          if (!terminal) throw new Error("Response interrupted. Please retry.");
        } finally { await reader.cancel().catch(() => {}); }
        const found = detectArtifacts(reply);
        if (!responseArtifacts.length && found.length) { setArtifacts(previous => mergeArtifactRevisions(previous, found)); }
        reply = cleanAnswerCitations(reply, sources?.length ?? 0).trim();
        if (!reply) {
          dropBlankReply();
          setState("idle");
          setStatus("No response. Tap to try again.");
          saveQuality("failed");
          return;
        }
      } else {
        const chatData = (await chatRes.json()) as { reply?: string; provider?: string; model?: string; turn?: string };
        if (typeof chatData.turn === "string") turnReceipt = chatData.turn;
        provider = chatData.provider ?? null; model = chatData.model ?? null; firstMs = Math.round(performance.now() - started);
        reply = (chatData.reply ?? "").trim();
        if (!reply) {
          setState("idle");
          setStatus("No response. Tap to try again.");
          saveQuality("failed");
          return;
        }
        setMessages((m) => [...m, { role: "assistant", content: reply, ts: responseTs, qualityKey: requestKey, ...(turnReceipt ? { turn: turnReceipt } : {}) }]);
      }
      saveQuality("success");
      attachReplyToHistory(historyId, reply, undefined, { qualityKey: requestKey });
      void persistTurn("assistant", reply);
      setState("speaking");
      setStatus("Responding…");
      await speak(reply);
      setState("idle");
      setStatus("Tap the core to speak");
    } catch (e) {
      saveQuality(e instanceof DOMException && e.name === "AbortError" ? "cancelled" : "failed");
      dropBlankReply();
      if (e instanceof DOMException && e.name === "AbortError") {
        setState("idle");
        setStatus("Tap the core to speak");
        return;
      }
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      setError(msg);
      setState("idle");
      setStatus("Tap the core to speak");
    }
  }, [addHistoryQuery, attachReplyToHistory]);

  // Live Vision — send a camera frame to AURA and speak the observation.
  // Screen share — AURA reads whatever is on the shared screen.
  // Shared memory for AURA Live: every voice/vision turn joins the chat and is saved.
  const liveHistory = () =>
    messagesRef.current.filter((m) => m.content && !m.generating).slice(-8).map((m) => ({ role: m.role, content: m.content }));
  const recordLive = (question: string | undefined, reply: string) => {
    const now = Date.now();
    const add: Msg[] = [];
    if (question) add.push({ role: "user", content: question, ts: now });
    if (reply) add.push({ role: "assistant", content: reply, ts: now + 1 });
    if (!add.length) return;
    setMessages((m) => [...m, ...add]);
    void (async () => {
      if (question) await persistTurn("user", question);
      if (reply) await persistTurn("assistant", reply);
    })();
  };

  const liveAsk = useCallback(async (question: string) => {
    const res = await fetch("/api/jarvis-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
      body: JSON.stringify({
        mode: modeRef.current,
        persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
        auraModel: auraModelRef.current,
        voice: true,
        memories: memoryEnabled() ? memoriesRef.current : [],
        messages: [...liveHistory(), { role: "user", content: question }],
      }),
    });
    if (!res.ok) throw new Error(`Voice ${res.status}`);
    const data = (await res.json()) as { reply?: string };
    const reply = (data.reply ?? "").trim();
    recordLive(question, reply);
    if (reply) {
      try { await speak(reply); } catch { /* noop */ }
    }
    return reply;
  }, [persistTurn]);

  const openLive = (camera: boolean) => {
    setLiveCam(camera);
    setLiveVisionOpen(true);
  };

  const analyzeScreen = useCallback(async (dataUrl: string, question?: string) => {
    const res = await fetch("/api/jarvis-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
      body: JSON.stringify({
        mode: modeRef.current,
        persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
        auraModel: auraModelRef.current,
        voice: true,
        memories: memoryEnabled() ? memoriesRef.current : [],
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "LIVE SCREEN SHARE — this is the user's screen right now. Read text, code, errors and menus exactly. Help with what they are doing: give the single next concrete step or fix. Only mention what changed or matters. One or two short spoken sentences, in the user's language." + (question ? `\n\nThe user just asked (answer this directly, in their language): "${question}"` : ""),
              },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Screen ${res.status}`);
    const data = (await res.json()) as { reply?: string };
    const reply = (data.reply ?? "").trim();
    if (reply) {
      setMessages((m) => [...m, { role: "assistant", content: reply, ts: Date.now() }]);
      void persistTurn("assistant", reply);
      try { await speak(reply); } catch { /* noop */ }
    }
    return reply;
  }, [persistTurn]);

  const analyzeFrame = useCallback(async (dataUrl: string, question?: string) => {

    const res = await fetch("/api/jarvis-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await usageAuthHeaders()) },
      body: JSON.stringify({
        mode: modeRef.current,
        persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
        auraModel: auraModelRef.current,
        voice: true,
        memories: memoryEnabled() ? memoriesRef.current : [],
        messages: [
          ...liveHistory(),
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "SIXTH SENSE MODE — you see the user's live camera. Be a hands-on expert guide: read any text, labels, menus or screens exactly; identify objects, parts, wires, components and their positions (left/right/top/bottom, colour). If the user seems to be fixing, cooking, assembling or choosing something, give the single next concrete step or the best pick (e.g. healthiest dish, which wire goes where). Warn about any safety hazard first. Reply in one or two short spoken sentences, in the user's language." + (question ? `\n\nThe user just asked (answer this directly, in their language): "${question}"` : ""),
              },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Vision ${res.status}`);
    const data = (await res.json()) as { reply?: string };
    const reply = (data.reply ?? "").trim();
    recordLive(question, reply);
    if (reply) {
      try {
        await speak(reply);
      } catch { /* noop */ }
    }
    return reply;
  }, []);




  // NOTE: We intentionally do NOT auto-start the microphone on mount.
  // Mobile browsers (iOS Safari, Android Chrome) require getUserMedia() and
  // audio playback to be initiated inside a user gesture. After login we ask
  // the user to tap the core once — from there on, hands-free chaining works
  // because the mic permission is already granted for the session.

  // Free, offline fallback voice: the browser's built-in speech synthesis.
  // Used whenever the hosted TTS is unavailable (quota/credits/rate limits).
  // ── Barge-in (talk over AURA) ────────────────────────────────────────
  // While a reply is being spoken we keep a light mic monitor running. When
  // the user starts talking, playback stops instantly and we go back to
  // listening — like interrupting a person mid-sentence.
  const bargeInRef = useRef<(() => void) | null>(null);
  // Stops whatever AURA is saying right now (used by Live Vision barge-in).
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const interruptSpeech = useCallback(() => {
    stopSpeechRef.current?.();
    try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
  }, []);
  const startBargeInMonitor = useCallback(async (onInterrupt: () => void) => {
    // Only Live Voice mode may be interrupted; elsewhere it caused AURA to cut
    // herself off on speaker bleed and room noise.
    if (!liveModeRef.current || !handsFreeRef.current) return () => {};
    if (listeningRef.current) return () => {};

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const AC: typeof AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let frames = 0;
      let raf = 0;
      let stopped = false;
      const startedAt = performance.now();
      const stop = () => {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => {});
        bargeInRef.current = null;
      };
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const lvl = Math.sqrt(sum / data.length) * 3;
        // Grace period + high threshold so AURA's own voice and room noise
        // never cut her off mid-sentence.
        const armed = performance.now() - startedAt > 1500;
        if (armed && lvl > 0.5) {
          frames += 1;
          if (frames >= 16) {
            stop();
            onInterrupt();
            return;
          }
        } else {
          frames = Math.max(0, frames - 1);
        }
        raf = requestAnimationFrame(tick);
      };

      tick();
      bargeInRef.current = stop;
      return stop;
    } catch {
      return () => {};
    }
  }, []);

  // Free, offline fallback voice: the browser's built-in speech synthesis.
  const speakWithBrowser = (text: string) =>
    new Promise<void>((resolve) => {
      const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
      if (!synth) return resolve();
      try {
        synth.cancel();
        const p = resolvePersona(personaRef.current);
        const u = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices();
        const langRe = new RegExp(p.fallback.lang, "i");
        // Telugu-script replies are spoken by a Telugu voice; the persona's English voice would garble them.
        const telugu = speechLocaleFor(text) === "te-IN";
        const preferred = telugu ? voices.find((v) => /^te/i.test(v.lang)) :
          voices.find((v) => langRe.test(v.lang) && p.fallback.match.test(v.name)) ||
          voices.find((v) => p.fallback.match.test(v.name) && /^en/i.test(v.lang)) ||
          voices.find((v) => langRe.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (preferred) u.voice = preferred;
        u.lang = preferred?.lang || (telugu ? "te-IN" : p.fallback.lang);
        u.rate = Math.min(1.3, Math.max(0.8, (voiceSpeedRef.current || 0.95) * 1.15));
        u.pitch = Math.min(2, Math.max(0.4, 1 + (voicePitchRef.current || 0) * 0.15));
        let done = false;
        const finish = () => { if (!done) { done = true; setLevel(0); resolve(); } };
        // Crude but effective level animation while the browser voice speaks.
        const iv = setInterval(() => setLevel(0.25 + Math.random() * 0.35), 120);
        const clear = () => { clearInterval(iv); finish(); };
        u.onend = clear;
        u.onerror = clear;
        void startBargeInMonitor(() => {
          try { synth.cancel(); } catch { /* noop */ }
          clear();
        });
        synth.speak(u);
      } catch {
        resolve();
      }
    });


  // `force` is for explicit user actions (Read aloud, voice preview).
  // Otherwise AURA only speaks inside Live Voice / Live Vision.
  const speak = async (rawText: string, force = false) => {
    const text = stripConceptAnchor(rawText);
    if (!voiceRepliesRef.current) return;
    if (!force && !liveModeRef.current) return;
    // Live Voice / Live Vision: free on-device voice only (no paid TTS).

    // Create the Audio element BEFORE the async fetch so mobile browsers
    // still associate playback with the recent user gesture.
    const audio = new Audio();
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";

    let res: Response;
    try {
      res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({
          text,
          persona: personaRef.current, customInstructions: (typeof window !== "undefined" ? localStorage.getItem("aura.customInstructions") : null) || undefined,
          speed: voiceSpeedRef.current,
          pitch: voicePitchRef.current,
        }),
      });
    } catch {
      await speakWithBrowser(text);
      return;
    }
    if (!res.ok) {
      // 402 (out of credits), 429 (rate limited), 403/404 (not enabled) and any
      // server error fall back to the free built-in browser voice instead of
      // surfacing an error to the user.
      console.warn(`[jarvis] hosted TTS unavailable (${res.status}); using browser voice`);
      await speakWithBrowser(text);
      return;
    }
    const blob = await res.blob();
    if (blob.size === 0) {
      await speakWithBrowser(text);
      return;
    }
    const url = URL.createObjectURL(blob);
    audio.src = url;

    // Wire analyser for the speaking visualization. If WebAudio wiring
    // fails (e.g. Safari cross-context issues), still play the audio.
    let ctx: AudioContext | null = null;
    let raf = 0;
    try {
      const AC: typeof AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      if (ctx.state === "suspended") await ctx.resume().catch(() => {});
      const src = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyser.connect(ctx.destination);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 3));
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      console.warn("[jarvis] WebAudio analyser wiring failed, playing raw audio", err);
    }

    let interrupted = false;
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => { if (!settled) { settled = true; resolve(); } };
      audio.onended = finish;
      audio.onerror = finish;
      const cut = () => {
        interrupted = true;
        try { audio.pause(); } catch { /* noop */ }
        finish();
      };
      stopSpeechRef.current = cut;
      void startBargeInMonitor(cut);
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch((err) => {
          console.warn("[jarvis] audio.play() blocked or failed", err);
          finish();
        });
      }
    });
    stopSpeechRef.current = null;
    bargeInRef.current?.();
    if (raf) cancelAnimationFrame(raf);
    setLevel(0);
    URL.revokeObjectURL(url);
    if (ctx) {
      try {
        await ctx.close();
      } catch {
        /* noop */
      }
    }
    if (interrupted) setStatus("Go ahead, I'm listening…");
  };

  const busy = state === "thinking" || state === "speaking";
  const onTap = () => {
    if (busy) return;
    if (state === "idle") startListening();
    else if (state === "listening") stopListeningAndSend();
  };

  if (!pinChecked) return null;
  if (pinEnabled && !pinUnlocked) return <PinLockGate onUnlock={() => setPinUnlocked(true)} />;
  if (!authReady) return null;
  // Real chat UI is only revealed after login; guests get a separate minimal chat.
  // No guest mode: signed-out visitors only see sign in / sign up.
  if (!user) return <AuraLogin key={authMode} initialMode={authMode} />;
  const viewUser = user;

  function restoreChat(item: HistoryItem) {
    const full = item.messages;
    const restored: Msg[] = full && full.length ? [...full] : [
      { role: "user", content: item.query, ts: item.ts },
      ...(item.reply ? [{ role: "assistant" as const, content: item.reply, ts: item.ts + 1 }] : []),
    ];
    threadIdRef.current = item.id;
    conversationIdRef.current = null;
    // Saved document turns look like "[file.pdf] question": show them as a file card again.
    for (const [i, m] of restored.entries()) {
      const doc = m.role === "user" && !m.docName ? m.content.match(/^\[([^\]\n]{1,120}\.[A-Za-z0-9]{1,5})\] ?/) : null;
      if (doc) restored[i] = { ...m, docName: doc[1], content: m.content.slice(doc[0].length) };
    }
    const shown = restored.map((m) => (m.imageUrl?.startsWith("idb:") ? { ...m, imageUrl: undefined } : m));
    messagesRef.current = shown;
    setMessages(shown);
    setStatus(item.title?.trim() || "Chat restored");
    setState("idle");
    // Load saved images from on-device storage and show them in place.
    void Promise.all(restored.map(async (m) => (m.imageUrl?.startsWith("idb:") ? { ...m, imageUrl: await getImage(m.imageUrl.slice(4)) } : m))).then((full) => {
      if (threadIdRef.current !== item.id) return;
      messagesRef.current = full;
      setMessages(full);
    });
  }

  return (
    <div id="aura-main" className={`${artifactsOpen && messages.length ? "aura-has-artifacts" : ""} relative w-full overflow-hidden text-foreground lg:pl-[264px] ${messages.length === 0 ? "h-[100dvh]" : "min-h-screen"}`}>
      {!user && (
        <button
          type="button"
          onClick={() => setAuthOpen(true)}
          className="fixed right-3 top-3 z-[60] rounded-full border border-border bg-card/80 px-4 py-1.5 text-sm font-medium text-foreground backdrop-blur hover:bg-accent"
        >
          Log in
        </button>
      )}
      {!user && guestCount >= GUEST_LIMIT - 2 && guestCount < GUEST_LIMIT && (
        <div className="fixed left-1/2 top-3 z-[60] -translate-x-1/2 rounded-full border border-border bg-card/90 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
          {GUEST_LIMIT - guestCount} free {GUEST_LIMIT - guestCount === 1 ? "message" : "messages"} left
        </div>
      )}
      {authOpen && !user && (
        <div className="fixed inset-0 z-[200] overflow-y-auto bg-background/95 backdrop-blur" role="dialog" aria-modal="true">
          <button type="button" aria-label="Close" onClick={() => setAuthOpen(false)} className="fixed right-4 top-4 z-[210] rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground hover:bg-accent">✕</button>
          {guestCount >= GUEST_LIMIT && (
            <div className="relative z-[205] mx-auto max-w-md px-6 pt-10 text-center">
              <h2 className="text-xl font-semibold text-foreground">You've reached your free guest limit</h2>
              <p className="mt-2 text-sm text-muted-foreground">Sign up or log in to continue chatting, save your conversation history, and unlock unlimited access.</p>
            </div>
          )}
          <AuraLogin key={authMode} initialMode={authMode} />
        </div>
      )}
      {/* Cosmic navy backdrop + dune horizon */}
      <ChatThemeSync active={messages.length > 0} />
      <div id="aura-chat-bg" className="pointer-events-none fixed inset-0 bg-background" />
      {/* Laptop: clean workspace top bar (mobile header below stays unchanged) */}
      {/* Header (mobile) */}
      <header className="aura-chat-header relative z-10 flex h-[68px] items-center gap-3 px-3 sm:px-8">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center text-foreground transition hover:opacity-80 lg:hidden"
        >
          <Menu className="h-6 w-6" strokeWidth={1.25} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col items-center leading-tight lg:hidden">
          <div className="flex items-center gap-2.5">
            <AuraLogo size={32} variant="home" />
            <span className="font-aura text-[17px] tracking-[0.4em] text-foreground">AURA</span>
          </div>
          <p className="mt-1 font-hud text-[6.5px] tracking-[0.5em] text-muted-foreground">AI ASSISTANT</p>
          <span className="sr-only"><ModeSwitcher mode={mode} setMode={setMode} /></span>
        </div>

        <div className="mr-auto hidden items-center gap-2 text-sm lg:flex"><span className="text-foreground">AURA</span><span className="text-muted-foreground">/</span><span className="text-muted-foreground">Chat</span></div>
        {/* Live Vision */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => openLive(true)}
            aria-label="Open live vision"
            title="Live Vision"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground backdrop-blur transition hover:bg-card active:scale-95"
          >
            <Camera className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

      </header>

      <DesktopRail
        history={history}
        onSelect={(item) => restoreChat(item as HistoryItem)}
        onDelete={(id) => persistHistory(history.filter((h) => h.id !== id))}
        onNewChat={startNewChat}
        onOpenVoice={() => openLive(false)}
        onOpenPlugins={() => setWorkspaceView("plugins")}
        onOpenProfile={() => (user ? setProfileSheetOpen(true) : setAuthOpen(true))}
        onUpgrade={() => { setUpgradeFor("AURA Ultra"); setUpgradeOpen(true); }}
        isUltra={paidPlans.includes("AURA Ultra")}
        name={viewUser.name}
        avatarUrl={viewUser.avatarUrl}
      />
      <AuraSidebar
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        history={history}
        query={historyQuery}
        setQuery={setHistoryQuery}
        onDelete={(id) => persistHistory(history.filter((h) => h.id !== id))}
        onRename={(id, title) => persistHistory(history.map((h) => (h.id === id ? { ...h, title } : h)))}
        onClear={() => persistHistory([])}
        onSelect={(item) => { setSidebarOpen(false); restoreChat(item as HistoryItem); }}
        onNewChat={startNewChat}
        user={viewUser}
        avatarUrl={viewUser.avatarUrl}
        onOpenProfileSheet={() => (user ? setProfileSheetOpen(true) : setAuthOpen(true))}
        onOpenWorkspace={(v) => setWorkspaceView(v)}
      />

      <AuraProfileSheet
        open={profileSheetOpen}
        onOpenChange={setProfileSheetOpen}
        user={viewUser}
        avatarUrl={viewUser.avatarUrl}
        onNewChat={startNewChat}
        onOpenHistory={() => setSidebarOpen(true)}
        onOpenProfile={() => setShowAccount(true)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenVoiceMode={() => openLive(false)}
        onOpenLiveVision={() => openLive(true)}
        onOpenScreenShare={() => setScreenShareOpen(true)}
        onOpenStorage={() => setStorageOpen(true)}
        onOpenDataControls={() => setDataControlsOpen(true)}
        pinEnabled={pinEnabled}
        onTogglePin={() => (pinEnabled ? disablePin() : setPinSetupOpen(true))}
        onSignOut={() => { void hardSignOut("local"); }}
        onOpenUpgrade={() => setUpgradeOpen(true)}
        paidPlans={paidPlans}
        onSignOutAll={() => { void hardSignOut("global"); }}
        theme={theme}
        setTheme={setTheme}
        persona={persona}
        setPersona={setPersona}
        voiceSpeed={voiceSpeed}
        setVoiceSpeed={setVoiceSpeed}
        voicePitch={voicePitch}
        setVoicePitch={setVoicePitch}
        voiceReplies={voiceReplies}
        setVoiceReplies={setVoiceReplies}
        handsFree={handsFree}
        setHandsFree={setHandsFree}
        imageGen={imageGen}
        setImageGen={setImageGen}
        incognito={incognito}
        setIncognito={setIncognito}
        history={history}
        onClearHistory={() => persistHistory([])}
        onAccountUpdated={(next: { name?: string; email?: string; avatarUrl?: string | null }) => setUser((u) => (u ? { ...u, ...next } : u))}
      />

      <AuraStorageSheet open={storageOpen} onOpenChange={setStorageOpen} />

      <AuraDataControls
        open={dataControlsOpen}
        onOpenChange={setDataControlsOpen}
        incognito={incognito}
        setIncognito={setIncognito}
      />

      <AuraScreenShare
        open={screenShareOpen}
        onClose={() => setScreenShareOpen(false)}
        onFrame={analyzeScreen}
      />


      <AuraWorkspace
        view={workspaceView}
        onClose={() => setWorkspaceView(null)}
        currentTranscript={{
          title: messages[0]?.content?.slice(0, 60) || "Chat",
          text: messages.map((m) => `${m.role === "user" ? "You" : "AURA"}: ${m.content}`).join("\n\n"),
        }}
        plugins={{ voiceReplies, autoListen: handsFree, stealth: incognito, imageGen }}
        setPlugins={(next: Plugins) => {
          setVoiceReplies(next.voiceReplies);
          setHandsFree(next.autoListen);
          setIncognito(next.stealth);
          setImageGen(next.imageGen);
        }}
      />




      <AccountSheet
        open={showAccount}
        onOpenChange={setShowAccount}
        user={viewUser}
        plan={paidPlans.includes("AURA Ultra") ? "ultra" : "free"}
        onUpgrade={() => { setShowAccount(false); setUpgradeOpen(true); }}
        onUpdated={(next: { name?: string; email?: string; avatarUrl?: string | null }) => setUser((u) => (u ? { ...u, ...next } : u))}
      />

      <SettingsMenu
        open={showSettings}
        onOpenChange={setShowSettings}
        theme={theme}
        setTheme={setTheme}
        incognito={incognito}
        setIncognito={setIncognito}
        persona={persona}
        setPersona={setPersona}
        voiceSpeed={voiceSpeed}
        setVoiceSpeed={setVoiceSpeed}
        voicePitch={voicePitch}
        setVoicePitch={setVoicePitch}
      />


      {/* Main */}
      <main className={`relative z-10 flex flex-col items-center px-4 pt-5 sm:px-10 sm:pt-8 ${messages.length === 0 ? "aura-home-main h-[calc(100dvh-68px)] overflow-y-auto pb-[172px] lg:pb-[150px]" : "min-h-[calc(100dvh-68px)] pb-36"}`}>

        {showSettings && false && (
          <div className="mt-4 w-full max-w-md rounded-lg border border-[color:var(--aura-lav)]/30 bg-card/60 p-4 backdrop-blur">
            <div className="mb-3 flex items-center justify-between">
              <div className="font-hud text-[10px] text-[color:var(--aura-lav)]">
                ◢ VOICE CALIBRATION
              </div>
              <button
                type="button"
                onClick={() => {
                  setVoiceSpeed(0.95);
                  setVoicePitch(0);
                }}
                className="font-hud text-[10px] text-muted-foreground transition hover:text-foreground"
              >
                RESET ▸
              </button>
            </div>

            <VoiceSlider
              label="SPEED"
              value={voiceSpeed}
              min={0.7}
              max={1.3}
              step={0.05}
              display={`${voiceSpeed.toFixed(2)}×`}
              minLabel="Slow"
              maxLabel="Fast"
              onChange={setVoiceSpeed}
              accent="cyan"
            />
            <div className="h-4" />
            <VoiceSlider
              label="PITCH"
              value={voicePitch}
              min={-3}
              max={3}
              step={1}
              display={voicePitch > 0 ? `+${voicePitch}` : `${voicePitch}`}
              minLabel="Deeper"
              maxLabel="Higher"
              onChange={(v) => setVoicePitch(Math.round(v))}
              accent="gold"
            />

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void speak(
                  voicePitch <= -2
                    ? "Systems online, sir. Voice calibration confirmed."
                    : voicePitch >= 2
                      ? "All systems nominal. Ready when you are, sir."
                      : "At your service, sir. How may I assist you today?",
                  true,
                )

              }
              className="font-hud mt-4 w-full rounded-md border border-[color:var(--aura-lav)]/50 bg-[color:var(--aura-lav)]/10 py-2 text-[11px] text-[color:var(--aura-lav)] transition hover:bg-[color:var(--aura-lav)]/20 disabled:opacity-40"
            >
              ▶ PREVIEW VOICE
            </button>
          </div>
        )}



        {messages.length === 0 && (
          <RotatingPrompts>{(items) => (
            <HomeScreen name={viewUser.name.split(" ")[0] ?? ""} prompts={items} busy={busy} onPrompt={(p) => void sendUserMessage(p)} />
          )}</RotatingPrompts>
        )}

        {/* Inline error */}
        {error && (
          <div className="mt-4 flex w-full max-w-2xl flex-col items-start gap-2">
            <div className="rounded border border-[color:var(--jarvis-red)]/50 bg-[color:var(--jarvis-red)]/10 px-3 py-1 text-xs text-[color:var(--jarvis-red)]">
              {error}
            </div>
          </div>
        )}

        {/* Message composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
            const t = textInput.trim();
            // Silent upload: a document alone never triggers analysis — the user must ask.
            if (!t && !pendingImage && !pendingDoc) return;
            const img = pendingImage;
            const doc = pendingDoc;
            setTextInput("");
            setPendingImage(null);
            setPendingDoc(null);
            void sendUserMessage(t, img ?? undefined, doc ?? undefined);
          }}
          className={`aura-composer fixed bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] left-4 right-4 z-30 mx-auto w-auto max-w-2xl sm:left-8 sm:right-8 lg:left-[calc(264px+2rem)] lg:max-w-3xl ${messages.length === 0 ? "lg:bottom-auto lg:top-[calc(50dvh-40px)]" : ""}`}
        >
          {incognito && (
            <button
              type="button"
              onClick={() => setIncognito(false)}
              title="Tap to turn off"
              className="mx-auto mb-2 flex items-center gap-1.5 rounded-full border border-[color:var(--jarvis-gold)]/40 bg-[color:var(--jarvis-gold)]/10 px-3 py-1 font-hud text-[9px] tracking-widest text-[color:var(--jarvis-gold)] backdrop-blur"
            >
              <EyeOff className="h-3 w-3" /> SOVEREIGN MODE · NOT SAVED · DIRECT ANSWERS
            </button>
          )}
          <div className="aura-composer-surface relative flex flex-col gap-2 rounded-xl border border-border bg-card shadow-[var(--shadow-glow)] px-3.5 pt-3 pb-2.5 backdrop-blur-xl focus-within:border-foreground/40 transition">
            {(pendingImage || pendingDoc) && (
              <div className="flex flex-wrap items-start gap-2">
                {pendingImage && (
                  <div className="relative h-20 w-20 overflow-hidden rounded-2xl border border-border bg-background/40">
                    <img src={pendingImage} alt="Attached preview" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPendingImage(null)}
                      aria-label="Remove image"
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/85 text-foreground shadow"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {pendingDoc && (
                  <div className="flex max-w-full items-center gap-2 rounded-xl border border-border bg-card/60 px-2.5 py-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 font-mono text-[9px] font-bold text-primary">
                      {pendingDoc.name.split(".").pop()?.toUpperCase().slice(0, 4)}
                    </div>
                    <span className="max-w-[170px] truncate text-xs font-medium text-foreground sm:max-w-xs">{pendingDoc.name}</span>
                    <button
                      type="button"
                      onClick={() => setPendingDoc(null)}
                      aria-label="Remove document"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-background/85 text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
            <div className="aura-composer-input flex items-start">
            <textarea
              ref={composerRef}
              rows={1}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={pendingImage ? "Ask AURA about this image…" : pendingDoc ? "Ask AURA about this document…" : "Message AURA..."}
              disabled={busy}
              className="max-h-[180px] min-h-[2.25rem] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground/60 disabled:opacity-50"
              aria-label="Message AURA"
            />
            </div>
            <div className="aura-composer-tools grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-1 lg:flex">
              <UploadMenu onImage={setPendingImage} onDoc={setPendingDoc} disabled={busy} />
              <Button variant="ghost" size="icon" type="button" className="lg:hidden" aria-label="More chat tools" title="More chat tools" aria-expanded={mobileToolsOpen} aria-controls="composer-extra-tools" onClick={() => setMobileToolsOpen(v => !v)}><MoreHorizontal /></Button>
              <div id="composer-extra-tools" className={`${mobileToolsOpen ? "flex" : "hidden"} order-first col-span-3 min-w-0 items-center gap-1 overflow-x-auto lg:order-none lg:flex lg:overflow-visible`}>
              <ChatWorkspace signedIn={!!user} projectId={projectId} onProject={(id) => { if (id !== projectRef.current) startNewChat(); setProjectId(id); }} seed={canvasSeed} lastAnswer={messages.filter(m => m.role === "assistant").at(-1)?.content ?? ""} disabled={busy} onRevise={(prompt) => void sendUserMessage(prompt)} onChat={(id, rows) => { const next: Msg[] = rows.filter(r => r.role === "user" || r.role === "assistant").map(r => ({ role: r.role === "user" ? "user" : "assistant", content: r.content, ts: new Date(r.created_at).getTime(), ...(r.image_url ? { imageUrl: r.image_url } : {}) })); conversationIdRef.current = id; threadIdRef.current = null; messagesRef.current = next; setMessages(next); }} />
              <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" title="Chat tools" aria-label="Chat tools"><Compass /></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => setTextInput("/max ")}>MAX research</DropdownMenuItem><DropdownMenuItem onSelect={() => setTextInput("/operator ")}>Web Operator</DropdownMenuItem><DropdownMenuItem onSelect={() => setTextInput("/meet ")}>Meetings</DropdownMenuItem><DropdownMenuItem onSelect={() => openLive(false)}>Live voice</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
              <Button variant={thinkingMode ? "secondary" : "ghost"} size="icon" type="button" aria-label="AURA Think" aria-pressed={thinkingMode} title="AURA Think" disabled={busy || !user} onClick={() => setThinkingMode(v => !v)}><Brain className={thinkingMode ? "text-primary" : ""} /></Button>
              {artifacts.length > 0 && <Button variant="ghost" size="icon" type="button" aria-label="Open artifacts" title="Open artifacts" onClick={() => setArtifactsOpen(v => !v)}><Code2 /></Button>}
              <PluginPicker text={textInput} onChange={(t) => { setTextInput(t); composerRef.current?.focus(); }} onManage={() => setWorkspaceView("plugins")} disabled={busy} />
              </div>

              <AuraUpgradeModal
                open={upgradeOpen}
                initial={upgradeFor}
                reason={upgradeReason}
                onOpenChange={(v) => { setUpgradeOpen(v); if (!v) setUpgradeReason(undefined); }}
              />
              <div className="ml-auto flex min-w-0 items-center justify-end gap-1 lg:shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" type="button" aria-label="Choose AURA model" className="aura-model-picker h-9 shrink-0 gap-1.5 rounded-md px-2 text-xs">
                    <Sparkles className="h-4 w-4" strokeWidth={1.5} />{auraModel.replace("AURA ", "")} <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {[
                    ["AURA Lite", "Fast everyday assistant"],
                    ["AURA Ultra", "Advanced reasoning and research"],
                  ].map(([name, desc]) => {
                    const paid = name !== "AURA Lite";
                    const owned = !paid || paidPlans.includes(name);
                    return (
                      <DropdownMenuItem
                        key={name}
                        onSelect={() => {
                          if (owned) setAuraModel(name);
                          else { setUpgradeFor(name as PaidModel); setUpgradeOpen(true); }
                        }}
                        className="flex flex-col items-start"
                      >
                        <span className={auraModel === name ? "text-primary" : undefined}>
                          {name}{" "}
                          {paid && (owned
                            ? <span className="text-xs text-primary">✓ Active</span>
                            : <span className="text-xs text-muted-foreground">🔒 ₹{AURA_PLANS[name as PaidModel].price}/mo</span>)}
                        </span>
                        <span className="text-xs text-muted-foreground">{desc}</span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
                {!busy && !textInput.trim() && !pendingImage && !pendingDoc && <Link to="/skycloud" aria-label="Open Sky Cloud, the voice and screen co-pilot" title="Sky Cloud: share your screen and talk" className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-foreground/10 hover:text-foreground lg:flex"><MonitorUp className="h-[18px] w-[18px]" strokeWidth={1.7} /></Link>}
                {!busy && <div className={textInput.trim() || pendingImage || pendingDoc ? "hidden lg:block" : "shrink-0"}><DictationMic value={textInput} onChange={setTextInput} /></div>}
                {busy ? (
                  <Button variant="secondary" size="icon"
                    type="button"
                    onClick={stopGenerating}
                    aria-label="Stop response"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-80"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </Button>
                ) : (
                  <Button size="icon"
                    type="submit"
                    disabled={!textInput.trim() && !pendingImage && !pendingDoc}
                    aria-label="Send message"
                    className="aura-send h-11 w-11 shrink-0 rounded-lg"
                  >
                    <ArrowUp className="h-5 w-5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </form>

        {busy && messages.at(-1)?.role !== "user" && <div role="status" className="mt-3 flex w-full max-w-2xl items-center gap-2 text-sm text-primary"><Brain className="h-4 w-4 shrink-0 motion-safe:animate-pulse" /><span className="break-words">{status}</span></div>}
        {artifactsOpen && messages.length > 0 && <ChatArtifacts artifacts={artifacts} onClose={() => setArtifactsOpen(false)} onSave={async artifact => { try { const result = await workspaceRef.current({ data: { action: "canvas", ...(artifact.canvasId ? { id: artifact.canvasId } : {}), projectId: projectRef.current, title: artifact.name, content: artifact.content } }); if(result.canvas) setArtifacts(current => current.map(a => a.id === artifact.id ? {...a,canvasId:result.canvas.id} : a)); toast.success("Canvas saved"); } catch { toast.error("Sign in to save Canvas."); } }} />}
        {/* Conversation */}
        {messages.length > 0 && (
          <ChatMessages
            operatorActions={{
              stop: () => {
                const live = messagesRef.current.find((x) => x.operator?.running)?.operator?.checkpoint;
                operatorAbortRef.current?.abort();
                // The server leaves the browser open when the client leaves; free it now.
                if (live) void closeOperator(live);
              },
              grab: (ts) => {
                const msg = messagesRef.current.find((x) => x.ts === ts && x.operator);
                const r = msg?.operator?.checkpoint;
                if (!msg?.operator || !r) return;
                operatorAbortRef.current?.abort("redirect");
                void driveOperatorRef.current(ts, { goal: msg.operator.goal, resume: r, grab: true });
              },
              steer: (ts, text) => {
                const msg = messagesRef.current.find((x) => x.ts === ts && x.operator);
                const r = msg?.operator?.checkpoint;
                if (!msg?.operator || !r) return;
                operatorAbortRef.current?.abort("redirect");
                void driveOperatorRef.current(ts, { goal: msg.operator.goal, resume: r, steer: text });
              },
              approve: (ts) => {
                const msg = messagesRef.current.find((x) => x.ts === ts && x.operator);
                const r = msg?.operator?.handoff?.resume;
                if (msg?.operator && r) void driveOperatorRef.current(ts, { goal: msg.operator.goal, resume: r, approve: true });
              },
              takeoverDone: (ts) => {
                const msg = messagesRef.current.find((x) => x.ts === ts && x.operator);
                const r = msg?.operator?.handoff?.resume;
                if (msg?.operator && r) void driveOperatorRef.current(ts, { goal: msg.operator.goal, resume: r, takeover: true });
              },
              runRoutine: (goal) => {
                const ts = Date.now();
                setMessages((m) => [...m, { role: "assistant", content: "", ts, operator: { goal, steps: [], running: true } }]);
                void driveOperatorRef.current(ts, { goal });
              },
              openResult: (goal, text) => setMessages((m) => [...m, { role: "assistant", content: `**Routine · ${goal}**\n\n${text}`, ts: Date.now() }]),
              decline: (ts) => {
                void closeOperator(messagesRef.current.find((x) => x.ts === ts && x.operator)?.operator?.handoff?.resume);
                setMessages((m) => m.map((x) => (x.ts === ts && x.operator ? { ...x, operator: { ...x.operator, handoff: undefined, stopped: true } } : x)));
              },
            }}
            messages={messages}
            onCanvas={(text) => { const found = detectArtifacts(text); if (found.length) { setArtifacts(previous=>mergeArtifactRevisions(previous,found)); setArtifactsOpen(true); } else setCanvasSeed({ text, key: Date.now() }); }}
            thinking={state === "thinking"}
            onSpeak={(text) => void speak(text, true)}
            onEdit={(text) => {
              setTextInput(text);
              setTimeout(() => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message AURA"]')?.focus(), 50);
            }}
            conversationId={conversationIdRef.current}
            onEditSubmit={(i, text) => {
              const trimmed = messages.slice(0, i);
              const img = messages[i]?.imageUrl;
              messagesRef.current = trimmed;
              setMessages(trimmed);
              syncThread(trimmed);
              void sendUserMessage(text, img);
            }}
            onRetry={(i) => {
              let u = i - 1;
              while (u >= 0 && messages[u].role !== "user") u--;
              if (u < 0) return;
              const q = messages[u];
              const trimmed = messages.slice(0, u);
              messagesRef.current = trimmed;
              setMessages(trimmed);
              syncThread(trimmed);
              void sendUserMessage(q.content === "(image attached)" ? "" : q.content, q.imageUrl);
            }}
            onBranch={(i) => {
              const kept = messages.slice(0, i + 1);
              conversationIdRef.current = null;
              threadIdRef.current = null;
              messagesRef.current = kept;
              setMessages(kept);
              toast.success("Branched into a new chat");
            }}
          />
        )}

      </main>


      {/* Footer glow */}
      <div className={`${artifactsOpen && messages.length ? "hidden" : "hidden lg:block"} pointer-events-none fixed bottom-2 left-0 right-0 z-20 text-center lg:left-[264px]`}>
        <span className="font-hud text-[9px] tracking-[0.3em] text-muted-foreground">
          AURA  ·  SECURE CHANNEL  ·  CREATED BY DEEPAK
        </span>
      </div>

      <PinSetupDialog
        open={pinSetupOpen}
        onClose={() => {
          setPinSetupOpen(false);
          // Sync toggle state to reflect any changes / cancellations.
          setPinEnabled(
            typeof window !== "undefined" &&
              localStorage.getItem(PIN_ENABLED_KEY) === "1" &&
              !!localStorage.getItem(PIN_KEY),
          );
        }}
        onSaved={() => {
          setPinEnabled(true);
          setPinUnlocked(true);
        }}
      />


        <LiveVisionOverlay
          open={liveVisionOpen}
          onClose={() => setLiveVisionOpen(false)}
          startCamera={liveCam}
          userName={viewUser.name}
          liveConfig={() => ({
            persona: personaRef.current,
            userName: viewUser.name,
            memories: memoryEnabled() ? memoriesRef.current : [],
            customInstructions: localStorage.getItem("aura.customInstructions") || undefined,
            history: liveHistory(),
          })}
          onTurn={(u, a) => recordLive(u || undefined, a)}
        />

    </div>
  );
}

/** Signs out even if the server call fails: clears saved tokens and reloads. */
async function hardSignOut(scope: "local" | "global") {
  try { await supabase.auth.signOut({ scope }); } catch { /* still clear locally */ }
  try { await supabase.auth.signOut({ scope: "local" }); } catch { /* noop */ }
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("sb-") || k.includes("supabase.auth")) localStorage.removeItem(k);
  } catch { /* noop */ }
  window.location.replace("/");
}

function ProfileMenu({ user, onSignOut, onOpenProfile, onOpenSettings, avatarUrl, onOpenLiveVoice }: { user: { name: string; email: string }; onSignOut: () => void; onOpenProfile: () => void; onOpenSettings: () => void; avatarUrl?: string | null; onOpenLiveVoice: () => void }) {
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open profile menu"
          className="group flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-[color:var(--aura-lav)]/50 bg-[color:var(--aura-lav)]/10 text-[color:var(--aura-lav)] shadow-[0_0_10px_oklch(0.85_0.01_260/0.35)] transition hover:bg-[color:var(--aura-lav)]/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--aura-lav)]"
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={user.name} className="h-full w-full object-cover" />
          ) : (
            <span className="font-hud text-xs font-bold">{initial}</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-64 border-[color:var(--aura-lav)]/40 bg-[oklch(0.1_0.018_265/0.97)] backdrop-blur-xl"
      >
        <DropdownMenuLabel className="px-2 py-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[color:var(--aura-lav)]/50 bg-[color:var(--aura-lav)]/10 text-[color:var(--aura-lav)]">
              {avatarUrl ? (
                <img src={avatarUrl} alt={user.name} className="h-full w-full object-cover" />
              ) : (
                <span className="font-hud text-sm font-bold">{initial}</span>
              )}
            </div>
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold text-foreground">{user.name}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-[color:var(--aura-lav)]/25" />
        <DropdownMenuItem
          onSelect={() => onOpenProfile()}
          className="cursor-pointer gap-2 text-sm focus:bg-[color:var(--aura-lav)]/10"
        >
          <User className="h-4 w-4 text-[color:var(--aura-lav)]" />
          <span>Profile</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onOpenSettings()}
          className="cursor-pointer gap-2 text-sm focus:bg-[color:var(--aura-lav)]/10"
        >
          <SettingsIcon className="h-4 w-4 text-[color:var(--aura-lav)]" />
          <span>Settings</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-[color:var(--aura-lav)]/25" />
        <DropdownMenuItem
          onSelect={() => onSignOut()}
          className="cursor-pointer gap-2 text-sm text-[color:var(--jarvis-red)] focus:bg-[color:var(--jarvis-red)]/10 focus:text-[color:var(--jarvis-red)]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type Mode = "general" | "developer" | "creative";
const MODE_META: Record<Mode, { label: string; hint: string; color: string; Icon: typeof Sparkles }> = {
  general: { label: "General", hint: "Balanced assistant", color: "var(--aura-lav)", Icon: Sparkles },
  developer: { label: "Developer", hint: "Coding / Technical", color: "oklch(0.78 0.17 155)", Icon: Code2 },
  creative: { label: "Creative", hint: "Brainstorming / Ideas", color: "oklch(0.72 0.2 310)", Icon: Palette },
};

function ModeSwitcher({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  const current = MODE_META[mode];
  const CurrentIcon = current.Icon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Change AURA mode"
          className="font-hud group flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] text-[color:var(--aura-lav)] transition hover:bg-[color:var(--aura-lav)]/10"
          style={{ color: current.color }}
        >
          <CurrentIcon className="h-3 w-3" />
          <span>AURA {mode !== "general" ? current.label : "• ONLINE"}</span>
          <ChevronDown className="h-3 w-3 opacity-70 transition group-hover:opacity-100" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-60 border-[color:var(--aura-lav)]/40 bg-[oklch(0.1_0.018_265/0.97)] backdrop-blur-xl"
      >
        <DropdownMenuLabel className="font-hud text-[9px] tracking-widest text-muted-foreground">
          ◢ SELECT MODE
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-[color:var(--aura-lav)]/25" />
        {(Object.keys(MODE_META) as Mode[]).map((m) => {
          const meta = MODE_META[m];
          const Icon = meta.Icon;
          const active = m === mode;
          return (
            <DropdownMenuItem
              key={m}
              onSelect={() => setMode(m)}
              className="cursor-pointer gap-3 py-2 text-sm focus:bg-[color:var(--aura-lav)]/10"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-md border"
                style={{ borderColor: meta.color, color: meta.color, background: `color-mix(in oklch, ${meta.color} 15%, transparent)` }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="text-sm font-semibold" style={{ color: meta.color }}>{meta.label}</span>
                <span className="text-[11px] text-muted-foreground">{meta.hint}</span>
              </span>
              {active && <span className="font-hud text-[9px] tracking-widest text-[color:var(--aura-lav)]">ACTIVE</span>}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}



function ChatMessages({
  messages,
  thinking,
  onSpeak,
  onRetry,
  onBranch,
  onEdit,
  onEditSubmit,
  conversationId,
  onCanvas,
  operatorActions,
}: {
  messages: Msg[];
  thinking: boolean;
  onSpeak: (text: string) => void;
  onRetry: (index: number) => void;
  onBranch: (index: number) => void;
  onEdit: (text: string) => void;
  onEditSubmit: (index: number, text: string) => void;
  conversationId: string | null;
  onCanvas: (text: string) => void;
  operatorActions?: { stop: () => void; approve: (ts: number) => void; takeoverDone: (ts: number) => void; decline: (ts: number) => void; grab: (ts: number) => void; steer: (ts: number, text: string) => void; runRoutine: (goal: string) => void; openResult: (goal: string, text: string) => void };
}) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [ratings, setRatings] = useState<Record<string, "up" | "down">>({});
  const quality = useServerFn(workspaceAction);
  useEffect(() => { void quality({ data: { action: "list" } }).then(r => { if (r.quality) setRatings(Object.fromEntries(r.quality.filter(q => q.rating === "up" || q.rating === "down").map(q => [q.message_key, q.rating as "up" | "down"]))); }).catch(() => {}); }, [conversationId]);
  const rate = async (message: Msg, rating: "up" | "down") => { const key = message.qualityKey ?? String(message.ts);
    // The turn's text is sent only when the user switched on "Improve AURA" and the server signed this turn
    // as non-private; the server re-checks both, so a rating alone never shares content.
    let privateChat = true; try { privateChat = localStorage.getItem("jarvis.incognito") === "1" || localStorage.getItem("jarvis.improveModel") !== "1" || !message.turn; } catch { /* noop */ }
    const at = messages.indexOf(message); const ask = at > 0 ? [...messages.slice(0, at)].reverse().find(m => m.role === "user") : undefined;
    const example = !privateChat && message.turn && ask?.content.trim() ? { prompt: ask.content.slice(0, 8000), answer: stripConceptAnchor(message.content).slice(0, 24000), turn: message.turn } : {};
    try { await quality({ data: { action: "rate", key, rating, ...example } }); setRatings(current => ({ ...current, [key]: rating })); } catch { toast.error("Sign in to save your rating."); } };
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const [selectIndex, setSelectIndex] = useState<number | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const pressTimer = useRef<number | null>(null);
  const startPress = (i: number) => {
    if (selectIndex === i) return;
    pressTimer.current = window.setTimeout(() => {
      try { if (hapticsEnabled()) navigator.vibrate?.(15); } catch { /* noop */ }
      setMenuIndex(i);
    }, 500);
  };
  const cancelPress = () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };
  const formatTs = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    const y = new Date(now); y.setDate(now.getDate() - 1);
    const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toLowerCase();
    if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
    if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
    return `${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
  };
  const sharePrompt = async (text: string) => {
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast.success("Prompt copied"); }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      toast.error("Unable to share");
    }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [messages, thinking]);

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(stripConceptAnchor(text));
      toast.success("Copied");
    } catch {
      toast.error("Unable to copy");
    }
  };

  const shareConversation = async () => {
    const url = shareUrl(`/?c=${encodeURIComponent(conversationId ?? String(messages[0]?.ts ?? Date.now()))}`);
    try {
      if (navigator.share) await navigator.share({ title: "AURA conversation", url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Conversation link copied");
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      toast.error("Unable to share");
    }
  };

  return (
    <div className="mt-8 w-full max-w-2xl space-y-8 pb-6" aria-label="Conversation">
      {messages.map((message, index) => {
        const isUser = message.role === "user";
        const ratingKey = message.qualityKey ?? String(message.ts);
        const maxId = message.maxTaskId ?? message.content.match(/\/max\?task=([0-9a-f-]{36})/)?.[1];
        const meetingParam = message.content.match(/^\[Open meeting\]\(\/meetings\?meeting=([^)]*)\)$/)?.[1];
        let meetingUrl: string | null = null;
        try { if (meetingParam) meetingUrl = decodeURIComponent(meetingParam); } catch { /* Invalid saved handoff. */ }
        return (
          <Message key={`${message.ts}-${index}`} from={message.role} className={isUser ? "max-w-[88%]" : "max-w-full"}>
            <div className={isUser ? "flex justify-end" : "w-full"}>
              <div className={isUser ? "max-w-full" : "min-w-0 w-full"}>
                {isUser && editIndex === index ? (
                  <div className="w-[min(560px,80vw)] rounded-[1.6rem] border border-border bg-secondary p-3">
                    <textarea autoFocus value={editDraft} onChange={(e) => setEditDraft(e.target.value)} rows={3} aria-label="Edit message"
                      className="w-full resize-none bg-transparent px-2 py-1 text-base text-foreground outline-none" />
                    <div className="mt-2 flex justify-end gap-2">
                      <button type="button" onClick={() => setEditIndex(null)} className="rounded-full bg-muted px-4 py-1.5 text-sm text-foreground">Cancel</button>
                      <button type="button" disabled={!editDraft.trim()} onClick={() => { const t = editDraft.trim(); setEditIndex(null); onEditSubmit(index, t); }}
                        className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50">Send</button>
                    </div>
                  </div>
                ) : isUser ? (
                  <DropdownMenu open={menuIndex === index} onOpenChange={(o) => setMenuIndex(o ? index : null)}>
                    <DropdownMenuTrigger asChild>
                      <div
                        onPointerDown={(e) => { e.preventDefault(); if (e.button === 0) startPress(index); }}
                        onPointerUp={cancelPress}
                        onPointerLeave={cancelPress}
                        onPointerMove={cancelPress}
                        onContextMenu={(e) => { e.preventDefault(); setMenuIndex(index); }}
                        onClick={(e) => e.preventDefault()}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.preventDefault(); }}
                        className={selectIndex === index ? "select-text" : "select-none [-webkit-touch-callout:none]"}
                      >
                        <MessageContent className="rounded-[1.6rem] border border-border bg-secondary px-5 py-3 text-base leading-relaxed">
                          {message.docName && (
                            <div className="mb-2 flex max-w-full items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm" data-testid="user-doc-chip">
                              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><FileText className="h-4 w-4" /></span>
                              <span className="min-w-0"><span className="block truncate font-medium">{message.docName}</span><span className="block text-xs text-muted-foreground">{message.docName.split(".").pop()?.toUpperCase() ?? "File"}</span></span>
                            </div>
                          )}
                          <MessageResponse>{stripSiteCode(message.content)}</MessageResponse>
                          {message.imageUrl && (
                            <img src={message.imageUrl} alt="Conversation attachment" className="mt-3 max-h-80 w-auto max-w-full rounded-lg border border-border object-contain" />
                          )}
                        </MessageContent>
                      </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-52 rounded-2xl p-2">
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">{formatTs(message.ts)}</div>
                      <DropdownMenuItem onSelect={() => void copyMessage(message.content)}><Copy className="mr-2 h-4 w-4" />Copy</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => { setSelectIndex(index); toast("Select the text you need"); }}><TextSelect className="mr-2 h-4 w-4" />Select text</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => { setEditDraft(message.content === "(image attached)" ? "" : message.content); setEditIndex(index); }}><Pencil className="mr-2 h-4 w-4" />Edit message</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void sharePrompt(message.content)}><Share2 className="mr-2 h-4 w-4" />Share prompt</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                <MessageContent className="w-full bg-transparent p-0 text-base leading-7">
                  {maxId ? <ChatMaxTask id={maxId} /> : null}
                  {meetingUrl ? <Button asChild variant="outline"><Link to="/meetings" search={{ meeting: meetingUrl }}><AudioLines />Open meeting</Link></Button> : null}
                  {message.mcp ? <PluginResult {...message.mcp} /> : null}
                  {message.generating ? <ImageSketching /> : null}
                  {message.watchesList ? <OperatorWatches /> : null}
                  {message.routinesList ? <OperatorRoutines onRun={operatorActions?.runRoutine} onOpen={operatorActions?.openResult} /> : null}
                  {message.operator ? (
                    <OperatorCard
                      view={message.operator}
                      onStop={operatorActions?.stop}
                      onApprove={() => operatorActions?.approve(message.ts)}
                      onDecline={() => operatorActions?.decline(message.ts)}
                      onTakeoverDone={() => operatorActions?.takeoverDone(message.ts)}
                      onGrab={() => operatorActions?.grab(message.ts)}
                      onSteer={(t) => operatorActions?.steer(message.ts, t)}
                    />
                  ) : null}
                  {meetingUrl ? null : hasIntelligent(message.content)
                    // Concept pictures are laid out on the whole answer first, so sections split into blocks keep theirs.
                    ? splitIntelligent(placeConceptPictures(message.content)).map((p, k) =>
                        p.kind === "md" ? <RichAnswer key={k} text={p.text} sources={message.sources} inlinePreviews={false} anchored={placeConceptPictures(message.content) !== message.content} />
                        : p.kind === "ui" ? <IntelligentBlock key={k} block={p.block} />
                        : <IntelligentPending key={k} />)
                    : <RichAnswer text={message.content} sources={message.sources} inlinePreviews={false} />}
                  {meetingUrl ? null : <ArtifactInlineCards artifacts={detectArtifacts(message.content)} onOpen={() => onCanvas(message.content)} />}
                  {message.docName && (
                    <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                      <span aria-hidden>📄</span>
                      <span className="truncate font-medium">{message.docName}</span>
                      <span className="text-muted-foreground">{message.docText?.match(/^\((\d+ (?:pages|slides))\)/)?.[1] ?? ""}</span>
                    </div>
                  )}
                  {message.videoUrl && (
                    <video src={message.videoUrl} controls playsInline className="mt-3 w-full max-w-[360px] rounded-2xl shadow-lg" />
                  )}
                  {message.imageUrl && (
                    <div className="group relative mt-3 w-full max-w-[320px] animate-in fade-in zoom-in-95 duration-700">
                      <img src={message.imageUrl} alt="Generated image" className="w-full rounded-2xl object-cover shadow-lg" />
                      <button
                        type="button"
                        aria-label="Download image"
                        onClick={async () => {
                          const url = message.imageUrl!;
                          const name = `aura-image-${new Date(message.ts).toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
                          try {
                            const blob = await (await fetch(url)).blob();
                            const href = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
                            setTimeout(() => URL.revokeObjectURL(href), 2000);
                            toast.success("Image downloaded");
                          } catch {
                            window.open(url, "_blank");
                          }
                        }}
                        className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-border/40 bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur-md transition-all hover:scale-105 hover:bg-background/90 active:scale-95"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                  )}
                </MessageContent>
            )}
                {!isUser && !message.generating && message.content.trim() !== "" && (
                  <MessageActions className="mt-3 gap-1 text-muted-foreground">
                    <MessageAction tooltip="Copy" onClick={() => void copyMessage(message.content)}><Copy /></MessageAction>
                    <MessageAction
                      tooltip="Good response"
                      aria-pressed={ratings[ratingKey] === "up"}
                      className={ratings[ratingKey] === "up" ? "text-primary" : undefined}
                      onClick={() => void rate(message, "up")}
                    ><ThumbsUp /></MessageAction>
                    <MessageAction
                      tooltip="Bad response"
                      aria-pressed={ratings[ratingKey] === "down"}
                      className={ratings[ratingKey] === "down" ? "text-destructive" : undefined}
                      onClick={() => void rate(message, "down")}
                    ><ThumbsDown /></MessageAction>
                    <MessageAction tooltip="Open in Canvas" onClick={() => onCanvas(message.content)}><Pencil /></MessageAction>
                    <MessageAction tooltip="Read aloud" onClick={() => onSpeak(message.content)}><Volume2 /></MessageAction>
                    <MessageAction tooltip="Share" onClick={() => void shareConversation()}><Share2 /></MessageAction>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <MessageAction tooltip="More options"><MoreHorizontal /></MessageAction>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onSelect={() => onBranch(index)}>Branch in new chat</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => onRetry(index)}>Retry</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </MessageActions>
                )}
              </div>
            </div>
          </Message>
        );
      })}
      {thinking && messages.at(-1)?.role === "user" && (
        <div className="flex items-center" aria-live="polite">
          <Shimmer className="text-sm">Thinking…</Shimmer>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

function VoiceSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  minLabel,
  maxLabel,
  onChange,
  accent,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  minLabel: string;
  maxLabel: string;
  onChange: (v: number) => void;
  accent: "cyan" | "gold";
}) {
  const color = accent === "cyan" ? "var(--aura-lav)" : "var(--jarvis-gold)";
  const glow = accent === "cyan" ? "text-glow" : "text-glow-gold";
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className={`font-hud text-[10px]`} style={{ color }}>
          {label}
        </span>
        <span className={`font-hud text-[11px] ${glow}`} style={{ color }}>
          {display}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none"
        style={{
          background: `linear-gradient(to right, ${color} 0%, ${color} ${pct}%, oklch(0.3 0.02 240 / 0.5) ${pct}%, oklch(0.3 0.02 240 / 0.5) 100%)`,
        }}
      />
      <div className="mt-1 flex justify-between font-hud text-[9px] text-muted-foreground">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

function SearchingOverlay() {
  // Rolling stream of pseudo-hex + binary "data" for visual noise.
  const [rows, setRows] = useState<string[]>(() => Array.from({ length: 14 }, makeRow));
  useEffect(() => {
    const id = window.setInterval(() => {
      setRows((prev) => [...prev.slice(1), makeRow()]);
    }, 120);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      {/* Radar sweep cone */}
      <div className="absolute inset-[6%] rounded-full overflow-hidden">
        {/* concentric rings */}
        {[30, 55, 80].map((pct) => (
          <div
            key={pct}
            className="absolute rounded-full border border-[color:var(--aura-lav)]/25"
            style={{
              top: `${(100 - pct) / 2}%`,
              left: `${(100 - pct) / 2}%`,
              width: `${pct}%`,
              height: `${pct}%`,
            }}
          />
        ))}
        {/* crosshair */}
        <div className="absolute left-1/2 top-0 h-full w-px bg-[color:var(--aura-lav)]/25" />
        <div className="absolute top-1/2 left-0 h-px w-full bg-[color:var(--aura-lav)]/25" />
      </div>

      {/* Streaming data column, left */}
      <div className="absolute left-1 top-4 bottom-4 w-16 overflow-hidden opacity-60 sm:left-2 sm:w-24">
        <div className="font-hud text-[8px] leading-[1.35] text-[color:var(--aura-lav)] whitespace-pre">
          {rows.join("\n")}
        </div>
      </div>
      {/* Streaming data column, right */}
      <div className="absolute right-1 top-4 bottom-4 w-16 overflow-hidden opacity-60 sm:right-2 sm:w-24">
        <div className="font-hud text-[8px] leading-[1.35] text-right text-[color:var(--jarvis-gold)]-gold whitespace-pre">
          {rows.slice().reverse().join("\n")}
        </div>
      </div>

      {/* Central status */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
        <div className="font-hud text-[9px] text-[color:var(--aura-lav)] animate-jarvis-blink">
          ◢ SEARCHING NEURAL NET ◣
        </div>
        <div className="relative h-[3px] w-40 overflow-hidden rounded bg-[color:var(--aura-lav)]/15">
          <div
            className="absolute inset-y-0 w-1/2 animate-jarvis-search-bar rounded"
            style={{
              background:
                "linear-gradient(90deg, transparent, oklch(0.9 0.004 260 / 0.9), transparent)",
              boxShadow: "0 0 12px oklch(0.9 0.004 260 / 0.8)",
            }}
          />
        </div>
      </div>
    </div>
  );
}

const HEX = "0123456789ABCDEF";
function makeRow() {
  let s = "";
  for (let i = 0; i < 12; i++) {
    s += Math.random() < 0.35 ? (Math.random() < 0.5 ? "0" : "1") : HEX[Math.floor(Math.random() * 16)];
  }
  return s;
}



// ─── Command router ──────────────────────────────────────────────────────
// Recognizes launcher-style voice commands and executes them client-side.
// Returns a spoken confirmation string, or null if the utterance is not a
// command (so it falls through to the LLM).
//
// NOTE: This is a browser app. App-scheme URIs (e.g. whatsapp://) launch the
// native app if installed; otherwise we open a web fallback in a new tab.
// System-settings panels, contact reads, calendar/alarm writes, and radio
// toggles are NOT possible from a browser — those commands return a spoken
// note explaining the limitation.

function openApp(scheme: string, webFallback: string): void {
  // Try the app scheme in the current tab, then open the web fallback in a
  // new tab as a safety net. Browsers that don't recognize the scheme simply
  // do nothing, so the web tab still gives the user a usable result.
  try {
    const w = window.open(webFallback, "_blank", "noopener");
    // Attempt the app scheme via a hidden anchor so it doesn't blank the tab.
    const a = document.createElement("a");
    a.href = scheme;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 500);
    void w;
  } catch {
    window.open(webFallback, "_blank", "noopener");
  }
}

type AppEntry = { keys: RegExp; scheme: (q?: string) => string; web: (q?: string) => string; label: string };
const APPS: AppEntry[] = [
  { keys: /\b(whats ?app)\b/i, label: "WhatsApp",
    scheme: () => "whatsapp://", web: () => "https://web.whatsapp.com" },
  { keys: /\binstagram\b/i, label: "Instagram",
    scheme: () => "instagram://", web: () => "https://www.instagram.com" },
  { keys: /\bspotify\b/i, label: "Spotify",
    scheme: () => "spotify:", web: () => "https://open.spotify.com" },
  { keys: /\byoutube\b/i, label: "YouTube",
    scheme: () => "vnd.youtube://", web: () => "https://www.youtube.com" },
  { keys: /\b(gmail|google mail)\b/i, label: "Gmail",
    scheme: () => "googlegmail://", web: () => "https://mail.google.com" },
  { keys: /\b(google\s*)?maps\b/i, label: "Google Maps",
    scheme: () => "comgooglemaps://", web: () => "https://maps.google.com" },
  { keys: /\b(twitter|^x$|\bx app\b)\b/i, label: "Twitter",
    scheme: () => "twitter://", web: () => "https://twitter.com" },
  { keys: /\bfacebook\b/i, label: "Facebook",
    scheme: () => "fb://", web: () => "https://www.facebook.com" },
  { keys: /\btelegram\b/i, label: "Telegram",
    scheme: () => "tg://", web: () => "https://web.telegram.org" },
  { keys: /\bmessenger\b/i, label: "Messenger",
    scheme: () => "fb-messenger://", web: () => "https://www.messenger.com" },
  { keys: /\bnetflix\b/i, label: "Netflix",
    scheme: () => "nflx://", web: () => "https://www.netflix.com" },
  { keys: /\bcalendar\b/i, label: "Google Calendar",
    scheme: () => "googlecalendar://", web: () => "https://calendar.google.com" },
  { keys: /\b(contacts|phonebook)\b/i, label: "Contacts",
    scheme: () => "contacts://", web: () => "https://contacts.google.com" },
];

const SETTINGS_KEYWORDS = /\b(wifi|wi-fi|bluetooth|location|gps|airplane|flight|display|brightness|battery|sound|volume|hotspot|data|mobile data)\b/i;

function playOn(service: "youtube" | "spotify", query: string): string {
  const q = query.replace(/[.?!]+$/, "").trim();
  if (service === "youtube") {
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, "_blank", "noopener");
    return `Playing ${q} on YouTube, sir.`;
  }
  window.open(`https://open.spotify.com/search/${encodeURIComponent(q)}`, "_blank", "noopener");
  return `Playing ${q} on Spotify, sir.`;
}

export function handleCommand(text: string): string | null {
  const t = text.trim();

  // ── Play on YouTube / Spotify ──
  const playM = t.match(/\bplay\s+(.+?)\s+on\s+(youtube|spotify)\b/i);
  if (playM) return playOn(playM[2].toLowerCase() as "youtube" | "spotify", playM[1]);

  // ── Install X from the store ──
  const installM = t.match(/\binstall\s+(.+?)(?:\s+from\s+(?:the\s+)?(?:play\s*store|app\s*store|store))?[.?!]*$/i);
  if (installM && installM[1]) {
    const q = installM[1].replace(/[.?!]+$/, "").trim();
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const url = isIOS
      ? `https://apps.apple.com/search?term=${encodeURIComponent(q)}`
      : `https://play.google.com/store/search?q=${encodeURIComponent(q)}&c=apps`;
    window.open(url, "_blank", "noopener");
    return `Opening the store for ${q}, sir.`;
  }

  // ── Navigate / directions ──
  const navM = t.match(/\b(?:navigate|directions?|drive)\s+(?:to\s+)?(.+)/i);
  if (navM && navM[1]) {
    const dest = navM[1].replace(/[.?!]+$/, "").trim();
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const url = isIOS
      ? `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`;
    window.open(url, "_blank", "noopener");
    return `Navigating to ${dest}, sir.`;
  }

  // ── Find X near me ──
  const nearM = t.match(/\bfind\s+(.+?)\s+near\s+me\b/i);
  if (nearM && nearM[1]) {
    const q = nearM[1].trim();
    window.open(`https://www.google.com/maps/search/${encodeURIComponent(q)}/`, "_blank", "noopener");
    return `Finding ${q} near you.`;
  }

  // ── Email ──
  const emailM = t.match(/\bemail\s+(\S+@\S+\.\S+)(?:\s+(?:about|regarding|subject)\s+(.+?))?(?:\s+saying\s+(.+))?[.?!]*$/i);
  if (emailM) {
    const to = emailM[1];
    const subject = (emailM[2] ?? "").trim();
    const body = (emailM[3] ?? "").trim();
    const params = new URLSearchParams();
    if (subject) params.set("subject", subject);
    if (body) params.set("body", body);
    const qs = params.toString();
    window.open(`mailto:${to}${qs ? `?${qs}` : ""}`, "_self");
    return `Drafting an email to ${to}, sir.`;
  }

  // ── Text / SMS ──
  const smsM = t.match(/\b(?:text|sms|message)\s+(.+?)(?:\s+saying\s+(.+))?[.?!]*$/i);
  if (smsM) {
    const target = smsM[1].trim();
    const body = (smsM[2] ?? "").trim();
    const digits = target.replace(/[^\d+]/g, "");
    const to = digits.length >= 4 ? digits : target;
    const qs = body ? `?&body=${encodeURIComponent(body)}` : "";
    window.open(`sms:${to}${qs}`, "_self");
    return `Preparing a text to ${target}, sir.`;
  }

  // ── Call: number ──
  const callNumM = t.match(/\b(?:call|dial|phone|ring)\s+([\d\s+\-().]{4,})/i);
  if (callNumM && callNumM[1]) {
    const digits = callNumM[1].replace(/[^\d+]/g, "");
    window.open(`tel:${digits}`, "_self");
    return `Dialing ${digits}, sir.`;
  }

  // ── Call: named contact (browser can't read contacts; open dialer) ──
  const callNameM = t.match(/\b(?:call|dial|phone|ring)\s+([a-z][a-z\s]{1,30})/i);
  if (callNameM && callNameM[1]) {
    const name = callNameM[1].replace(/[.?!]+$/, "").trim();
    window.open(`tel:${encodeURIComponent(name)}`, "_self");
    return `Opening the dialer for ${name}, sir. The browser can't reach your contacts, so please confirm the number.`;
  }

  // ── Add calendar event ──
  const evtM = t.match(/\badd\s+(?:an?\s+)?event\s+(?:for\s+)?(.+)/i);
  if (evtM && evtM[1]) {
    const title = evtM[1].replace(/[.?!]+$/, "").trim();
    window.open(`https://calendar.google.com/calendar/u/0/r/eventedit?text=${encodeURIComponent(title)}`, "_blank", "noopener");
    return `Creating a calendar event for ${title}, sir.`;
  }

  // ── Set alarm (browsers can't; guide the user) ──
  const alarmM = t.match(/\bset\s+(?:an?\s+)?alarm(?:\s+for\s+(.+))?/i);
  if (alarmM) {
    return "Alarms are native-only, sir — the browser can't schedule them. On mobile, please use your Clock app.";
  }

  // ── System settings (not available from the browser) ──
  if (/\b(open|show|go to)\b.*\bsettings\b/i.test(t) || /\b(turn on|enable|turn off|disable)\b/i.test(t)) {
    if (SETTINGS_KEYWORDS.test(t)) {
      return "System settings can't be opened from a browser, sir. On a phone, please open them from the notification shade.";
    }
  }

  // ── Known apps by name ──
  if (/\b(open|launch|start|play)\b/i.test(t)) {
    for (const app of APPS) {
      if (app.keys.test(t)) {
        openApp(app.scheme(), app.web());
        return `Opening ${app.label}, sir.`;
      }
    }
  }

  // ── Search ──
  const searchM = t.match(/\b(?:search|google|look up)\b\s+(?:for\s+)?(.+)/i);
  if (searchM && searchM[1]) {
    const q = searchM[1].replace(/[.?!]+$/, "").trim();
    window.open(`https://www.google.com/search?q=${encodeURIComponent(q)}`, "_blank", "noopener");
    return `Searching for ${q}.`;
  }

  // ── Generic "open <site>" website launcher ──
  const openM = t.match(/\b(?:open|launch|go to|visit)\b\s+(?:the\s+)?([a-z0-9][a-z0-9\s.-]{1,40}?)(?:\s+(?:website|site|page|app))?[.?!]*$/i);
  if (openM && openM[1]) {
    const raw = openM[1].trim().toLowerCase().replace(/\s+/g, "");
    const url = /^https?:\/\//i.test(raw)
      ? raw
      : raw.includes(".")
        ? `https://${raw}`
        : `https://www.${raw}.com`;
    window.open(url, "_blank", "noopener");
    return `Opening ${openM[1].trim()}, sir.`;
  }

  return null;
}

// Recognizes an image-generation request and returns the subject prompt,
// or null if the utterance is not an image request.
async function usageAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

export function extractVideoPrompt(text: string): string | null {
  const t = text.trim().replace(/[.?!]+$/, "");
  if (/```|<\/?[a-z]+>|\b(code|html|player|component|editor|website)\b/i.test(t)) return null;
  const en = t.match(/\b(?:generate|create|make|render)\s+(?:me\s+)?(?:an?\s+)?(?:ai\s+)?(?:video|clip|animation)\s+(?:of\s+|about\s+|on\s+)?(.+)/i);
  if (en?.[1] && en[1].length >= 2) return en[1].trim();
  const te = t.match(/^(?:oka|ek|ఒక)?\s*(.+?)\s+(?:video|vedio|clip|వీడియో|वीडियो)\s*(?:generate|create|make|chey\w*|cheyi|ivvu|kavali|banao|chahiye|చేయి|చెయ్యి|కావాలి|ఇవ్వు)\b/i);
  if (te?.[1] && te[1].length >= 2) return te[1].replace(/^(?:oka|ek|ఒక)\s+/i, "").trim();
  return null;
}

export function extractImagePrompt(text: string): string | null {
  const t = text.trim();
  // Find/show an existing photograph is web retrieval, not generation consent.
  if (!requestsImageGeneration(t)) return null;
  const patterns: RegExp[] = [
    /\b(?:generate|create|make|draw|render|design|paint|sketch)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|pic|photograph|art|artwork|wallpaper|poster|logo|illustration|drawing)\s+(?:of\s+|for\s+)?(.+)/i,
    /\b(?:show|give|get|find|fetch|send)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?:image|picture|photo|pic|photograph|wallpaper)\s+(?:of\s+)?(.+)/i,
    /\b(?:image|picture|photo|pic|wallpaper|poster|logo)\s+of\s+(.+)/i,
    /\b(?:draw|paint|sketch)\s+(?:me\s+)?(?:an?\s+)?(.+)/i,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m && m[1]) {
      return m[1].replace(/[.?!]+$/, "").trim();
    }
  }
  // Telugu / Tanglish / Hindi: "NTR image generate chey", "oka cat photo kavali", "పిల్లి ఫోటో చేయి"
  const img = "(?:image|imagee|img|photo|pic|picture|wallpaper|poster|logo|bomma|chitram|ఫోటో|ఇమేజ్|బొమ్మ|చిత్రం|तस्वीर|फोटो)";
  const verb =
    "(?:generate|create|make|draw|design|chey(?:yi|yu|i|andi)?|chei|cheyi|ivvu|ivu|kavali|kaavali|geeyi|geyyi|gii|banao|bana\\s*do|chahiye|dikhao|చేయి|చెయ్యి|చేయండి|ఇవ్వు|కావాలి|గీయి|బనाओ|चाहिए|दिखाओ)";
  const re = new RegExp(`^(?:oka|ek|ఒక)?\\s*(.+?)\\s+(?:ki|ka|ki\\s+oka|యొక్క)?\\s*${img}\\s*(?:${verb}\\b.*)?$`, "i");
  const m = t.replace(/[.?!]+$/, "").match(re);
  if (m && m[1] && (new RegExp(verb, "i").test(t) || /^(?:oka|ek|ఒక)\s/i.test(t))) {
    const subject = m[1].replace(/^(?:oka|ek|ఒక)\s+/i, "").trim();
    if (subject.length >= 2) return subject;
  }
  return null;
}

function SettingsMenu({
  open,
  onOpenChange,
  theme,
  setTheme,
  incognito,
  setIncognito,
  persona,
  setPersona,
  voiceSpeed,
  setVoiceSpeed,
  voicePitch,
  setVoicePitch,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  theme: "dark" | "light";
  setTheme: (t: "dark" | "light") => void;
  incognito: boolean;
  setIncognito: (v: boolean) => void;
  persona: PersonaId;
  setPersona: (p: PersonaId) => void;
  voiceSpeed: number;
  setVoiceSpeed: (v: number) => void;
  voicePitch: number;
  setVoicePitch: (v: number) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full border-l border-[color:var(--aura-lav)]/30 bg-[oklch(0.1_0.018_265/0.97)] p-0 backdrop-blur-xl sm:max-w-md"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(transparent 1px, transparent 1px), linear-gradient(90deg, transparent 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
        <SheetHeader className="relative border-b border-[color:var(--aura-lav)]/25 px-5 pb-4 pt-6">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close settings"
            className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--aura-lav)]/50 bg-background/70 text-[color:var(--aura-lav)] transition hover:bg-[color:var(--aura-lav)]/20"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-jarvis-pulse rounded-full bg-[color:var(--aura-lav)] shadow-[0_0_10px_var(--aura-lav)]" />
            <SheetTitle className="font-hud text-sm tracking-[0.25em] text-[color:var(--aura-lav)]">
              ◢ SYSTEM SETTINGS
            </SheetTitle>
          </div>
          <SheetDescription className="font-hud text-[10px] tracking-widest text-muted-foreground">
            CALIBRATE INTERFACE
          </SheetDescription>
        </SheetHeader>

        <div className="relative flex flex-col gap-5 px-5 py-6">
          {/* Theme */}
          <div className="rounded-md border border-[color:var(--aura-lav)]/30 bg-[color:var(--aura-lav)]/[0.03] p-4">
            <div className="mb-3 font-hud text-[10px] tracking-widest text-[color:var(--aura-lav)]">
              ◢ APPEARANCE
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {theme === "dark" ? (
                  <Moon className="h-4 w-4 text-[color:var(--aura-lav)]" />
                ) : (
                  <Sun className="h-4 w-4 text-[color:var(--jarvis-gold)]" />
                )}
                <div className="flex flex-col leading-tight">
                  <span className="text-sm text-foreground">Theme</span>
                  <span className="font-hud text-[9px] tracking-widest text-muted-foreground">
                    {theme === "dark" ? "DARK MODE" : "LIGHT MODE"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`font-hud rounded border px-2 py-1 text-[10px] tracking-widest transition ${
                    theme === "dark"
                      ? "border-[color:var(--aura-lav)] bg-[color:var(--aura-lav)]/20 text-[color:var(--aura-lav)]"
                      : "border-border/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  DARK
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`font-hud rounded border px-2 py-1 text-[10px] tracking-widest transition ${
                    theme === "light"
                      ? "border-[color:var(--jarvis-gold)] bg-[color:var(--jarvis-gold)]/20 text-[color:var(--jarvis-gold)]-gold"
                      : "border-border/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  LIGHT
                </button>
              </div>
            </div>
          </div>

          {/* Voice persona */}
          <div className="rounded-md border border-[color:var(--aura-lav)]/30 bg-[color:var(--aura-lav)]/[0.03] p-4">
            <div className="mb-3 font-hud text-[10px] tracking-widest text-[color:var(--aura-lav)]">
              ◢ VOICE PERSONA
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PERSONA_LIST.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPersona(p.id)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition ${
                    persona === p.id
                      ? "border-[color:var(--aura-lav)] bg-[color:var(--aura-lav)]/15"
                      : "border-border/60 hover:border-[color:var(--aura-lav)]/50"
                  }`}
                >
                  <div
                    className={`font-hud text-[11px] tracking-widest ${
                      persona === p.id
                        ? "text-[color:var(--aura-lav)]"
                        : "text-foreground"
                    }`}
                  >
                    {p.label}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                    {p.tagline}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Incognito */}
          <div className="rounded-md border border-[color:var(--aura-lav)]/30 bg-[color:var(--aura-lav)]/[0.03] p-4">
            <div className="mb-3 font-hud text-[10px] tracking-widest text-[color:var(--aura-lav)]">
              ◢ PRIVACY
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <EyeOff className={`h-4 w-4 ${incognito ? "text-[color:var(--jarvis-gold)]" : "text-muted-foreground"}`} />
                <div className="flex flex-col leading-tight">
                  <span className="text-sm text-foreground">Incognito mode</span>
                  <span className="font-hud text-[9px] tracking-widest text-muted-foreground">
                    AURA WON'T SAVE HISTORY
                  </span>
                </div>
              </div>
              <Switch checked={incognito} onCheckedChange={setIncognito} aria-label="Toggle incognito mode" />
            </div>
            {incognito && (
              <div className="mt-3 rounded border border-[color:var(--jarvis-gold)]/40 bg-[color:var(--jarvis-gold)]/10 p-2 font-hud text-[9px] tracking-widest text-[color:var(--jarvis-gold)]-gold">
                ▮ STEALTH ACTIVE — TRANSMISSIONS NOT LOGGED
              </div>
            )}
          </div>

          {/* Voice calibration */}
          <div className="rounded-md border border-[color:var(--aura-lav)]/30 bg-[color:var(--aura-lav)]/[0.03] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="font-hud text-[10px] tracking-widest text-[color:var(--aura-lav)]">
                ◢ VOICE CALIBRATION
              </div>
              <button
                type="button"
                onClick={() => { setVoiceSpeed(0.95); setVoicePitch(0); }}
                className="font-hud text-[10px] text-muted-foreground transition hover:text-foreground"
              >
                RESET ▸
              </button>
            </div>
            <VoiceSlider
              label="SPEED"
              value={voiceSpeed}
              min={0.7}
              max={1.3}
              step={0.05}
              display={`${voiceSpeed.toFixed(2)}×`}
              minLabel="Slow"
              maxLabel="Fast"
              onChange={setVoiceSpeed}
              accent="cyan"
            />
            <div className="h-4" />
            <VoiceSlider
              label="PITCH"
              value={voicePitch}
              min={-3}
              max={3}
              step={1}
              display={voicePitch > 0 ? `+${voicePitch}` : `${voicePitch}`}
              minLabel="Deeper"
              maxLabel="Higher"
              onChange={(v) => setVoicePitch(Math.round(v))}
              accent="gold"
            />
          </div>

        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---------- Upload Menu ----------
function fileToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Image decode failed"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unsupported"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function UploadMenu({ onImage, onDoc, disabled }: { onImage: (dataUrl: string) => void; onDoc?: (d: { name: string; text: string; file?: File }) => void; disabled?: boolean }) {
  const photoRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (f: File | undefined | null) => {
    if (!f) return;
    setErr(null);
    void import("@/lib/uploadLibrary").then((m) => m.addUpload(f)).catch(() => {});
    try {
      if (f.type.startsWith("image/")) {
        onImage(await fileToDataUrl(f, 1024));
        return;
      }
      const { extractDocText } = await import("@/lib/docExtract");
      const text = await extractDocText(f);
      onDoc?.({ name: f.name, text, file: f });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    }
  };

  return (
    <>
      <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => void handleFile(e.target.files?.[0])} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void handleFile(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*,.pdf,.pptx,.docx,.xlsx,.ppt,.doc,.xls,.txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.py,.java,.c,.cpp" hidden onChange={(e) => void handleFile(e.target.files?.[0])} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label="Attach file"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border text-foreground transition hover:bg-card disabled:opacity-40"
          >
            <Plus className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={8} className="w-52 border-[color:var(--aura-lav)]/40 bg-[oklch(0.1_0.018_265/0.97)] backdrop-blur-xl">
          <DropdownMenuLabel className="font-hud text-[10px] tracking-widest text-[color:var(--aura-lav)]">
            ATTACH
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-[color:var(--aura-lav)]/25" />
          <DropdownMenuItem onSelect={() => photoRef.current?.click()} className="cursor-pointer gap-2 focus:bg-[color:var(--aura-lav)]/10">
            <ImageIcon className="h-4 w-4 text-[color:var(--aura-lav)]" />
            <span>Photos</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => cameraRef.current?.click()} className="cursor-pointer gap-2 focus:bg-[color:var(--aura-lav)]/10">
            <Camera className="h-4 w-4 text-[color:var(--aura-lav)]" />
            <span>Camera</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileRef.current?.click()} className="cursor-pointer gap-2 focus:bg-[color:var(--aura-lav)]/10">
            <FileText className="h-4 w-4 text-[color:var(--aura-lav)]" />
            <span>Files</span>
          </DropdownMenuItem>
          {err && (
            <div className="px-2 py-1 text-[10px] text-[color:var(--jarvis-red)]">{err}</div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

// ---------- Account Sheet (laptop) ----------
function AccountSheet({
  open,
  onOpenChange,
  user,
  onUpdated,
  plan,
  onUpgrade,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: { name: string; email: string; avatarUrl?: string | null };
  onUpdated: (next: { name?: string; email?: string; avatarUrl?: string | null }) => void;
  plan: AccountPlan;
  onUpgrade?: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto border-l border-border/40 bg-[oklch(0.13_0.006_265/0.98)] p-0 backdrop-blur-xl sm:max-w-md [&>button:first-of-type]:hidden">
        <SheetHeader className="flex flex-row items-center gap-2 space-y-0 px-5 pb-2 pt-5 text-left">
          <SheetTitle className="flex-1 text-lg font-semibold text-foreground">Account</SheetTitle>
          <SheetDescription className="sr-only">Your AURA account details</SheetDescription>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-muted/40 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </SheetHeader>
        <div className="px-4 pb-6">
          <AccountPanel
            user={user}
            plan={plan}
            isAdmin={user.email?.toLowerCase() === "justdeepak000@gmail.com"}
            onUpdated={onUpdated}
            onUpgrade={onUpgrade}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function RotatingPrompts({ children }: { children: (items: ReturnType<typeof useRotatingPrompts>) => import("react").ReactNode }) {
  return <>{children(useRotatingPrompts())}</>;
}

const PROMPT_POOL = [
  [Search, "Research", "Get clear, detailed answers", "Help me research a topic in detail"],
  [Search, "Compare", "Pros and cons side by side", "Compare two options for me with pros and cons"],
  [Search, "Fact check", "Is it true or fake?", "Help me check if something I heard is true"],
  [Code2, "Write", "Create, edit, format text", "Help me write something"],
  [Code2, "Email", "Draft a polite email", "Help me write a polite email"],
  [Code2, "Debug code", "Find and fix errors", "Help me find the bug in my code"],
  [Lightbulb, "Learn", "Simple explanations", "Explain a concept simply"],
  [Lightbulb, "Exam prep", "Quick revision notes", "Make quick revision notes for my exam"],
  [Lightbulb, "Quiz me", "Test what you know", "Give me a short quiz on a topic I choose"],
  [Compass, "Explore", "Discover new ideas", "Give me some new ideas to explore"],
  [Compass, "Plan my day", "Simple study timetable", "Help me plan a study timetable for today"],
  [Compass, "Career", "Paths and next steps", "Suggest career paths based on my interests"],
] as const;

// Same first set on server and client (no hydration mismatch). A random set is
// picked once per app load, so cards never change while the user is on screen —
// they only refresh when the app is closed and reopened (new chat screen).
function useRotatingPrompts() {
  const [start, setStart] = useState(0);
  useEffect(() => {
    setStart(Math.floor(Math.random() * 3));
  }, []);
  return [0, 1, 2, 3].map((g) => {
    const [icon, label, sub, prompt] = PROMPT_POOL[g * 3 + start];
    return { icon, label, sub, prompt };
  });
}

function ChatThemeSync({ active }: { active: boolean }) {
  useEffect(() => { setChatThemeActive(active); }, [active]);
  return null;
}
