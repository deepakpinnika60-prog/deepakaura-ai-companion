/** The Sky Cloud page: what it is, turning it on in the AURA desktop app, its settings, and a demo of it at work. */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, CreditCard, Download, Eye, Hand, KeyRound, Keyboard, Mic, MousePointerClick, PackagePlus, Power, Trash2, UserCog, Zap } from "lucide-react";
import { SkyStage } from "./SkyStage";
import { SKY_APP_LATEST, SKY_APP_VERSION, SKY_SHORTCUTS, shortcutLabel, skyDesktop, type SkyDesktop, type SkyDesktopInfo } from "@/lib/skycloud/skyDesktop";
import { skySpeed, type SkySpeed } from "@/lib/skycloud/skyProtocol";

const SPEEDS: { id: SkySpeed; label: string }[] = [{ id: "deliberate", label: "Calm" }, { id: "balanced", label: "Normal" }, { id: "fast", label: "Fast" }];
const ASKS = ["Open my Downloads folder", "Chrome lo YouTube open chey", "Notepad lo list rasi save chey", "इस फ़ाइल का नाम बदल दो", "Turn on dark mode", "ఈ ఫోల్డర్‌లో PDF లు వెతుకు", "Search for flights to Hyderabad", "Close every window except this one"];
const CHARGE = [
  { icon: Power, t: "Stop any time", d: "Press Stop on the dock, or Esc twice. It ends the task at once." },
  { icon: Hand, t: "Your mouse wins", d: "Touch your mouse and Sky Cloud waits until your hand rests." },
  { icon: Mic, t: "Change its mind", d: "Keep talking or typing while it works. It follows the new instruction." },
  { icon: Eye, t: "Sees only when open", d: "Minimize the dock and nothing is seen or heard." },
];
const ASKS_FIRST = [
  { icon: CreditCard, t: "Paying or ordering" },
  { icon: Trash2, t: "Deleting for good" },
  { icon: PackagePlus, t: "Installing or removing apps" },
  { icon: UserCog, t: "Changing an account" },
];

