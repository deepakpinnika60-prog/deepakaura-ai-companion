/** The Shadow page: what it is, turning it on in the AURA desktop app, its settings, and a demo of it at work. */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Check, Download, Eye, Hand, Keyboard, Mic, Pause, Play, ShieldCheck, Terminal } from "lucide-react";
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
    <main className="sky-workspace sh-page" data-motion={motion ? "on" : "off"}>
      <div className="sh-atmosphere" aria-hidden="true"><i /><i /><i /></div>
      <header className="sh-nav">
        <Link to="/" className="sh-back" aria-label="Back to AURA"><ArrowLeft size={18} /></Link>
        <span className="sh-wordmark">shadow<span>by Neuron</span></span>
        <div className="sh-nav-actions">
          <button type="button" className="sh-motion" onClick={() => setMotion(!motion)} aria-label={motion ? "Pause animations" : "Play animations"}>{motion ? <Pause size={16} /> : <Play size={16} />}</button>
          <a href={INSTALLER} className="sh-small-download"><Download size={16} />Download<span> for Windows</span></a>
        </div>
      </header>
      <section className="sh-hero" aria-labelledby="shadow-title">
        <div className="sh-hero-copy">
          <p className="sh-eyebrow"><span />THE NEXT MOVE IS NOT YOURS.</p>
          <h1 id="shadow-title">Less clicking.<br />More <em>living.</em></h1>
          <p className="sh-intro">Meet Shadow. Tell your computer what you want done, then watch it get to work.</p>
          <p className="sh-description">A voice and screen companion by Neuron. It plans, works across your apps, and checks the result—with you in control.</p>
          <a href={INSTALLER} className="sh-download"><Download size={20} />Download Shadow for Windows<ArrowUpRight size={20} /></a>
          <p className="sh-download-note">Windows 10 / 11 · Runs in the AURA desktop app · AURA Ultra for actions</p>
          <a href="#shadow-setup" className="sh-text-link">Already downloaded? Get started <ArrowUpRight size={14} /></a>
        </div>
        <div className="sh-demo" data-scene={scene.state}>
          <div className="sh-demo-orbit" aria-hidden="true" />
          <div className="sh-demo-caption"><span>THE SHADOW EXPERIENCE</span><span>Interactive demo</span></div>
          <div className="sh-desktop">
            <div className="sh-window-head"><span><i /><i /><i /></span><span>Meeting notes</span><Terminal size={14} /></div>
            <div className="sh-document">
              <p className="sh-file-label">DOCUMENT / 001</p><h2>A little more<br />off your plate.</h2>
              <p className="sh-doc-prompt">“Write my meeting notes and save them.”</p>
              <div className="sh-doc-lines" aria-hidden="true"><i /><i /><i /></div>
              <p className="sh-doc-state">{demo === 0 ? "A plan before the first move." : demo === 1 ? "Working in the document." : "Read the saved file to confirm."}</p>
              <div className="sh-demo-pointer" aria-hidden="true"><SkyPointer /></div>
            </div>
            <div className="sh-demo-dock"><span className="sh-orb" aria-hidden="true"><i /></span><div><b>Shadow</b><p>{scene.text}</p></div><span className="sh-dock-indicator" aria-hidden="true" /></div>
          </div>
          <div className="sh-demo-bottom">
            <div className="sh-demo-tabs" role="group" aria-label="Demo steps">{DEMO.map((d, i) => <button type="button" key={d.label} aria-pressed={i === demo} onClick={() => setDemo(i)}><span>0{i + 1}</span>{d.label}</button>)}</div>
            <p role="status">{scene.note}</p>
          </div>
        </div>
      </section>
      <section className="sh-strip" aria-label="Shadow capabilities"><span><Keyboard size={17} />Your apps</span><span><Terminal size={17} />Your files</span><span><Mic size={17} />Your voice</span><span><Hand size={17} />Your control</span></section>
      <section className="sh-features" aria-labelledby="sh-features-title">
        <div className="sh-section-heading"><p className="sh-eyebrow">NOT ANOTHER CHAT WINDOW</p><h2 id="sh-features-title">An extra pair of hands.<br /><em>A different way to work.</em></h2></div>
        <div className="sh-feature-grid">{FEATURES.map((f, i) => <article key={f.title} className="sh-feature"><div className="sh-feature-top"><f.icon size={25} /><span>0{i + 1}</span></div><p className="sh-feature-tag">{f.tag}</p><h3>{f.title}</h3><p>{f.text}</p></article>)}</div>
      </section>
      <section id="shadow-setup" className="sh-setup" aria-labelledby="sh-setup-title">
        <div><p className="sh-eyebrow">THREE STEPS TO START</p><h2 id="sh-setup-title">Invite Shadow in.</h2><p>No separate download page. One installer, then your usual AURA account.</p></div>
        <ol><li><span>01</span><div><h3>Download and install</h3><p>Open Aura-Setup.exe. It installs the AURA host with Shadow. If Windows blocks it, only continue if you trust the publisher; this installer is unsigned.</p></div></li><li><span>02</span><div><h3>Sign in and enable</h3><p>Sign in to AURA, open Shadow, and grant screen access. Viewing starts only while its dock is open.</p></div></li><li><span>03</span><div><h3>Press Ctrl + Space</h3><p>Tell it the goal. Stop on the dock or press Esc twice whenever you want.</p></div></li></ol>
        {checked && inApp ? <div className="sh-app-status">
          {outdated || older ? <><p>A newer desktop app is available. Install it over the old one; your account stays.</p><a href={INSTALLER} className="sp-btn">Download update<Download size={16} /></a></> : signedIn === false ? <><p>Sign in to AURA to open Shadow.</p><Link to="/" className="sp-btn">Go to sign in</Link></> : info.consent ? <><p><Check size={18} />Shadow is enabled. Your shortcut: {shortcutLabel(info.shortcut)}.</p><button type="button" className="sp-btn" onClick={() => void desk.open()}>Open Shadow<ArrowUpRight size={16} /></button></> : <><p>Enable screen access and laptop controls while the dock is open. Shadow never types passwords or codes; sensitive actions require approval.</p><button type="button" className="sp-btn" onClick={() => void turnOn()}>Turn on Shadow</button></>}
        </div> : null}
      </section>
      {inApp && info.consent && <div className="sh-account"><SkyControl signedIn={signedIn} desk={desk} info={info} /><Settings desk={desk} info={info} onInfo={setInfo} /></div>}
      <footer className="sh-footer"><span className="sh-wordmark">shadow<span>by Neuron</span></span><p>A separate Neuron product. Powered by your AURA account.</p><Link to="/">Back to AURA<ArrowUpRight size={14} /></Link></footer>
    </main>
  );
}
