/** The Shadow page: what it is, turning it on in the AURA desktop app, its settings, and a demo of it at work. */
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Check, Download, Eye, Hand, Keyboard, Mic, Pause, Play, ShieldCheck, Terminal, ArrowDown, Folder, FileText, Code2, Command, Activity } from "lucide-react";
import { SkyControl } from "./SkyControl";
import { SkyPointer, at } from "./skyFx";
import { SKY_APP_LATEST, SKY_APP_VERSION, SKY_SHORTCUTS, shortcutLabel, skyDesktop, type SkyDesktop, type SkyDesktopInfo } from "@/lib/skycloud/skyDesktop";
import { skySpeed, type SkySpeed } from "@/lib/skycloud/skyProtocol";

const SPEEDS: { id: SkySpeed; label: string }[] = [{ id: "deliberate", label: "Calm" }, { id: "balanced", label: "Normal" }, { id: "fast", label: "Fast" }];
const INSTALLER = "https://github.com/deepakpinnika60-prog/deepakaura-ai-companion/releases/download/desktop-latest/Aura-Setup.exe";
const DEMO = [
  { label: "Plan", text: "Make a plan from the goal", note: "Open Notes → write → save → check", state: "planning" },
  { label: "Act", text: "Write the meeting notes", note: "Typing into the selected document", state: "writing" },
  { label: "Verify", text: "Check the saved file", note: "Read the result before calling it done", state: "checking" },
] as const;
const FEATURES = [
  { icon: Mic, title: "Your words. Real actions.", text: "Speak or type in English, Telugu, Hindi, or a mix. Work across your Windows apps, not just a chat box.", tag: "VOICE + KEYBOARD" },
  { icon: Terminal, title: "More than a mouse.", text: "Research, write code, run it, and work on files. Use direct tools when a screen full of clicks isn't needed.", tag: "APPS + FILES + CODE" },
  { icon: Eye, title: "Look. Adapt. Check.", text: "Read the controls, keep track of failed routes, and plan an alternative. A request sent isn't a result verified.", tag: "OBSERVABLE RESULTS" },
  { icon: ShieldCheck, title: "Your computer. Your say.", text: "Stop at any time. Sending, payments, permanent deletion, installs and account changes need your approval. You enter secrets.", tag: "YOU STAY IN CONTROL" },
];

/** Abstract, code-drawn energy field, not a new brand logo or a real app recording. */
function ShadowCore() {
  return <div className="sh-core" aria-hidden="true">
    <div className="sh-core-aura" /><div className="sh-core-ring sh-core-ring-one" /><div className="sh-core-ring sh-core-ring-two" />
    <div className="sh-core-ring sh-core-ring-three" /><div className="sh-core-sphere"><i /><i /><i /></div>
    <span className="sh-core-orbit"><i /></span><span className="sh-core-orbit sh-core-orbit-alt"><i /></span>
    <div className="sh-core-axis" />
  </div>;
}

function CardArt({ index }: { index: number }) {
  if (index === 0) return <div className="sh-card-art sh-voice-art" aria-hidden="true"><span className="sh-art-prompt">“Take care of this.”</span><div className="sh-wave">{Array.from({ length: 24 }, (_, n) => <i key={n} style={at(n)} />)}</div><span className="sh-art-caption">VOICE → INTENT → ACTION</span></div>;
  if (index === 1) return <div className="sh-card-art sh-tools-art" aria-hidden="true"><div><Folder size={24} /><FileText size={24} /><Code2 size={24} /><Terminal size={24} /></div><span className="sh-tool-path"><i />One goal. Across your tools.</span></div>;
  if (index === 2) return <div className="sh-card-art sh-check-art" aria-hidden="true"><span><i /><Eye size={22} /></span><div><b>Observe</b><b>Adapt</b><b>Verify <Check size={12} /></b></div></div>;
  return <div className="sh-card-art sh-safe-art" aria-hidden="true"><ShieldCheck size={40} /><div><span>Your permission comes first</span><b>Review this step <ArrowUpRight size={12} /></b></div></div>;
}

