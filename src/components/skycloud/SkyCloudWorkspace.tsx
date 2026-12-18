import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUp, Check, Eye, FlaskConical, Laptop, Lock, Mic, MicOff, MonitorUp, MousePointerClick, PictureInPicture2, ShieldCheck, Square, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuraUpgradeModal } from "@/components/AuraUpgradeModal";
import { canShareScreen } from "@/lib/skycloud/skyCapture";
import type { SkyMode } from "@/lib/skycloud/skyProtocol";
import type { SkyCloud, SkyLog } from "@/lib/skycloud/useSkyCloud";
import { SkyLens, SkyStage } from "./SkyStage";
import { useSkyPip } from "./useSkyPip";

const MODES: { id: SkyMode; label: string; Icon: typeof Eye; line: string }[] = [
  { id: "guide", label: "Guide", Icon: Eye, line: "Explains, points and draws on your screen. You do every step." },
  { id: "dry", label: "Dry run", Icon: FlaskConical, line: "Shows each click it would make. Nothing is touched." },
  { id: "drive", label: "Drive", Icon: MousePointerClick, line: "Clicks and types on your laptop while you watch." },
];
const CONSENT_KEY = "sky.consent.v1";
const STATUS: Record<SkyLog["status"] & string, string> = { ok: "Done", asked: "Asked you", skipped: "Skipped", refused: "Blocked", dry: "Dry run", failed: "Failed" };

function stateLine(sky: SkyCloud, frozen: boolean): string {
  if (sky.error) return sky.error;
  if (sky.liveState === "connecting") return "Connecting…";
  if (sky.approval) return "Waiting for your OK";
  if (sky.liveState === "speaking") return "Talk anytime to interrupt";
  if (sky.liveState === "thinking") return "Thinking…";
  if (sky.liveState === "hearing") return "Listening…";
  if (!sky.micOn) return "Mic is off. Type below or turn it on.";
  if (frozen) return "Switch to the app you need help with. I keep watching.";
  return sky.guide ? "Watching. Do the step and I'll continue." : "Ask me anything about your screen";
}

function Orb({ state }: { state: SkyCloud["liveState"] }) {
  return <span className="sky-orb" data-state={state} aria-hidden />;
}

function ModeSwitch({ sky, onLocked, compact }: { sky: SkyCloud; onLocked: (why: "ultra" | "app") => void; compact?: boolean }) {
  const pick = (id: SkyMode) => {
    if (id === "drive" && !sky.driveAllowed) return onLocked("ultra");
    if (id === "drive" && !sky.companion) return onLocked("app");
    sky.setMode(id);
  };
  return (
    <div role="radiogroup" aria-label="Mode" className="sky-seg">
      {MODES.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="radio" aria-checked={sky.mode === id} onClick={() => pick(id)} data-mode={id} className="sky-seg-item">
          {id === "drive" && (!sky.driveAllowed || !sky.companion) ? <Lock className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
          {!compact && <span>{label}</span>}
          {compact && <span className="sr-only">{label}</span>}
        </button>
      ))}
    </div>
  );
}

function Approval({ sky }: { sky: SkyCloud }) {
  const a = sky.approval;
  if (!a) return null;
  return (
    <div role="alertdialog" aria-label="Sky Cloud asks before acting" className="sky-approval" data-risky={a.risky}>
      <div className="min-w-0">
        <p className="sky-eyebrow">{a.risky ? "Needs your OK" : "Next step"}</p>
        <p className="mt-1 break-words text-sm text-foreground">{a.text}</p>
        {a.risky && <p className="mt-1 text-xs text-muted-foreground">{a.reason}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => sky.answerApproval(false)} className="sky-btn-quiet"><X className="h-4 w-4" />Skip</Button>
        <Button type="button" size="sm" onClick={() => sky.answerApproval(true)} className="sky-btn-go"><Check className="h-4 w-4" />Allow</Button>
      </div>
    </div>
  );
}

