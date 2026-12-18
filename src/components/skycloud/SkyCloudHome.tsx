/** The Sky Cloud page: what it is, turning it on in the AURA desktop app, its settings, and a preview of the bar. */
import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Cloud, Download, Eye, Keyboard, Mic, MousePointer2, RotateCcw } from "lucide-react";
import { SkyBar, type SkyBarView } from "./SkyBar";
import { SKY_APP_VERSION, SKY_SHORTCUTS, shortcutLabel, skyDesktop, type SkyDesktop, type SkyDesktopInfo } from "@/lib/skycloud/skyDesktop";
import { skySpeed, type SkySpeed } from "@/lib/skycloud/skyProtocol";

const STEPS: { title: string; view: SkyBarView | null; typing: boolean }[] = [
  { title: "Press the Sky Cloud button next to your profile, or your shortcut from any app.", view: null, typing: true },
  { title: "Type what you want, or press the microphone and say it.", view: { state: "idle", status: "Talk or type", voice: false, working: false, reply: "", error: null, review: null }, typing: true },
  { title: "It works on your screen while you watch. Press the waveform to end voice, Stop to end the task.", view: { state: "working", status: "Click “Dark mode”", voice: true, working: true, reply: "", error: null, review: null }, typing: false },
];
const SPEEDS: { id: SkySpeed; label: string }[] = [{ id: "deliberate", label: "Deliberate" }, { id: "balanced", label: "Balanced" }, { id: "fast", label: "Fast" }];
const noop = () => {};

function Walkthrough() {
  const [step, setStep] = useState(0);
  const cur = STEPS[step] ?? STEPS[0]!;
  const go = useCallback((d: number) => setStep((s) => Math.min(STEPS.length - 1, Math.max(0, s + d))), []);
  return (
    <section className="sky-tour" aria-label="How Sky Cloud works" tabIndex={0}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); }}>
      <div className="sky-screen" data-step={step} aria-hidden="true">
        <div className="sky-screen-app"><i /><i /><i /><span className="sky-screen-switch" /></div>
        <div className="sky-screen-profile"><span className="sky-screen-avatar" /><span className="sky-screen-launch"><Cloud className="h-3.5 w-3.5" /></span></div>
        {cur.view && <div className="sky-screen-bar"><SkyBar preview view={cur.view} typing={cur.typing} onTyping={noop} onSend={noop} onVoice={noop} onStop={noop} onMinimize={noop} onReview={noop} /></div>}
        {step === 2 && <><span className="sky-screen-ring" /><MousePointer2 className="sky-screen-pointer" fill="currentColor" /></>}
      </div>
      <div className="sky-tour-foot">
        <p aria-live="polite"><b>{step + 1}</b> {cur.title}</p>
        <div className="sky-row">
          <button type="button" className="sky-quiet" onClick={() => go(-1)} disabled={step === 0}>Back</button>
          {step < STEPS.length - 1
            ? <button type="button" className="sky-go" onClick={() => go(1)}>Next</button>
            : <button type="button" className="sky-quiet" onClick={() => setStep(0)}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Replay</button>}
        </div>
      </div>
      <p className="sky-dim">Preview only. It never uses your screen or microphone.</p>
    </section>
  );
}

function Settings({ desk, info, onInfo }: { desk: SkyDesktop; info: SkyDesktopInfo; onInfo: (i: SkyDesktopInfo) => void }) {
  const [speed, setSpeed] = useState<SkySpeed>("balanced");
  const [rules, setRules] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { setSpeed(skySpeed(localStorage.getItem("sky.speed"))); setRules(localStorage.getItem("sky.instructions") || ""); }, []);
  const set = async (o: { consent?: boolean; shortcut?: string }) => { const next = await desk.setup(o); if (next) onInfo(next); };
  return (
    <section className="sky-settings" aria-label="Sky Cloud settings">
      <h2>Settings</h2>
      <div className="sky-setting">
        <label htmlFor="sky-shortcut">Open Sky Cloud</label>
        <select id="sky-shortcut" value={info.shortcut} onChange={(e) => void set({ shortcut: e.target.value })}>
          {SKY_SHORTCUTS.map((s) => <option key={s} value={s}>{shortcutLabel(s)}</option>)}
        </select>
      </div>
      {!info.shortcutOk && <p className="sky-dim">Another app is already using this shortcut. Pick a different one.</p>}
      <div className="sky-setting">
        <span>Custom instructions</span>
        <button type="button" className="sky-quiet" onClick={() => setEditing((v) => !v)}>{editing ? "Close" : "Edit…"}</button>
      </div>
      {editing && (
        <div className="sky-edit">
          <textarea value={rules} onChange={(e) => setRules(e.target.value.slice(0, 1500))} rows={4} aria-label="Custom instructions" placeholder="For example: use Outlook for email. Reply in Telugu." />
          <button type="button" className="sky-go" onClick={() => { localStorage.setItem("sky.instructions", rules.trim()); setEditing(false); }}>Save</button>
        </div>
      )}
      <div className="sky-setting">
        <span id="sky-speed">Mouse speed</span>
        <div className="sky-seg" role="radiogroup" aria-labelledby="sky-speed">
          {SPEEDS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={speed === s.id} onClick={() => { setSpeed(s.id); localStorage.setItem("sky.speed", s.id); }}>{s.label}</button>
          ))}
        </div>
      </div>
      <div className="sky-setting">
        <span>Screen access</span>
        <button type="button" className="sky-quiet" onClick={() => void set({ consent: false })}>Turn off Sky Cloud</button>
      </div>
    </section>
  );
}