function Settings({ desk, info, onInfo }: { desk: SkyDesktop; info: SkyDesktopInfo; onInfo: (i: SkyDesktopInfo) => void }) {
  const [speed, setSpeed] = useState<SkySpeed>("balanced");
  const [rules, setRules] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { setSpeed(skySpeed(localStorage.getItem("sky.speed"))); setRules(localStorage.getItem("sky.instructions") || ""); }, []);
  const set = async (o: { consent?: boolean; shortcut?: string }) => { const next = await desk.setup(o); if (next) onInfo(next); };
  return (
    <section className="sk-sect" aria-labelledby="sk-settings">
      <h2 id="sk-settings">Settings</h2>
      <div className="sk-prefs">
        <div className="sk-pref">
          <label htmlFor="sk-shortcut"><b>Shortcut</b><span>Opens and closes Sky Cloud from any app.</span></label>
          <select id="sk-shortcut" value={info.shortcut} onChange={(e) => void set({ shortcut: e.target.value })}>
            {SKY_SHORTCUTS.map((s) => <option key={s} value={s}>{shortcutLabel(s)}</option>)}
          </select>
          {!info.shortcutOk && <p className="sk-warn">Another app is already using this shortcut. Pick a different one.</p>}
        </div>
        <div className="sk-pref">
          <div><b id="sk-speed">Pointer speed</b><span>How fast its pointer travels before it clicks.</span></div>
          <div className="sk-seg" role="radiogroup" aria-labelledby="sk-speed">
            {SPEEDS.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={speed === s.id} onClick={() => { setSpeed(s.id); localStorage.setItem("sky.speed", s.id); }}>{s.label}</button>
            ))}
          </div>
        </div>
        <div className="sk-pref sk-pref-wide">
          <label htmlFor="sk-rules"><b>Your instructions</b><span>How you like things done. For example: use Outlook for email, reply in Telugu.</span></label>
          <textarea id="sk-rules" value={rules} onChange={(e) => { setRules(e.target.value.slice(0, 1500)); setSaved(false); }} rows={3} />
          <button type="button" className="sk-btn sk-btn-line" onClick={() => { localStorage.setItem("sky.instructions", rules.trim()); setSaved(true); }}>{saved ? "Saved" : "Save"}</button>
        </div>
        <div className="sk-pref">
          <div><b>Screen access</b><span>Turning it off closes the dock and stops all screen viewing.</span></div>
          <button type="button" className="sk-btn sk-btn-line" onClick={() => void set({ consent: false })}>Turn off Sky Cloud</button>
        </div>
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
  const older = inApp && info.platform === "win32" && !outdated && info.version < SKY_APP_LATEST;
  return (
    <main className="sky-workspace sk-page">
      <div className="sk-sky" aria-hidden="true" />
      <header className="sk-nav">
        <Link to="/" className="sk-nav-back" aria-label="Back to AURA"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
        <span className="sk-word"><i aria-hidden="true" />Sky Cloud</span>
        <span className="sk-nav-by">a Neuron product</span>
      </header>

      <section className="sk-hero">
        <div className="sk-hero-copy">
          <p className="sk-kicker"><Zap className="h-3.5 w-3.5" aria-hidden="true" />Works your computer for you</p>
          <h1>Say it once.<br /><span>It does the rest.</span></h1>
          <p className="sk-lede">Sky Cloud lives in the AURA app, in a small dock at the top of your screen. Tell it what you want, by voice or by typing, and it opens the apps, clicks and types until the whole job is done.</p>

          {!checked ? <div className="sk-start" aria-busy="true" /> : signedIn === false ? (
            <div className="sk-start"><p><b>Sign in to AURA first.</b> Sky Cloud uses your AURA account.</p><Link to="/" className="sk-btn">Go to sign in</Link></div>
          ) : !inApp ? (
            <div className="sk-start">
              <p><b>Sky Cloud needs the AURA app on your computer.</b> A browser tab cannot float over your other apps or move the pointer, so it is not offered here.</p>
              <Link to="/download" className="sk-btn"><Download className="h-4 w-4" aria-hidden="true" />Get the AURA app</Link>
            </div>
          ) : outdated ? (
            <div className="sk-start">
              <p><b>Update the AURA app.</b> This version cannot click or type for you. Install the new one over it; your sign-in stays.</p>
              <Link to="/download" className="sk-btn"><Download className="h-4 w-4" aria-hidden="true" />Get the new AURA app</Link>
            </div>
          ) : info.consent ? (
            <div className="sk-start">
              <p><b>Sky Cloud is on.</b> Press <kbd>{shortcutLabel(info.shortcut)}</kbd> in any app, or open it here.</p>
              <button type="button" className="sk-btn" onClick={() => void desk.open()}>Open Sky Cloud<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
              {older && <p className="sk-soft">A newer AURA app is out: its pointer moves smoothly and its clicks land more exactly. <Link to="/download">Get it</Link>.</p>}
            </div>
          ) : (
            <div className="sk-start">
              <p><b>Before you turn it on</b></p>
              <ul className="sk-grants">
                <li><Eye className="h-4 w-4" aria-hidden="true" /><span><b>It sees your main screen</b> while the dock is open, so it can help. Minimize the dock and it sees nothing.</span></li>
                <li><MousePointerClick className="h-4 w-4" aria-hidden="true" /><span><b>It clicks and types for you.</b> {info.canAct ? "Only when you ask, on AURA Ultra. It asks first before it pays, deletes for good, installs or changes an account." : "Not on this computer yet: that works on Windows. Here it points and explains."}</span></li>
                <li><KeyRound className="h-4 w-4" aria-hidden="true" /><span><b>It never types passwords or codes.</b> You enter those yourself.</span></li>
                <li><Keyboard className="h-4 w-4" aria-hidden="true" /><span><b><kbd>{shortcutLabel(info.shortcut)}</kbd></b> opens and closes it from any app.</span></li>
              </ul>
              <button type="button" className="sk-btn" onClick={() => void turnOn()}>Turn on Sky Cloud</button>
            </div>
          )}
        </div>
        <SkyStage />
      </section>

      <section className="sk-sect" aria-labelledby="sk-say">
        <h2 id="sk-say">Just say it, your way</h2>
        <p className="sk-lede">English, Telugu, Hindi, or a mix. Short is fine.</p>
        <ul className="sk-asks">{ASKS.map((a) => <li key={a}>{a}</li>)}</ul>
      </section>

      <section className="sk-sect" aria-labelledby="sk-charge">
        <h2 id="sk-charge">You are always in charge</h2>
        <div className="sk-tiles">
          {CHARGE.map((c) => <article key={c.t}><c.icon className="h-5 w-5" aria-hidden="true" /><h3>{c.t}</h3><p>{c.d}</p></article>)}
        </div>
        <div className="sk-firsts">
          <p><b>It asks first only for these.</b> Everything else it simply does.</p>
          <ul>{ASKS_FIRST.map((a) => <li key={a.t}><a.icon className="h-4 w-4" aria-hidden="true" />{a.t}</li>)}</ul>
        </div>
      </section>

      {inApp && info.consent && <Settings desk={desk} info={info} onInfo={setInfo} />}
      <footer className="sk-foot">Sky Cloud, part of AURA. Made by Neuron.</footer>
    </main>
  );
}