function Settings({ desk, info, onInfo }: { desk: SkyDesktop; info: SkyDesktopInfo; onInfo: (i: SkyDesktopInfo) => void }) {
  const [speed, setSpeed] = useState<SkySpeed>("fast");
  const [rules, setRules] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { setSpeed(skySpeed(localStorage.getItem("sky.speed"))); setRules(localStorage.getItem("sky.instructions") || ""); }, []);
  const set = async (o: { consent?: boolean; shortcut?: string }) => { const next = await desk.setup(o); if (next) onInfo(next); };
  return (
    <section className="sp-sect sp-in" aria-labelledby="sk-settings">
      <p className="sp-over">Yours to tune</p>
      <h2 id="sk-settings">Settings</h2>
      <div className="sp-prefs">
        <div className="sp-pref">
          <label htmlFor="sk-shortcut"><b>Shortcut</b><span>Opens and closes Shadow from any app.</span></label>
          <select id="sk-shortcut" value={info.shortcut} onChange={(e) => void set({ shortcut: e.target.value })}>
            {SKY_SHORTCUTS.map((s) => <option key={s} value={s}>{shortcutLabel(s)}</option>)}
          </select>
          {!info.shortcutOk && <p className="sp-warn">Another app is already using this shortcut. Pick a different one.</p>}
        </div>
        <div className="sp-pref">
          <div><b id="sk-speed">Pointer speed</b><span>How fast its pointer travels before it clicks.</span></div>
          <div className="sp-seg" role="radiogroup" aria-labelledby="sk-speed" style={at(Math.max(0, SPEEDS.findIndex((s) => s.id === speed)), "--at")}>
            {SPEEDS.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={speed === s.id} onClick={() => { setSpeed(s.id); localStorage.setItem("sky.speed", s.id); }}>{s.label}</button>
            ))}
          </div>
        </div>
        <div className="sp-pref sp-pref-wide">
          <label htmlFor="sk-rules"><b>Your instructions</b><span>How you like things done. For example: use Outlook for email, reply in Telugu.</span></label>
          <textarea id="sk-rules" value={rules} onChange={(e) => { setRules(e.target.value.slice(0, 1500)); setSaved(false); }} rows={3} />
          <button type="button" className="sp-btn sp-btn-line" onClick={() => { localStorage.setItem("sky.instructions", rules.trim()); setSaved(true); }}>{saved ? "Saved" : "Save"}</button>
        </div>
        <div className="sp-pref">
          <div><b>Screen access</b><span>Turning it off closes the dock and stops all screen viewing.</span></div>
          <button type="button" className="sp-btn sp-btn-line" onClick={() => void set({ consent: false })}>Turn off Shadow</button>
        </div>
      </div>
    </section>
  );
}