function Activity({ log }: { log: SkyLog[] }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [log.length]);
  if (!log.length) return <p className="px-4 py-8 text-center text-xs text-muted-foreground">What you say, what Sky Cloud points at and every action it takes will be listed here.</p>;
  return (
    <ol className="space-y-1.5 px-3 py-3" aria-label="Activity">
      {log.map((l) => (
        <li key={l.id} className="sky-log" data-kind={l.kind}>
          <span className="sky-log-tag">{l.kind === "you" ? "You" : l.kind === "sky" ? "Sky" : l.kind === "mark" ? "Ink" : l.kind === "act" ? "Action" : "Note"}</span>
          <span className="min-w-0 flex-1 break-words">{l.text}</span>
          {l.status && <span className="sky-log-status" data-status={l.status}>{STATUS[l.status]}{l.ms ? ` · ${(l.ms / 1000).toFixed(1)}s` : ""}</span>}
        </li>
      ))}
      <div ref={end} />
    </ol>
  );
}

/** The compact bar that floats above other apps. */
function FloatingBar({ sky, onLocked }: { sky: SkyCloud; onLocked: (why: "ultra" | "app") => void }) {
  return (
    <div className="flex h-full flex-col gap-2 p-2.5">
      <div className="flex items-center gap-2">
        <Orb state={sky.liveState} />
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" aria-live="polite">{stateLine(sky, false)}</p>
        <ModeSwitch sky={sky} onLocked={onLocked} compact />
      </div>
      <div className="sky-lens min-h-0 flex-1"><SkyLens feed={sky.feed} marks={sky.marks} /></div>
      {sky.approval ? <Approval sky={sky} /> : <p className="line-clamp-2 min-h-8 text-xs leading-4 text-foreground">{sky.bubble || sky.reply || sky.heard || "Say what you need. I'll show you where."}</p>}
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" aria-pressed={!sky.micOn} onClick={() => sky.setMicOn(!sky.micOn)} className="sky-btn-quiet flex-1">{sky.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}{sky.micOn ? "Mute" : "Unmute"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={sky.hush} className="sky-btn-quiet flex-1"><VolumeX className="h-4 w-4" />Hush</Button>
        <Button type="button" size="sm" onClick={sky.stop} className="sky-btn-stop flex-1"><Square className="h-3.5 w-3.5 fill-current" />Stop</Button>
      </div>
    </div>
  );
}

