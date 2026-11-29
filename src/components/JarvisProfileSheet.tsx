import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BrainStatus } from "@/components/BrainStatus";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Info,
  Briefcase,
  Sparkles,
  Crown,
  Smile,
  BookOpen,
  AtSign,
  Settings,
  SquareActivity,
  Bell,
  AudioLines,
  ShieldCheck,
  LockKeyhole,
  HardDrive,
  ShieldHalf,
  Archive,
  LifeBuoy,
  LayoutDashboard,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Check,
  Search,
  X,
  Mail,
  Loader2,
  Plus,
} from "lucide-react";
import { McpApps, AppIcon, appLogo, useConnectedApps } from "@/components/McpApps";
import { MemoryPanel, MemorySummary, TasksPanel, UsagePanel } from "@/components/ProfilePanels";
import { AccountPanel } from "@/components/AccountPanel";
import { StoragePanel } from "@/components/JarvisStorageSheet";
import { DataControlsPanel } from "@/components/JarvisDataControls";
import { PERSONA_LIST, type PersonaId } from "@/lib/jarvisPersonas";
import { CHAT_THEMES, applyChatTheme, loadChatTheme, type ChatThemeId } from "@/lib/chatTheme";
import { MAX_REF_PHOTOS, loadRefPhotos, saveRefPhotos } from "@/lib/refPhotos";
import {
  ACCENTS,
  BASE_STYLES,
  CHARACTERISTICS,
  LANGUAGES,
  applyAccent,
  resolveTheme,
  type AccentId,
  type Appearance,
  type BaseStyle,
  type LanguageId,
  type PluginPermission,
  DEFAULT_PREFS,
  loadPrefs,
  savePrefs,
  type AuraPrefs,
  type Level,
} from "@/lib/auraPrefs";

type View =
  | "main" | "account" | "storage" | "personal" | "memory" | "plugins" | "general" | "usage"
  | "notifications" | "voice" | "safety" | "security" | "privacy" | "history" | "help"
  | "memory-summary" | "memory-saved" | "plugins-browse" | "plugins-permissions" | "ref-photos";

/** Where the back arrow goes from each inner page. */
const PARENT: Partial<Record<View, View>> = {
  "memory-summary": "memory",
  "memory-saved": "memory",
  "plugins-browse": "plugins",
  "plugins-permissions": "plugins",
  "ref-photos": "general",
};

const TITLES: Record<View, string> = {
  main: "Settings",
  account: "",
  storage: "Storage",
  personal: "Personalization",
  memory: "Memory",
  "memory-summary": "Memory summary",
  "memory-saved": "Saved memories",
  plugins: "Plugins",
  "plugins-browse": "Browse plugins",
  "plugins-permissions": "Permissions",
  general: "General",
  "ref-photos": "Reference photos",
  usage: "Usage and limits",
  notifications: "Notifications",
  voice: "Voice",
  safety: "Safety & wellbeing",
  security: "Security and login",
  privacy: "Privacy center",
  history: "History and data",
  help: "Help & Support",
};

type IconT = typeof Settings;
type MainRow = { label: string; icon: React.ReactNode; value?: string; run?: () => void; tone?: "danger" | "accent"; chevron?: boolean };

const ADMIN_EMAIL = "justdeepak000@gmail.com";
const BREAK_MS = 45 * 60 * 1000;

