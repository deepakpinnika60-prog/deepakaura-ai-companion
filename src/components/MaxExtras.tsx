import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Hash, Link2, Loader2, Plus, Mail, MessageCircle, Send, Users, X } from "lucide-react";
import { toast } from "sonner";
import { authHeaders } from "@/lib/authHeaders";
import { headline, webhookTarget } from "@/lib/maxCore";
import { enablePush, pushState, type PushState } from "@/lib/maxPush";
import { Capacitor } from "@capacitor/core";
import { GOOGLE_APPS } from "@/lib/googleApps";

async function post(path: string, body: object) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
  return { ok: r.ok, j: await r.json().catch(() => ({})) };
}

const tile = "group flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-border/70 bg-background/40 px-1 py-3 text-[11px] font-medium text-foreground/90 transition hover:-translate-y-0.5 hover:border-aura/60 hover:bg-aura/10 active:translate-y-0 disabled:opacity-50";
const tileIcon = "flex h-9 w-9 items-center justify-center rounded-full bg-aura/12 text-aura ring-1 ring-aura/25 transition group-hover:bg-aura group-hover:text-primary-foreground";

/** Send the finished result to WhatsApp, Telegram, email, Slack or Teams (as a read-only share link). */
export function SendTo({ taskId, goal, result, getLink }: { taskId: string; goal: string; result: string; getLink: () => Promise<string | null> }) {
  const [hook, setHook] = useState<"slack" | "teams" | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const text = `MAX result — ${goal.slice(0, 120)}\n${headline(result, 300)}`;

  async function open(kind: "wa" | "tg" | "mail") {
    const link = await getLink(); if (!link) return;
    const t = encodeURIComponent(`${text}\n${link}`);
    const href = kind === "wa" ? `https://wa.me/?text=${t}`
      : kind === "tg" ? `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`
      : `mailto:?subject=${encodeURIComponent(`MAX result — ${goal.slice(0, 80)}`)}&body=${t}`;
    window.open(href, "_blank", "noopener");
  }
  function pick(kind: "slack" | "teams") {
    const saved = localStorage.getItem(`max-hook-${kind}`) ?? "";
    if (saved && webhookTarget(saved) === kind) void sendHook(kind, saved); else { setHook(kind); setUrl(""); }
  }
  async function sendHook(kind: "slack" | "teams", u: string) {
    if (webhookTarget(u) !== kind) { toast.error(`That isn't a ${kind === "slack" ? "Slack" : "Teams"} webhook link.`); return; }
    setBusy(true);
    const { ok, j } = await post("/api/max", { action: "post", id: taskId, url: u.trim() });
    setBusy(false);
    if (!ok) { toast.error(j.error ?? "Couldn't send it."); if (r404(j)) localStorage.removeItem(`max-hook-${kind}`); return; }
    localStorage.setItem(`max-hook-${kind}`, u.trim()); setHook(null);
    toast.success(`Sent to ${kind === "slack" ? "Slack" : "Teams"}`);
  }
  const r404 = (j: { error?: string }) => /webhook/i.test(j.error ?? "");

  async function copyLink() {
    const link = await getLink(); if (!link) return;
    await navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy the link."));
  }
  const targets: { id: string; label: string; Icon: typeof Send; run: () => void; wait?: boolean }[] = [
    { id: "wa", label: "WhatsApp", Icon: MessageCircle, run: () => void open("wa") },
    { id: "tg", label: "Telegram", Icon: Send, run: () => void open("tg") },
    { id: "mail", label: "Email", Icon: Mail, run: () => void open("mail") },
    { id: "slack", label: "Slack", Icon: Hash, run: () => pick("slack"), wait: true },
    { id: "teams", label: "Teams", Icon: Users, run: () => pick("teams"), wait: true },
    { id: "link", label: "Copy link", Icon: Link2, run: () => void copyLink() },
  ];

  return (
    <section className="max-send-to overflow-hidden rounded-2xl border border-aura/25 bg-card/70 p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-aura/15 text-aura"><Send className="h-4 w-4" /></span>
        <div className="min-w-0">
          <h3 className="font-serif text-lg leading-tight">Share this result</h3>
          <p className="text-[11px] text-muted-foreground">Sends a read-only link with a short summary</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {targets.map(({ id, label, Icon, run, wait }) => (
          <button key={id} type="button" className={`${tile} ${hook === id ? "border-aura bg-aura/10" : ""}`} disabled={wait && busy} onClick={run}>
            <span className={tileIcon}>{wait && busy && hook === id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}</span>
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
      {hook && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-[11px] text-muted-foreground">Paste your {hook === "slack" ? "Slack incoming-webhook" : "Teams channel workflow (webhook)"} link once — it stays on this device.</p>
          <div className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={hook === "slack" ? "https://hooks.slack.com/services/…" : "https://…webhook.office.com/… or …logic.azure.com/…"}
              className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-aura/50" />
            <button type="button" disabled={busy || !url.trim()} onClick={() => sendHook(hook, url)} className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs text-primary-foreground disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}Send
            </button>
            <button type="button" aria-label="Cancel" onClick={() => setHook(null)} className="rounded-full p-1.5 text-muted-foreground"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Phone notifications in the Android app (like Muse/Dots): a finished task pops up even when AURA is closed. */
export function PhoneAlerts() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => { void pushState().then((s) => setState(s === "unsupported" && typeof Notification !== "undefined" ? (Notification.permission === "granted" ? "on" : Notification.permission === "denied" ? "denied" : "off") : s)).catch(() => setState("unsupported")); }, []);
  if (!state) return null;
  async function turnOn() {
    let s: PushState;
    if (state === "unsupported" || !Capacitor.isNativePlatform()) {
      if (!("Notification" in window)) { toast.error("This browser can't show notifications."); return; }
      if (window.top !== window.self) { toast.error("Open AURA in its own tab to turn on notifications."); return; }
      const p = await Notification.requestPermission().catch(() => "denied" as NotificationPermission);
      s = p === "granted" ? "on" : "denied";
    } else s = await enablePush().catch(() => "denied" as PushState);
    setState(s);
    if (s === "on") toast.success("Notifications on — MAX will tell you when a task finishes.");
    else toast.error("Notifications are blocked. Turn them on for AURA in your phone's Settings → Apps → AURA → Notifications.");
  }
  return (
    <button type="button" onClick={state === "on" ? undefined : turnOn} aria-pressed={state === "on"}
      className={`mt-4 flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-[13px] transition ${state === "on" ? "border-aura/50 bg-aura/10" : "border-border hover:border-aura/50"}`}>
      {state === "on" ? <Bell className="h-4 w-4 text-aura" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
      <span className="min-w-0 flex-1">
        <span className="block">{state === "on" ? "Notifications on" : "Turn on notifications"}</span>
        <span className="block text-[11px] text-muted-foreground">{state === "on" ? "Give MAX a task and close AURA — your phone pings you when it's done" : state === "denied" ? "Blocked — allow AURA in phone Settings → Notifications" : "Get a phone notification when a task finishes, even after you close AURA"}</span>
      </span>
    </button>
  );
}

/** Telegram alerts for finished tasks — reach the user even when AURA is fully closed. */
export function TelegramAlerts() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const check = () => post("/api/max", { action: "alerts", op: "status" }).then(({ ok, j }) => ok && setOn(!!j.on)).catch(() => {});
  useEffect(() => {
    void check();
    const f = () => { if (!document.hidden) void check(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  async function toggle() {
    setBusy(true);
    const { ok, j } = await post("/api/max", { action: "alerts", op: on ? "off" : "link" });
    setBusy(false);
    if (!ok) { toast.error(j.error ?? "Couldn't change alerts."); return; }
    if (on) { setOn(false); toast.success("Telegram alerts off."); return; }
    window.open(j.url, "_blank", "noopener");
    toast.message("Tap Start in Telegram to turn alerts on.");
  }
  if (on === null) return null;
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={on}
      className={`mt-4 flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-[13px] transition ${on ? "border-aura/50 bg-aura/10" : "border-border hover:border-aura/50"}`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin text-aura" /> : on ? <Bell className="h-4 w-4 text-aura" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
      <span className="min-w-0 flex-1">
        <span className="block">{on ? "Telegram alerts on" : "Get alerts on Telegram"}</span>
        <span className="block text-[11px] text-muted-foreground">{on ? "MAX messages you when a task finishes, even if AURA is closed · tap to turn off" : "Hear back when a task finishes, even after you close AURA"}</span>
      </span>
    </button>
  );
}

const svg = (b: string) => `data:image/svg+xml;utf8,${encodeURIComponent(b)}`;
const GICON: Record<string, string> = {
  google_mail: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="52 42 88 66"><path fill="#4285f4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6"/><path fill="#34a853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15"/><path fill="#fbbc04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2"/><path fill="#ea4335" d="M72 74V48l24 18 24-18v26L96 92"/><path fill="#c5221f" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2"/></svg>'),
  google_calendar: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path fill="#fff" d="M152.6 47.4H47.4v105.2h105.2z"/><path fill="#ea4335" d="M152.6 200 200 152.6h-47.4z"/><path fill="#fbbc04" d="M200 47.4h-47.4v105.2H200z"/><path fill="#34a853" d="M152.6 152.6H47.4V200h105.2z"/><path fill="#188038" d="M0 152.6v31.6A15.8 15.8 0 0 0 15.8 200h31.6v-47.4z"/><path fill="#1967d2" d="M200 47.4V15.8A15.8 15.8 0 0 0 184.2 0h-31.6v47.4z"/><path fill="#4285f4" d="M152.6 0H15.8A15.8 15.8 0 0 0 0 15.8v136.8h47.4V47.4h105.2z"/><text x="100" y="128" font-family="Arial" font-weight="bold" font-size="70" fill="#4285f4" text-anchor="middle">31</text></svg>'),
  google_drive: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 87.3 78"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5A9 9 0 0 0 0 53h27.5z"/><path fill="#ea4335" d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"/><path fill="#00832d" d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>'),
};
/** Each user connects their own Gmail / Calendar / Drive; MAX then reads them in tasks and acts after Approve.
 * `bar` = home-screen app strip; `only` = inline "this task needs…" connect card. */
export function GoogleApps({ bar, only, onConnected, rows, q }: { bar?: boolean; only?: string[]; onConnected?: (left: string[]) => void; rows?: boolean; q?: string } = {}) {
  const [st, setSt] = useState<{ ready: string[]; connected: string[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => post("/api/max", { action: "google", op: "status" }).then(({ ok, j }) => { if (ok) setSt(j); return ok ? (j.connected as string[]) : []; });
  useEffect(() => { void load(); }, []);
  if (!st || !st.ready.length) return null;

  async function connect(app: string, name: string) {
    const native = Capacitor.isNativePlatform();
    const popup = native ? null : window.open("", "aura-google", "width=520,height=700");
    setBusy(app);
    const { ok, j } = await post("/api/max", { action: "google", op: "start", app });
    if (!ok || !j.url) { popup?.close(); setBusy(null); toast.error(j.error ?? "Couldn't open Google."); return; }
    if (popup) popup.location.href = j.url; else window.open(j.url, "_blank");
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const now: string[] = await load().catch(() => []);
      if (now.includes(app)) {
        setBusy(null); toast.success(`${name} connected — MAX can work in it now.`);
        if (onConnected && only) onConnected(only.filter((x) => !now.includes(x)));
        return;
      }
      if (popup?.closed && i > 2) { const again: string[] = await load().catch(() => []); if (!again.includes(app)) break; }
    }
    setBusy(null);
  }
  async function off(app: string, name: string) {
    setBusy(app);
    await post("/api/max", { action: "google", op: "off", app });
    await load(); setBusy(null); toast.success(`${name} disconnected.`);
  }
  const apps = GOOGLE_APPS.filter((a) => st.ready.includes(a.id) && (!only || only.includes(a.id)));

  if (rows) {
    const dom: Record<string, string> = { google_mail: "mail.google.com", google_calendar: "calendar.google.com", google_drive: "drive.google.com" };
    const tag: Record<string, string> = { google_mail: "Read, search and draft emails", google_calendar: "Your events and meetings", google_drive: "Find and read your files" };
    return <>{apps.filter((a) => !q || a.name.toLowerCase().includes(q.toLowerCase())).map((a) => { const on = st.connected.includes(a.id); return (
      <li key={a.id} className="flex items-center gap-3 py-2">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[28%] bg-foreground ring-1 ring-foreground/10"><img src={GICON[a.id] ?? `https://www.google.com/s2/favicons?domain=${dom[a.id]}&sz=128`} alt={`${a.name} logo`} className="h-[72%] w-[72%] object-contain" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{a.name}</span><span className="block truncate text-[12px] text-muted-foreground">{tag[a.id] ?? a.hint}</span><span className="block text-[10px] text-primary">{on ? "Connected · tap ✓ to disconnect" : "Account sign-in required"}</span></span>
        <button type="button" aria-label={on ? `Disconnect ${a.name}` : `Connect ${a.name}`} disabled={busy === a.id} onClick={() => (on ? off(a.id, a.name) : connect(a.id, a.name))} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-40">
          {busy === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </button>
      </li>); })}</>;
  }
  if (only) return (
    <div className="mt-2 flex flex-wrap gap-2">
      {apps.map((a) => (
        <button key={a.id} type="button" disabled={busy === a.id || st.connected.includes(a.id)} onClick={() => connect(a.id, a.name)}
          className="flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs text-primary-foreground disabled:opacity-60">
          {busy === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : st.connected.includes(a.id) ? <Check className="h-3.5 w-3.5" /> : null}
          {st.connected.includes(a.id) ? `${a.name} connected` : `Connect ${a.name}`}
        </button>
      ))}
    </div>
  );

  return (
    <section className={bar ? "mt-6" : "mt-4"}>
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-medium tracking-[0.2em] text-muted-foreground">YOUR APPS</span>
        <span className="text-[11px] text-muted-foreground">{st.connected.length}/{apps.length} connected</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {apps.map((a) => {
          const on = st.connected.includes(a.id);
          return (
            <button key={a.id} type="button" disabled={busy === a.id} onClick={() => (on ? off(a.id, a.name) : connect(a.id, a.name))}
              title={on ? "Tap to disconnect" : a.hint}
              className={`relative flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition ${on ? "border-aura/60 bg-aura/10" : "border-border bg-card/60 hover:border-aura/50"}`}>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-aura/15 font-serif text-base text-aura">{a.name.replace("Google ", "").charAt(0)}</span>
              <span className="block w-full truncate text-[12px] font-medium">{a.name.replace("Google ", "")}</span>
              <span className={`flex items-center gap-1 text-[10px] ${on ? "text-aura" : "text-muted-foreground"}`}>
                {busy === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : on ? <Check className="h-3 w-3" /> : null}{on ? "Connected" : "Connect"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