export function SkyCloudHome({ signedIn }: { signedIn: boolean | null }) {
  const [desk, setDesk] = useState<SkyDesktop | null>(null);
  const [info, setInfo] = useState<SkyDesktopInfo | null>(null);
  const [checked, setChecked] = useState(false);
  const [motion, setMotion] = useState(false);
  const [demo, setDemo] = useState(0);
  const [autoDemo, setAutoDemo] = useState(true);
  const [visible, setVisible] = useState(true);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, []);
  useEffect(() => {
    if (!motion || !autoDemo || !visible) return;
    const timer = window.setInterval(() => setDemo((d) => (d + 1) % DEMO.length), 5200);
    return () => window.clearInterval(timer);
  }, [motion, autoDemo, visible]);
  useEffect(() => {
    const page = root.current;
    if (!page || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { e.target.setAttribute("data-sh-in", ""); observer.unobserve(e.target); } }, { threshold: 0.08 });
    page.querySelectorAll("[data-sh-reveal]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (!motion || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--sh-rx", `${(0.5 - (e.clientY - r.top) / r.height) * 5}deg`);
    e.currentTarget.style.setProperty("--sh-ry", `${((e.clientX - r.left) / r.width - 0.5) * 5}deg`);
  };
  const untilt = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.setProperty("--sh-rx", "0deg"); e.currentTarget.style.setProperty("--sh-ry", "0deg"); };
  useEffect(() => { setMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    const d = skyDesktop();
    setDesk(d);
    if (!d) { setChecked(true); return; }
    void d.info().then((i) => setInfo(i)).catch(() => {}).finally(() => setChecked(true));
  }, []);
  const turnOn = async () => {
    if (!desk) return;
    const next = await desk.setup({ consent: true });
    if (next) setInfo(next);
    await desk.open();
  };
  const inApp = !!desk && !!info;
  // An app from before Shadow did its own clicking can still point and explain, but not act.
  const outdated = inApp && info.platform === "win32" && info.version < SKY_APP_VERSION;
  const older = inApp && info.platform === "win32" && !outdated && info.version < SKY_APP_LATEST;
  const scene = DEMO[demo] ?? DEMO[0];
  return (
    <main ref={root} className="sky-workspace sh-page sh-cinematic" data-motion={motion ? "on" : "off"} data-demo-playing={motion && autoDemo && visible ? "true" : "false"}>
      <div className="sh-atmosphere" aria-hidden="true"><i /><i /><i /></div><div className="sh-grid-field" aria-hidden="true" />
      <header className="sh-nav">
        <Link to="/" className="sh-back" aria-label="Back to AURA"><ArrowLeft size={18} /></Link>
        <span className="sh-wordmark">shadow<span>by Neuron</span></span>
        <nav className="sh-nav-links" aria-label="Shadow page"><a href="#shadow-experience">Experience</a><a href="#sh-features-title">Capabilities</a></nav>
        <div className="sh-nav-actions">
          <button type="button" className="sh-motion" onClick={() => setMotion(!motion)} aria-label={motion ? "Pause animations" : "Play animations"}>{motion ? <Pause size={16} /> : <Play size={16} />}</button>
          <a href={INSTALLER} className="sh-small-download"><Download size={16} />Download<span> for Windows</span></a>
        </div>
      </header>
      <section className="sh-hero" aria-labelledby="shadow-title">
        <span className="sh-ghost-type" aria-hidden="true">SHADOW</span>
        <div className="sh-core-stage"><ShadowCore /><span className="sh-core-label"><i />INTENT INTO ACTION</span><span className="sh-core-coordinate">NEURON / 02</span></div>
        <div className="sh-hero-copy">
          <p className="sh-eyebrow"><span />YOUR COMPUTER. A NEW KIND OF COMPANION.</p>
          <h1 id="shadow-title"><span>Your intent.</span><br /><em>In motion.</em></h1>
          <p className="sh-intro">Meet Shadow. Less doing the busywork.
More doing what matters.</p>
          <p className="sh-description">Speak your goal. Shadow plans, works across your Windows apps, and checks the result. A different kind of partnership, by Neuron.</p>
          <a href={INSTALLER} className="sh-download"><Download size={20} />Download Shadow for Windows<ArrowUpRight size={20} /></a>
          <p className="sh-download-note">Windows 10 / 11 · Runs in the AURA desktop app · AURA Ultra for actions</p>
          <a href="#shadow-experience" className="sh-text-link">See it in motion <ArrowDown size={14} /></a>
          <div className="sh-hero-details"><span><Command size={13} />Ctrl + Space</span><i /><span><ShieldCheck size={13} />You stay in control</span></div>
        </div>
      </section>
      <section id="shadow-experience" className="sh-experience" aria-labelledby="shadow-experience-title" data-sh-reveal>
        <div className="sh-experience-head"><div><p className="sh-eyebrow">A GLIMPSE OF THE POSSIBLE</p><h2 id="shadow-experience-title">One intention.<br /><em>A whole sequence.</em></h2></div><p>A designed walkthrough, not a live recording.<br />Explore how a task moves from plan to result.</p></div>
        <div className="sh-demo" data-scene={scene.state} onPointerMove={tilt} onPointerLeave={untilt}>
          <div className="sh-floating-request"><span className="sh-request-icon"><Mic size={17} /></span><div><span>YOU SAY</span><p>“Write my meeting notes and save them.”</p></div><div className="sh-request-wave" aria-hidden="true"><i /><i /><i /><i /></div></div>
          <div className="sh-demo-orbit" aria-hidden="true" />
          <div className="sh-demo-caption"><span>THE SHADOW EXPERIENCE</span><span>Interactive demo</span></div>
          <div className="sh-desktop">
            <div className="sh-window-head"><span><i /><i /><i /></span><span>Meeting notes</span><Terminal size={14} /></div>
            <div className="sh-document" key={scene.state}>
              <p className="sh-file-label">DOCUMENT / 001</p><h2>A little more<br />off your plate.</h2>
              <p className="sh-doc-prompt">“Write my meeting notes and save them.”</p>
              <div className="sh-doc-lines" aria-hidden="true"><i /><i /><i /><i /><i /></div>
              <div className="sh-document-tags"><span><FileText size={12} />meeting-notes.txt</span><span>{demo === 2 ? <><Check size={12} />Result checked</> : <><Activity size={12} />Demo in progress</>}</span></div>
              <p className="sh-doc-state">{demo === 0 ? "A plan before the first move." : demo === 1 ? "Working in the document." : "Read the saved file to confirm."}</p>
              <div className="sh-demo-pointer" aria-hidden="true"><SkyPointer /></div>
            </div>
            <div className="sh-demo-dock"><span className="sh-orb" aria-hidden="true"><i /></span><div><b>Shadow</b><p>{scene.text}</p></div><span className="sh-dock-indicator" aria-hidden="true" /></div>
          </div>
          <aside className="sh-floating-status"><span className="sh-eyebrow">SHADOW'S NEXT MOVE</span><b>{scene.label === "Plan" ? "Understand the goal" : scene.label === "Act" ? "Work in the right app" : "Check, then finish"}</b><span><i />{scene.text}</span><div className="sh-progress-track" aria-hidden="true"><i key={demo} /></div></aside>
          <div className="sh-demo-bottom">
            <div className="sh-demo-tabs" role="group" aria-label="Demo steps">{DEMO.map((d, i) => <button type="button" key={d.label} aria-pressed={i === demo} onClick={() => { setAutoDemo(false); setDemo(i); }}><span>0{i + 1}</span>{d.label}</button>)}</div>
            <p role="status">{scene.note}</p>
            <button type="button" className="sh-demo-play" onClick={() => { if (autoDemo && motion) setAutoDemo(false); else { setAutoDemo(true); setMotion(true); } }}>{autoDemo && motion ? <><Pause size={13} />Pause demo</> : <><Play size={13} />Play demo</>}</button>
          </div>
        </div>
      </section>
      <section className="sh-strip" aria-label="Shadow capabilities"><span><Keyboard size={17} />Your apps</span><span><Terminal size={17} />Your files</span><span><Mic size={17} />Your voice</span><span><Hand size={17} />Your control</span></section>
      <section className="sh-features" aria-labelledby="sh-features-title" data-sh-reveal>
        <div className="sh-section-heading"><p className="sh-eyebrow">NOT ANOTHER CHAT WINDOW</p><h2 id="sh-features-title">An extra pair of hands.<br /><em>A different way to work.</em></h2></div>
        <div className="sh-feature-grid">{FEATURES.map((f, i) => <article key={f.title} className="sh-feature" data-card={i} style={at(i)}><div className="sh-feature-top"><f.icon size={25} /><span>0{i + 1}</span></div><CardArt index={i} /><p className="sh-feature-tag">{f.tag}</p><h3>{f.title}</h3><p>{f.text}</p></article>)}</div>
      </section>
      <section id="shadow-setup" className="sh-setup" aria-labelledby="sh-setup-title" data-sh-reveal>
        <div><p className="sh-eyebrow">THREE STEPS TO START</p><h2 id="sh-setup-title">Invite Shadow in.</h2><p>No separate download page. One installer, then your usual AURA account.</p></div>
        <ol><li><span>01</span><div><h3>Download and install</h3><p>Open Aura-Setup.exe. It installs the AURA host with Shadow. If Windows blocks it, only continue if you trust the publisher; this installer is unsigned.</p></div></li><li><span>02</span><div><h3>Sign in and enable</h3><p>Sign in to AURA, open Shadow, and grant screen access. Viewing starts only while its dock is open.</p></div></li><li><span>03</span><div><h3>Press Ctrl + Space</h3><p>Tell it the goal. Stop on the dock or press Esc twice whenever you want.</p></div></li></ol>
        {checked && inApp ? <div className="sh-app-status">
          {outdated || older ? <><p>A newer desktop app is available. Install it over the old one; your account stays.</p><a href={INSTALLER} className="sp-btn">Download update<Download size={16} /></a></> : signedIn === false ? <><p>Sign in to AURA to open Shadow.</p><Link to="/" className="sp-btn">Go to sign in</Link></> : info.consent ? <><p><Check size={18} />Shadow is enabled. Your shortcut: {shortcutLabel(info.shortcut)}.</p><button type="button" className="sp-btn" onClick={() => void desk.open()}>Open Shadow<ArrowUpRight size={16} /></button></> : <><p>Enable screen access and laptop controls while the dock is open. Shadow never types passwords or codes; sensitive actions require approval.</p><button type="button" className="sp-btn" onClick={() => void turnOn()}>Turn on Shadow</button></>}
        </div> : null}
      </section>
      {inApp && info.consent && <div className="sh-account"><SkyControl signedIn={signedIn} desk={desk} info={info} /><Settings desk={desk} info={info} onInfo={setInfo} /></div>}
      <section className="sh-finale" aria-labelledby="shadow-finale-title" data-sh-reveal><div className="sh-finale-orbit" aria-hidden="true"><i /><i /></div><p className="sh-eyebrow">MAKE ROOM FOR WHAT MATTERS</p><h2 id="shadow-finale-title">You have the idea.<br /><em>Shadow has your back.</em></h2><a href={INSTALLER} className="sh-download"><Download size={18} />Get Shadow for Windows<ArrowUpRight size={18} /></a><p>One installer. Your AURA account. A new way to work.</p></section>
      <footer className="sh-footer"><span className="sh-wordmark">shadow<span>by Neuron</span></span><p>A separate Neuron product. Powered by your AURA account.</p><Link to="/">Back to AURA<ArrowUpRight size={14} /></Link></footer>
    </main>
  );
}