export function JarvisProfileSheet({
  open,
  onOpenChange,
  user,
  avatarUrl,
  pinEnabled,
  onTogglePin,
  onSignOut,
  onSignOutAll,
  onOpenUpgrade,
  paidPlans = [],
  theme,
  setTheme,
  persona,
  setPersona,
  voiceSpeed,
  setVoiceSpeed,
  voicePitch,
  setVoicePitch,
  voiceReplies,
  setVoiceReplies,
  handsFree,
  setHandsFree,
  imageGen,
  setImageGen,
  incognito,
  setIncognito,
  history = [],
  onClearHistory,
  onAccountUpdated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  user: { name: string; email: string };
  avatarUrl?: string | null;
  onNewChat?: () => void;
  onOpenHistory?: () => void;
  onOpenProfile: () => void;
  onOpenSettings?: () => void;
  onOpenVoiceMode?: () => void;
  onOpenLiveVision: () => void;
  onOpenScreenShare: () => void;
  onOpenStorage: () => void;
  onOpenDataControls: () => void;
  pinEnabled: boolean;
  onTogglePin: () => void;
  onSignOut: () => void;
  onSignOutAll?: () => void;
  onOpenUpgrade?: () => void;
  paidPlans?: string[];
  theme: "dark" | "light";
  setTheme: (t: "dark" | "light") => void;
  persona: PersonaId;
  setPersona: (p: PersonaId) => void;
  voiceSpeed: number;
  setVoiceSpeed: (v: number) => void;
  voicePitch: number;
  setVoicePitch: (v: number) => void;
  voiceReplies: boolean;
  setVoiceReplies: (v: boolean) => void;
  handsFree: boolean;
  setHandsFree: (v: boolean) => void;
  imageGen: boolean;
  setImageGen: (v: boolean) => void;
  incognito: boolean;
  setIncognito: (v: boolean) => void;
  history?: unknown[];
  onClearHistory?: () => void;
  onAccountUpdated?: (next: { name?: string; email?: string; avatarUrl?: string | null }) => void;
}) {
  const [view, setView] = useState<View>("main");
  const [query, setQuery] = useState("");
  const [prefs, setPrefs] = useState<AuraPrefs>(DEFAULT_PREFS);
  const [chatTheme, setChatTheme] = useState<ChatThemeId>("graphite");
  useEffect(() => { setChatTheme(loadChatTheme()); }, []);
  const [notifPerm, setNotifPerm] = useState<string>("default");
  const [pluginOpen, setPluginOpen] = useState<string | undefined>(undefined);
  const [refCount, setRefCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPrefs(loadPrefs());
    setRefCount(loadRefPhotos().length);
    if (typeof Notification !== "undefined") setNotifPerm(Notification.permission);
  }, [open]);

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); }, [view]);

  // Safety & wellbeing: gentle break reminder while the app stays open.
  useEffect(() => {
    if (!prefs.breakReminders) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") toast("Time for a short break? ☕", { description: "You've been chatting for a while." });
    }, BREAK_MS);
    return () => window.clearInterval(t);
  }, [prefs.breakReminders]);

  const update = (patch: Partial<AuraPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });
  };

  const plan = paidPlans.includes("AURA Ultra") ? "ultra" : "free";
  const initials = (user.name || user.email || "?").trim().slice(0, 2).toUpperCase();
  const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL;

  const close = () => {
    setView("main");
    setQuery("");
    onOpenChange(false);
  };
  const act = (fn: () => void) => () => {
    close();
    fn();
  };
  const go = (v: View) => () => setView(v);
  const back = () => (view === "main" ? close() : setView(PARENT[view] ?? "main"));

  const ic = (I: IconT) => <Chip><I className="h-[18px] w-[18px]" strokeWidth={1.9} /></Chip>;
  const avatarIcon = (
    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-aura text-[11px] font-medium text-primary-foreground">
      {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );

  const groups: { label?: string; rows: MainRow[] }[] = [
    { label: "Membership", rows: [
      { label: "Account", icon: avatarIcon, value: user.name, run: go("account") },
      { label: "Workspace", icon: ic(Briefcase), value: "Personal", chevron: false },
      ...(onOpenUpgrade
        ? [plan === "free"
            ? { label: "Upgrade to AURA Pro", icon: ic(Sparkles), tone: "accent" as const, run: act(onOpenUpgrade) }
            : { label: "My Subscription", icon: ic(Crown), value: "Ultra", run: act(onOpenUpgrade) }]
        : []),
    ] },
    { label: "Your AURA", rows: [
      { label: "Personalization", icon: ic(Smile), run: go("personal") },
      { label: "Memory", icon: ic(BookOpen), run: go("memory") },
      { label: "Plugins", icon: ic(AtSign), run: go("plugins") },
    ] },
    { label: "Preferences", rows: [
      { label: "General", icon: ic(Settings), run: go("general") },
      { label: "Usage and limits", icon: ic(SquareActivity), run: go("usage") },
      { label: "Notifications", icon: ic(Bell), run: go("notifications") },
      { label: "Voice", icon: ic(AudioLines), run: go("voice") },
      { label: "Safety & wellbeing", icon: ic(ShieldCheck), run: go("safety") },
      { label: "Security and login", icon: ic(LockKeyhole), run: go("security") },
      { label: "Storage", icon: ic(HardDrive), run: go("storage") },
      { label: "Privacy center", icon: ic(ShieldHalf), run: go("privacy") },
      { label: "History and data", icon: ic(Archive), run: go("history") },
      { label: "Help & Support", icon: ic(LifeBuoy), run: go("help") },
      ...(isAdmin ? [{ label: "Admin Command Center", icon: ic(LayoutDashboard), run: act(() => { window.location.href = "/admin"; }) }] : []),
    ] },
    { rows: [{ label: "Log out", icon: <Chip tone="danger"><LogOut className="h-[18px] w-[18px]" strokeWidth={1.9} /></Chip>, tone: "danger", chevron: false, run: act(onSignOut) }] },
  ];

  const q = query.trim().toLowerCase();
  // Without a search the Account row lives in the profile card at the top.
  const shownGroups = q
    ? [{ label: "Results", rows: groups.flatMap((g) => g.rows).filter((r) => r.label.toLowerCase().includes(q)) }].filter((g) => g.rows.length)
    : groups.map((g) => ({ ...g, rows: g.rows.filter((r) => r.label !== "Account") })).filter((g) => g.rows.length);
  const planLabel = plan === "free" ? "Free" : "Ultra";

  const askNotif = async () => {
    if (typeof Notification === "undefined") return toast.error("This browser doesn't support notifications");
    const r = await Notification.requestPermission();
    setNotifPerm(r);
    if (r === "granted") {
      // Android Chrome forbids `new Notification()`; it must go through the service worker.
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) await reg.showNotification("AURA", { body: "Notifications are on." });
        else new Notification("AURA", { body: "Notifications are on." });
      } catch {
        toast.success("Notifications are on.");
      }
    } else toast("Notifications are blocked — allow them in your browser settings.");
  };

  const title = TITLES[view];
  const levelOpts: [Level, string][] = [["default", "Default"], ["more", "More"], ["less", "Less"]];

  return (
    <Sheet open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <SheetContent
        side="bottom"
        className="aura-settings aura-account-settings inset-0 flex h-[100dvh] max-h-[100dvh] w-full flex-col gap-0 rounded-none border-0 bg-settings p-0 [&>button:first-of-type]:hidden"
      >
        {/* Header: quiet back chevron, serif page title, info on the main page */}
        <div className={`flex shrink-0 items-center gap-1.5 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+10px)] ${view === "account" ? "absolute inset-x-0 top-0 z-10" : "relative"}`}>
          <IconButton onClick={back} label={view === "main" ? "Close settings" : "Back"}>
            {view === "main" ? <X className="h-[22px] w-[22px]" strokeWidth={1.8} /> : <ChevronLeft className="h-6 w-6" strokeWidth={1.8} />}
          </IconButton>
          <SheetTitle className={title && view !== "main" ? "min-w-0 truncate font-serif text-[25px] leading-none tracking-tight text-foreground" : "sr-only"}>{title || "Account"}</SheetTitle>
          <SheetDescription className="sr-only">AURA settings</SheetDescription>
          {view === "main" && (
            <IconButton onClick={go("help")} label="About AURA" className="ml-auto">
              <Info className="h-[20px] w-[20px]" strokeWidth={1.8} />
            </IconButton>
          )}
        </div>

        <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className={`mx-auto w-full max-w-[560px] px-4 ${view === "account" ? "pt-3" : "pt-3"} pb-12`}>
            {view === "main" ? (
              <>
                <div className="px-1 pb-5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-aura">AURA · Control room</div>
                  <h1 aria-hidden className="mt-1.5 font-serif text-[42px] leading-[1.02] tracking-tight text-foreground">Settings</h1>
                </div>

                <div className="mb-6 flex h-12 items-center gap-2.5 rounded-2xl border border-settings-line bg-settings-card/70 px-4 transition focus-within:border-aura/50">
                  <Search className="h-[18px] w-[18px] text-muted-foreground" strokeWidth={1.9} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a setting" aria-label="Search settings"
                    className="flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground" />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-muted-foreground">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {!q && (
                  <button type="button" onClick={go("account")}
                    className="mb-7 flex w-full items-center gap-4 rounded-[22px] border border-settings-line bg-settings-card p-4 text-left transition active:scale-[0.99]">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-aura text-[17px] font-medium text-primary-foreground ring-2 ring-aura/40 ring-offset-2 ring-offset-settings-card">
                      {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-serif text-[23px] leading-tight text-foreground">{user.name || "Your account"}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{user.email}</span>
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-aura/15 px-2.5 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-aura">
                        {plan !== "free" && <Crown className="h-3 w-3" strokeWidth={2} />}{planLabel} plan
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </button>
                )}

                {shownGroups.length === 0 && <p className="px-2 py-10 text-center text-[15px] text-muted-foreground">No settings match "{query}".</p>}
                {shownGroups.map((g, gi) => (
                  <Group key={g.label ?? gi} label={g.label}>
                    {g.rows.map((r) => (
                      <Row key={r.label} label={r.label} icon={r.icon} value={r.value} onClick={r.run} tone={r.tone}
                        chevron={r.chevron === false ? false : "right"} />
                    ))}
                  </Group>
                ))}
                {isAdmin && !q && <BrainStatus />}
                {!q && <p className="mt-2 text-center font-serif text-[15px] italic text-muted-foreground">AURA</p>}
              </>
            ) : view === "account" ? (
              <div className="pt-[calc(env(safe-area-inset-top)+0px)]">
              <AccountPanel
                user={{ name: user.name, email: user.email, avatarUrl }}
                plan={plan}
                isAdmin={isAdmin}
                onUpdated={(next) => onAccountUpdated?.(next)}
                onUpgrade={onOpenUpgrade ? act(onOpenUpgrade) : undefined}
              />
              </div>
            ) : view === "storage" ? (
              <StoragePanel active={open && view === "storage"} />
            ) : view === "personal" ? (
              <>
                <Group caption="Use these preferences in every new reply.">
                  <ToggleRow label="Enable customization" checked={prefs.enabled} onChange={(v) => update({ enabled: v })} />
                </Group>
                <div className={prefs.enabled ? "" : "pointer-events-none opacity-50"}>
                  <Group caption="Set the style and tone AURA uses when replying.">
                    <ChoiceRow<BaseStyle> label="Base style and tone" value={prefs.baseStyle}
                      options={BASE_STYLES.map((s) => [s.id, s.id, s.hint])} onChange={(v) => update({ baseStyle: v })} />
                  </Group>
                  <Group label="Characteristics" caption="Choose extra customizations on top of your base style.">
                    {CHARACTERISTICS.map((c) => (
                      <ChoiceRow<Level> key={c.key} label={c.label} value={prefs.traits[c.key]} options={levelOpts}
                        onChange={(v) => update({ traits: { ...prefs.traits, [c.key]: v } })} />
                    ))}
                  </Group>
                  <Group label="Custom instructions">
                    <TextArea value={prefs.instructions} onChange={(v) => update({ instructions: v })} max={1500}
                      placeholder="Additional behavior, style, and tone preferences" />
                  </Group>
                  <Group label="About you">
                    <TextField value={prefs.nickname} onChange={(v) => update({ nickname: v })} max={40} placeholder="Nickname" />
                    <TextField value={prefs.occupation} onChange={(v) => update({ occupation: v })} max={120} placeholder="Occupation" />
                    <TextArea value={prefs.about} onChange={(v) => update({ about: v })} max={1500}
                      placeholder="More about you — interests, values, or preferences to keep in mind" />
                  </Group>
                </div>
              </>
            ) : view === "memory" ? (
              <>
                <Group caption={<>Let AURA personalize your experience based on your chats, files, and connected apps. <Link onClick={go("help")}>Learn more</Link></>}>
                  <ToggleRow label="Enable memory" checked={prefs.memory} onChange={(v) => update({ memory: v })} />
                </Group>
                <Group caption={<>View an overview of what AURA has learned about you. Use <Link onClick={go("personal")}>custom instructions</Link> for information you'd like it to always keep in mind. You can still manage your old <Link onClick={go("memory-saved")}>saved memories</Link>.</>}>
                  <Row label="Memory summary" onClick={go("memory-summary")} chevron="right" />
                </Group>
              </>
            ) : view === "memory-summary" ? (
              <MemorySummary onManage={go("memory-saved")} />
            ) : view === "memory-saved" ? (
              <MemoryPanel />
            ) : view === "plugins" ? (
              <>
                <Group label="Preferences">
                  <Row label="Permissions" value={prefs.pluginPermission === "ask" ? "Always ask" : "Allow low-risk"}
                    onClick={go("plugins-permissions")} chevron="right" />
                </Group>
                <PluginsAdded onOpen={(id) => { setPluginOpen(id); setView("plugins-browse"); }} />
                <Group>
                  <Row label="Browse plugins" icon={<Chip><FourDots /></Chip>} onClick={() => { setPluginOpen(undefined); setView("plugins-browse"); }} chevron="right" />
                </Group>
              </>
            ) : view === "plugins-browse" ? (
              <McpApps initialOpen={pluginOpen} />
            ) : view === "plugins-permissions" ? (
              <Group caption="Anything that sends, deletes or changes data always needs your Allow tap.">
                {([
                  ["low", "Allow low-risk", "Plugins can read on their own. AURA asks before any change."],
                  ["ask", "Always ask", "AURA asks before every plugin action, even reading."],
                ] as [PluginPermission, string, string][]).map(([id, label, desc]) => (
                  <Row key={id} label={label} desc={desc} onClick={() => update({ pluginPermission: id })}
                    right={prefs.pluginPermission === id ? <Check className="h-5 w-5 text-aura" /> : null} />
                ))}
              </Group>
            ) : view === "general" ? (
              <>
                <Group>
                  <ChoiceRow<Appearance> label="Appearance" value={prefs.appearance}
                    options={[["system", "System"], ["dark", "Dark"], ["light", "Light"]]}
                    onChange={(v) => { update({ appearance: v }); setTheme(resolveTheme(v)); }} />
                  <ChoiceRow<AccentId> label="Accent color" value={prefs.accent}
                    swatches={Object.fromEntries(ACCENTS.map((a) => [a.id, a.color]))}
                    options={ACCENTS.map((a) => [a.id, a.label])}
                    onChange={(v) => { update({ accent: v }); applyAccent(v); }} />
                  <ChoiceRow<ChatThemeId> label="Chat theme" value={chatTheme}
                    options={CHAT_THEMES.map((t) => [t.id, t.label])}
                    onChange={(v) => { setChatTheme(v); applyChatTheme(v); }} />
                </Group>
                <Group label="Nickname" bare>
                  <input value={prefs.nickname} onChange={(e) => update({ nickname: e.target.value.slice(0, 40) })}
                    placeholder="Choose nickname" aria-label="Nickname"
                    className="h-[52px] w-full rounded-[16px] border border-settings-line bg-settings-card px-4 text-[15.5px] text-foreground outline-none placeholder:text-muted-foreground focus:border-aura/50" />
                </Group>
                <Group>
                  <ChoiceRow<LanguageId> label="App language" value={prefs.language}
                    options={LANGUAGES.map((l) => [l.id, l.label])} onChange={(v) => update({ language: v })} />
                </Group>
                <Group caption="These photos help AURA create images that look more like you.">
                  <Row label="Reference photos" value={refCount ? `${refCount} added` : "Add"} onClick={go("ref-photos")} chevron="right" />
                </Group>
                <Group label="Intelligence">
                  <ChoiceRow<Level> label="Visual answers" value={prefs.visualAnswers} options={levelOpts}
                    onChange={(v) => update({ visualAnswers: v })} />
                </Group>
                <Group caption="AURA can use general knowledge to give fast, in-depth answers. These aren't personalized and don't use memory.">
                  <ToggleRow label="Fast answers" checked={prefs.fastAnswers} onChange={(v) => update({ fastAnswers: v })} />
                </Group>
                <Group caption="AURA can give you suggestions on the new chat screen.">
                  <ToggleRow label="Homepage suggestions" checked={prefs.homeSuggestions} onChange={(v) => update({ homeSuggestions: v })} />
                </Group>
                <Group>
                  <ToggleRow label="Web search" checked={prefs.webSearch} onChange={(v) => update({ webSearch: v })} />
                  <ToggleRow label="Library search" checked={prefs.librarySearch} onChange={(v) => update({ librarySearch: v })} />
                </Group>
                <Group caption="Create pictures when you ask for an image, and vibrate on long-press actions.">
                  <ToggleRow label="Image generation" checked={imageGen} onChange={setImageGen} />
                  <ToggleRow label="Haptic feedback" checked={prefs.haptics} onChange={(v) => update({ haptics: v })} />
                </Group>
              </>
            ) : view === "ref-photos" ? (
              <RefPhotos onChange={setRefCount} />
            ) : view === "usage" ? (
              <UsagePanel paid={plan !== "free"} onUpgrade={onOpenUpgrade ? act(onOpenUpgrade) : undefined} />
            ) : view === "notifications" ? (
              <>
                <Group caption={notifPerm === "denied" ? "Notifications are blocked. Allow them in your browser or device settings." : "Get an alert when a scheduled task finishes."}>
                  <Row label="Push notifications"
                    right={notifPerm === "granted"
                      ? <span className="text-[14.5px] text-aura">On</span>
                      : <button type="button" onClick={() => void askNotif()} className="rounded-lg bg-aura px-3.5 py-1.5 text-[14px] font-medium text-primary-foreground">Allow</button>} />
                </Group>
                <div className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Scheduled tasks</div>
                <TasksPanel />
              </>
            ) : view === "voice" ? (
              <>
                <Group label="Voice">
                  {PERSONA_LIST.map((p) => (
                    <Row key={p.id} label={p.label} desc={p.tagline} onClick={() => setPersona(p.id)}
                      right={persona === p.id ? <Check className="h-5 w-5 text-aura" /> : null} />
                  ))}
                </Group>
                <Group label="Speech">
                  <Range label="Speed" value={voiceSpeed} min={0.7} max={1.3} step={0.05} display={`${voiceSpeed.toFixed(2)}×`} onChange={setVoiceSpeed} />
                  <Range label="Pitch" value={voicePitch} min={-3} max={3} step={1} display={voicePitch > 0 ? `+${voicePitch}` : `${voicePitch}`} onChange={(v) => setVoicePitch(Math.round(v))} />
                  <Row label="Reset speed & pitch" onClick={() => { setVoiceSpeed(0.95); setVoicePitch(0); }} />
                </Group>
                <Group caption="Hands-free keeps the mic listening after each spoken reply.">
                  <ToggleRow label="Voice replies" checked={voiceReplies} onChange={setVoiceReplies} />
                  <ToggleRow label="Hands-free listening" checked={handsFree} onChange={setHandsFree} />
                </Group>
              </>
            ) : view === "safety" ? (
              <Group caption="AURA can make mistakes. Check important information, and reach out to a professional for medical, legal or financial decisions.">
                <ToggleRow label="Break reminders" desc="A gentle nudge every 45 minutes" checked={prefs.breakReminders} onChange={(v) => update({ breakReminders: v })} />
              </Group>
            ) : view === "security" ? (
              <>
                <Group caption="Ask for a 4-digit PIN every time AURA opens on this device.">
                  <ToggleRow label="App PIN lock" checked={pinEnabled} onChange={() => (pinEnabled ? onTogglePin() : act(onTogglePin)())} />
                </Group>
                <Group>
                  <Row label="Log out of this device" onClick={act(onSignOut)} />
                  {onSignOutAll && <Row label="Log out of all devices" tone="danger" onClick={act(onSignOutAll)} />}
                </Group>
              </>
            ) : view === "privacy" ? (
              <>
                <div className="mb-8"><DataControlsPanel section="privacy" incognito={incognito} setIncognito={setIncognito} /></div>
                <Group caption="Your chat history stays on this device. Memories sync to your account so AURA knows you everywhere.">
                  <Row label="Memory" onClick={go("memory")} chevron="right" />
                  <Row label="History and data" onClick={go("history")} chevron="right" />
                </Group>
              </>
            ) : view === "history" ? (
              <>
                <div className="mb-3"><DataControlsPanel section="data" incognito={incognito} setIncognito={setIncognito}
                  chatCount={history.length} onClearHistory={onClearHistory} /></div>
                <p className="px-1 text-[13px] text-muted-foreground">Deleting can't be undone. Export first if you want a copy.</p>
              </>
            ) : (
              <>
                <Group label="Common questions">
                  {[
                    { q: "Voice not responding?", a: "Allow microphone access in your browser or device settings, then tap the mic once." },
                    { q: "Live Vision shows a black screen?", a: "Grant camera permission and make sure no other app is using the camera." },
                    { q: "Forgot your PIN?", a: "Sign out and back in, then turn the PIN off and on again in Security and login." },
                  ].map((f) => <Row key={f.q} label={f.q} desc={f.a} />)}
                </Group>
                <Group caption="We usually reply within a day.">
                  <a href="mailto:a68789557@gmail.com?subject=AURA%20Support"
                    className="flex min-h-[54px] items-center gap-3 px-4 text-[15.5px] text-foreground transition active:bg-foreground/5">
                    <Chip><Mail className="h-[18px] w-[18px]" strokeWidth={1.9} /></Chip>
                    <span className="flex-1">Contact support</span>
                    <ChevronRight className="h-[18px] w-[18px] text-muted-foreground/70" />
                  </a>
                </Group>
              </>
            )}
          </div>
        </div>

      </SheetContent>
    </Sheet>
  );
}