export function SkyCloudWorkspace({ sky, signedIn }: { sky: SkyCloud; signedIn: boolean | null }) {
  const [first, setFirst] = useState<SkyMode>("guide");
  const [consent, setConsent] = useState(false);
  const [canShare, setCanShare] = useState(true);
  const [locked, setLocked] = useState<"ultra" | "app" | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [text, setText] = useState("");
  const pip = useSkyPip();
  const lastEsc = useRef(0);
  const live = sky.phase !== "idle";

  useEffect(() => {
    setConsent(localStorage.getItem(CONSENT_KEY) === "yes");
    setCanShare(canShareScreen());
    void sky.refreshCompanion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (!live) pip.close(); }, [live, pip]);

  // Esc twice within a second stops everything, from this window or the floating bar.
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const now = Date.now();
      if (now - lastEsc.current < 1000) sky.stop(); else sky.hush();
      lastEsc.current = now;
    };
    const targets = [window, pip.pip].filter((w): w is Window => !!w);
    targets.forEach((w) => w.addEventListener("keydown", onKey));
    return () => targets.forEach((w) => w.removeEventListener("keydown", onKey));
  }, [live, pip.pip, sky]);

  const begin = () => {
    localStorage.setItem(CONSENT_KEY, "yes");
    // Drive is granted by the server once the session exists, so a session never opens in Drive.
    void sky.start(first === "drive" ? "guide" : first);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); sky.steer(text); setText(""); };
  const onLocked = (why: "ultra" | "app") => setLocked(why);

  const header = (
    <header className="sky-top">
      <Button asChild variant="ghost" size="sm" className="sky-btn-quiet"><Link to="/"><ArrowLeft className="h-4 w-4" />AURA</Link></Button>
      <div className="min-w-0 text-center leading-none">
        <p className="font-aura text-sm text-foreground">Sky Cloud</p>
        <p className="sky-eyebrow mt-1.5">by Neuron</p>
      </div>
      <span className="sky-chip justify-self-end" data-on={!!sky.companion} title={sky.companion ? `Connected to ${sky.companion.host}` : "The AURA app for Windows is not running on this computer"}>
        <Laptop className="h-3.5 w-3.5" /><span className="hidden sm:inline">{sky.companion ? "Laptop connected" : "Laptop app off"}</span>
      </span>
    </header>
  );

  const lockedDialog = (
    <>
      <AuraUpgradeModal open={locked === "ultra"} initial="AURA Ultra" reason="Drive lets Sky Cloud click and type for you. It is part of AURA Ultra." onOpenChange={(v) => { if (!v) setLocked(null); }} />
      {locked === "app" && (
        <div role="dialog" aria-label="Drive needs the AURA app" className="sky-sheet">
          <p className="text-sm font-medium text-foreground">Drive needs the AURA app on this laptop</p>
          <p className="mt-1.5 text-xs leading-5 text-muted-foreground">A website can't click inside your other apps. Install AURA for Windows, keep it open, then share your entire screen. Guide and Dry run work without it.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm" className="sky-btn-go"><Link to="/desktop">Get the app</Link></Button>
            <Button type="button" variant="ghost" size="sm" className="sky-btn-quiet" onClick={() => { void sky.refreshCompanion().then((c) => { if (c) setLocked(null); }); }}>Check again</Button>
            <Button type="button" variant="ghost" size="sm" className="sky-btn-quiet" onClick={() => setLocked(null)}>Close</Button>
          </div>
        </div>
      )}
    </>
  );

  if (!live) {
    return (
      <main className="sky-workspace sky-landing">
        {header}
        <section className="sky-hero">
          <p className="sky-eyebrow">Voice and screen co-pilot</p>
          <h1 className="sky-title">Talk. It sees your screen.<br />It shows you where.</h1>
          <p className="sky-sub">Share a screen, say what you are trying to do, and Sky Cloud points, draws and talks you through it. In Drive it does the clicking for you.</p>

          <div className="sky-demo" aria-hidden>
            <div className="sky-demo-bar"><i /><i /><i /></div>
            <div className="sky-demo-body">
              <span className="sky-demo-row w-2/3" /><span className="sky-demo-row w-1/2" /><span className="sky-demo-row w-3/4" />
              <span className="sky-demo-btn">Export</span>
              <span className="sky-demo-ring" /><span className="sky-demo-tag">Click Export</span>
              <svg className="sky-demo-stroke" viewBox="0 0 200 60"><path d="M6 44 C 50 8, 110 8, 168 36" /><path d="M168 36 l-13 -3 M168 36 l-6 -12" /></svg>
            </div>
          </div>

          <div role="radiogroup" aria-label="How Sky Cloud should help" className="sky-modes">
            {MODES.map(({ id, label, Icon, line }) => (
              <button key={id} type="button" role="radio" aria-checked={first === id} onClick={() => setFirst(id)} data-mode={id} className="sky-mode">
                <span className="flex items-center gap-2 text-sm font-medium text-foreground"><Icon className="h-4 w-4" />{label}{id === "drive" && <span className="sky-pill">Ultra + laptop app</span>}</span>
                <span className="mt-1.5 block text-xs leading-5 text-muted-foreground">{line}</span>
              </button>
            ))}
          </div>
          {first === "drive" && <p className="sky-note">Sessions start in Guide. Switch to Drive from the bar once the AURA app for Windows is connected and your entire screen is shared.</p>}

          <label className="sky-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span><ShieldCheck className="mr-1.5 inline h-4 w-4 align-[-3px]" />While Sky Cloud is on, your voice and the screen or window you pick are streamed to Google's Gemini Live service to be understood. Nothing is sent before you press start. Don't share screens showing passwords or bank details.</span>
          </label>

          {sky.error && <p role="alert" className="sky-error">{sky.error}</p>}
          {signedIn === false
            ? <Button asChild size="lg" className="sky-btn-go sky-start"><Link to="/">Sign in to AURA to start</Link></Button>
            : <Button type="button" size="lg" disabled={!consent || !canShare || signedIn === null} onClick={begin} className="sky-btn-go sky-start"><MonitorUp className="h-5 w-5" />Share screen and start</Button>}
          {!canShare && <p className="sky-note">Phone browsers can't share a screen. Open Sky Cloud in Chrome or Edge on a computer.</p>}

          <ul className="sky-facts">
            <li><b>Stop anytime.</b> Press Esc twice, press Stop, or just talk over it.</li>
            <li><b>Asks first.</b> Sending, deleting, paying and installing always wait for your OK.</li>
            <li><b>Never your secrets.</b> Passwords, OTPs, PINs and card numbers are yours to type.</li>
          </ul>
        </section>
        {lockedDialog}
      </main>
    );
  }

  return (
    <main className="sky-workspace sky-live" data-mode={sky.mode}>
      {header}
      <div className="sky-body">
        <section className="sky-stage" aria-label="Shared screen">
          <SkyStage feed={sky.feed} marks={sky.marks} onFrozen={setFrozen} />
          {sky.bubble && (
            <div className="sky-bubble" role="status">
              <p className="min-w-0 flex-1 select-all break-words font-mono text-[13px] text-foreground">{sky.bubble}</p>
              <button type="button" aria-label="Dismiss" onClick={() => sky.setBubble("")} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="sky-dock">
            <Approval sky={sky} />
            {(sky.reply || sky.heard) && !sky.approval && <p className="sky-caption" aria-live="polite">{sky.reply || sky.heard}</p>}
            <div className="sky-hud" role="toolbar" aria-label="Sky Cloud controls">
              <Orb state={sky.liveState} />
              <p className="hidden min-w-0 max-w-56 truncate text-xs text-muted-foreground md:block" aria-live="polite">{stateLine(sky, frozen)}</p>
              <Button type="button" variant="ghost" size="icon" aria-label={sky.micOn ? "Mute microphone" : "Unmute microphone"} aria-pressed={!sky.micOn} onClick={() => sky.setMicOn(!sky.micOn)} className="sky-btn-round">{sky.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}</Button>
              <ModeSwitch sky={sky} onLocked={onLocked} />
              {sky.mode === "drive" && (
                <button type="button" role="switch" aria-checked={sky.autonomy === "auto"} onClick={() => sky.setAutonomy(sky.autonomy === "auto" ? "ask" : "auto")} className="sky-toggle" title="Hands-free still asks before sending, deleting, paying or installing">
                  {sky.autonomy === "auto" ? "Hands-free" : "Ask first"}
                </button>
              )}
              {pip.supported && <Button type="button" variant="ghost" size="icon" aria-label={pip.pip ? "Close floating bar" : "Float the bar over other apps"} aria-pressed={!!pip.pip} onClick={() => { if (pip.pip) pip.close(); else void pip.open(); }} className="sky-btn-round"><PictureInPicture2 className="h-4 w-4" /></Button>}
              <Button type="button" size="sm" onClick={sky.stop} className="sky-btn-stop"><Square className="h-3.5 w-3.5 fill-current" />Stop</Button>
            </div>
            <p className="text-center text-[11px] text-muted-foreground md:hidden" aria-live="polite">{stateLine(sky, frozen)}</p>
          </div>
        </section>

        <aside className="sky-side" aria-label="Session">
          <div className="sky-side-head"><p className="sky-eyebrow">This session</p><p className="mt-1 text-xs text-muted-foreground">{MODES.find((m) => m.id === sky.mode)?.line}</p></div>
          <div className="min-h-0 flex-1 overflow-y-auto"><Activity log={sky.log} /></div>
          <form onSubmit={submit} className="sky-type">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type what you need" aria-label="Type an instruction" maxLength={1000} />
            <Button type="submit" size="icon" disabled={!text.trim()} aria-label="Send" className="sky-btn-go h-8 w-8 rounded-full"><ArrowUp className="h-4 w-4" /></Button>
          </form>
        </aside>
      </div>
      {lockedDialog}
      {pip.pip && createPortal(<FloatingBar sky={sky} onLocked={onLocked} />, pip.pip.document.body)}
    </main>
  );
}