export function SkyCloudHome({ signedIn }: { signedIn: boolean | null }) {
  const [desk, setDesk] = useState<SkyDesktop | null>(null);
  const [info, setInfo] = useState<SkyDesktopInfo | null>(null);
  const [checked, setChecked] = useState(false);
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
  // An app from before Sky Cloud did its own clicking can still point and explain, but not act.
  const outdated = inApp && info.platform === "win32" && info.version < SKY_APP_VERSION;
  return (
    <main className="sky-workspace sky-home">
      <header className="sky-top">
        <Link to="/" className="sky-back" aria-label="Back to AURA"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
        <span className="sky-mark"><span className="sky-orb" data-state="listening" aria-hidden="true" />Sky Cloud</span>
        <span className="sky-by">by Neuron</span>
      </header>

      <section className="sky-hero">
        <h1>Tell your computer what to do.</h1>
        <p className="sky-sub">Sky Cloud sits at the top of your screen in the AURA app. It sees what you see, shows you where to click, and can click, type and scroll for you while you talk or type.</p>

        {!checked ? <div className="sky-card" aria-busy="true" /> : signedIn === false ? (
          <div className="sky-card"><p>Sign in to AURA to use Sky Cloud.</p><Link to="/" className="sky-go">Go to sign in</Link></div>
        ) : !inApp ? (
          <div className="sky-card">
            <p><b>Sky Cloud runs in the AURA app for your computer.</b> A browser tab can't float over your other apps or see the screen without asking every time, so it is not offered here.</p>
            <Link to="/download" className="sky-go"><Download className="h-4 w-4" aria-hidden="true" />Get the AURA app</Link>
          </div>
        ) : outdated ? (
          <div className="sky-card">
            <p><b>Update the AURA app.</b> This version can't click or type for you. Install the new one over it; your sign-in stays.</p>
            <Link to="/download" className="sky-go"><Download className="h-4 w-4" aria-hidden="true" />Get the new AURA app</Link>
          </div>
        ) : info.consent ? (
          <div className="sky-card">
            <p><b>Sky Cloud is on.</b> Press <kbd>{shortcutLabel(info.shortcut)}</kbd> in any app, or open it here.</p>
            <button type="button" className="sky-go" onClick={() => void desk.open()}>Open Sky Cloud</button>
          </div>
        ) : (
          <div className="sky-card">
            <p><b>Before you start</b></p>
            <ul className="sky-perms">
              <li><Eye className="h-4 w-4" aria-hidden="true" /><span><b>See your screen.</b> While Sky Cloud is connected, your main screen is sent to the AI so it can help. Nothing is seen when the bar is minimized.</span></li>
              <li><MousePointer2 className="h-4 w-4" aria-hidden="true" /><span><b>Click and type for you.</b> {info.canAct ? "Only when you ask it to, on AURA Ultra. It pauses for your review before it sends, deletes, pays or installs, and never types passwords or codes." : "Not on this computer yet: clicking and typing works on Windows. Here Sky Cloud points and explains."}</span></li>
              <li><Mic className="h-4 w-4" aria-hidden="true" /><span><b>Hear you.</b> Only after you press the microphone. You can type instead.</span></li>
              <li><Keyboard className="h-4 w-4" aria-hidden="true" /><span><b>Shortcut.</b> <kbd>{shortcutLabel(info.shortcut)}</kbd> opens and closes it from any app.</span></li>
            </ul>
            <button type="button" className="sky-go" onClick={() => void turnOn()}>Turn on Sky Cloud</button>
          </div>
        )}
      </section>

      <Walkthrough />

      <section className="sky-facts" aria-label="You are always in control">
        <h2>You're always in control</h2>
        <ul>
          <li><Check className="h-4 w-4" aria-hidden="true" /><span><b>Stop</b> on the bar ends the task. <b>Esc twice</b> within a second does the same.</span></li>
          <li><Check className="h-4 w-4" aria-hidden="true" /><span><b>Move your mouse</b> and Sky Cloud waits until you rest.</span></li>
          <li><Check className="h-4 w-4" aria-hidden="true" /><span><b>Keep talking</b> or typing to change direction while it works.</span></li>
          <li><Check className="h-4 w-4" aria-hidden="true" /><span><b>× </b> on a pointer, drawing or note removes it. × on the bar minimizes Sky Cloud and disconnects it.</span></li>
        </ul>
      </section>

      {inApp && info.consent && <Settings desk={desk} info={info} onInfo={setInfo} />}
    </main>
  );
}