/* ───────────────────────── building blocks ───────────────────────── */

function IconButton({ onClick, label, className = "", children }: { onClick: () => void; label: string; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground transition hover:bg-foreground/5 active:scale-95 ${className}`}>
      {children}
    </button>
  );
}

/** Small rounded tile that holds a row icon, tinted with the AURA accent. */
function Chip({ tone, children }: { tone?: "danger"; children: React.ReactNode }) {
  return (
    <span className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${tone === "danger" ? "bg-destructive/12 text-destructive" : "bg-aura/12 text-aura"}`}>
      {children}
    </span>
  );
}

/** A rounded card of rows with an optional label above and caption below. */
function Group({ label, caption, bare, children }: { label?: string; caption?: React.ReactNode; bare?: boolean; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      {label && <div className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{label}</div>}
      {bare ? children : (
        <div className="overflow-hidden rounded-[20px] border border-settings-line bg-settings-card divide-y divide-settings-line">{children}</div>
      )}
      {caption && <p className="mt-2 px-1 text-[13px] leading-relaxed text-muted-foreground">{caption}</p>}
    </section>
  );
}

function Link({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="text-aura underline-offset-2 hover:underline">{children}</button>;
}

function Row({ label, desc, icon, value, right, onClick, chevron, tone }: {
  label: string;
  desc?: string;
  icon?: React.ReactNode;
  value?: React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
  chevron?: "right" | "down" | false;
  tone?: "danger" | "accent";
}) {
  const color = tone === "danger" ? "text-destructive" : tone === "accent" ? "text-aura" : "text-foreground";
  const body = (
    <>
      {icon && <span className="flex w-8 shrink-0 justify-center">{icon}</span>}
      <span className="min-w-0 flex-1 py-3">
        <span className={`block text-[15.5px] leading-snug ${color}`}>{label}</span>
        {desc && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{desc}</span>}
      </span>
      {value != null && value !== "" && <span className="max-w-[45%] truncate text-[14.5px] text-muted-foreground">{value}</span>}
      {right}
      {chevron === "right" && <ChevronRight className="h-[18px] w-[18px] shrink-0 text-muted-foreground/70" />}
      {chevron === "down" && <ChevronDown className="h-[18px] w-[18px] shrink-0 text-muted-foreground/70" />}
    </>
  );
  const cls = "flex min-h-[54px] w-full items-center gap-3 px-4 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition active:bg-foreground/5`}>{body}</button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
      className={`relative h-[28px] w-[48px] shrink-0 rounded-full transition-colors ${checked ? "bg-aura" : "bg-foreground/15"}`}>
      <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-primary-foreground shadow transition-all duration-200 ${checked ? "left-[23px]" : "left-[3px]"}`} />
    </button>
  );
}

function ToggleRow({ label, desc, checked, onChange }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div role="presentation" onClick={() => onChange(!checked)} className="flex min-h-[54px] cursor-pointer items-center gap-3 px-4">
      <span className="min-w-0 flex-1 py-3">
        <span className="block text-[15.5px] leading-snug text-foreground">{label}</span>
        {desc && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{desc}</span>}
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/** Row with the current value and a ⌄ that opens a ChatGPT-style menu. */
function ChoiceRow<T extends string>({ label, value, options, onChange, swatches }: {
  label: string;
  value: T;
  options: [T, string, string?][];
  onChange: (v: T) => void;
  swatches?: Record<string, string>;
}) {
  const current = options.find(([v]) => v === value)?.[1] ?? value;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={label} className="flex min-h-[54px] w-full items-center gap-2.5 px-4 text-left outline-none transition active:bg-foreground/5">
          <span className="min-w-0 flex-1 py-3 text-[15.5px] text-foreground">{label}</span>
          {swatches?.[value] && <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: swatches[value] }} aria-hidden />}
          <span className="max-w-[45%] truncate rounded-lg bg-foreground/[0.06] px-2.5 py-1 text-[13.5px] text-foreground/80">{current}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground/70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={4}
        className="z-[60] max-h-[60vh] min-w-[220px] overflow-y-auto rounded-2xl border border-settings-line bg-settings-card p-1.5 shadow-2xl">
        {options.map(([v, l, hint]) => (
          <DropdownMenuItem key={v} onSelect={() => onChange(v)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] text-foreground focus:bg-foreground/10">
            {swatches?.[v] && <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: swatches[v] }} aria-hidden />}
            <span className="flex-1">
              <span className="block">{l}</span>
              {hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
            </span>
            {v === value && <Check className="h-4 w-4 text-aura" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FourDots() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden>
      <circle cx="7" cy="7" r="3.6" /><circle cx="17" cy="7" r="3.6" /><circle cx="7" cy="17" r="3.6" /><circle cx="17" cy="17" r="3.6" />
    </svg>
  );
}

function PluginsAdded({ onOpen }: { onOpen: (id: string) => void }) {
  const apps = useConnectedApps();
  if (apps === null)
    return <Group label="Added"><div className="flex justify-center py-5"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div></Group>;
  if (!apps.length) return null;
  return (
    <Group label="Added">
      {apps.map((c) => {
        const logo = appLogo(c.url);
        return (
          <Row key={c.id} label={c.name} onClick={() => onOpen(`conn:${c.id}`)} chevron="right"
            icon={<AppIcon name={c.name} color={logo.color} domain={logo.domain} size={28} />}
            value={c.status !== "connected" ? (c.status === "pending" ? "Signing in" : "Reconnect") : undefined} />
        );
      })}
    </Group>
  );
}

function fileToJpeg(file: File, maxDim = 768): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That image couldn't be read."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unsupported"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function RefPhotos({ onChange }: { onChange: (n: number) => void }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { setPhotos(loadRefPhotos()); }, []);

  const set = (next: string[]) => {
    const saved = saveRefPhotos(next);
    setPhotos(saved);
    onChange(saved.length);
  };
  const add = async (files: FileList | null) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!files?.length) return;
    try {
      const room = MAX_REF_PHOTOS - photos.length;
      const imgs = await Promise.all([...files].filter((f) => f.type.startsWith("image/")).slice(0, room).map((f) => fileToJpeg(f)));
      if (imgs.length) { set([...photos, ...imgs]); toast.success("Reference photo added"); }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add that photo");
    }
  };

  return (
    <>
      <div className="mb-3 grid grid-cols-3 gap-3">
        {photos.map((p, i) => (
          <div key={i} className="relative aspect-square overflow-hidden rounded-[20px] border border-settings-line bg-settings-card">
            <img src={p} alt={`Reference photo ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => set(photos.filter((_, j) => j !== i))} aria-label="Remove photo"
              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-settings/80 text-foreground backdrop-blur">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {photos.length < MAX_REF_PHOTOS && (
          <button type="button" onClick={() => fileRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[20px] border border-dashed border-aura/40 bg-aura/5 text-aura transition active:scale-95">
            <Plus className="h-7 w-7" />
            <span className="text-[14px]">Add</span>
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} />
      <p className="px-1 text-[13px] leading-relaxed text-muted-foreground">
        Add up to {MAX_REF_PHOTOS} clear photos of your face. When you ask for an image of "me", AURA uses them so it looks like you. They stay on this device.
      </p>
    </>
  );
}

function Range({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) {
  return (
    <div className="px-4 py-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[15.5px] text-foreground">{label}</span>
        <span className="text-[13.5px] text-aura">{display}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label} className="w-full accent-[color:var(--aura-lav)]" />
    </div>
  );
}

function TextField({ value, onChange, max, placeholder }: { value: string; onChange: (v: string) => void; max: number; placeholder: string }) {
  return (
    <input value={value} onChange={(e) => onChange(e.target.value.slice(0, max))} placeholder={placeholder} aria-label={placeholder}
      className="h-[54px] w-full bg-transparent px-4 text-[15.5px] text-foreground outline-none placeholder:text-muted-foreground" />
  );
}

function TextArea({ value, onChange, max, placeholder }: { value: string; onChange: (v: string) => void; max: number; placeholder: string }) {
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value.slice(0, max))} rows={4} placeholder={placeholder} aria-label={placeholder}
      className="block w-full resize-none bg-transparent px-4 py-3.5 text-[15.5px] leading-snug text-foreground outline-none placeholder:text-muted-foreground" />
  );
}
