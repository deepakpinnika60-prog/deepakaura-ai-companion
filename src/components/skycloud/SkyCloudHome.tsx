/** The Sky Cloud page: what it is, turning it on in the AURA desktop app, its settings, and a demo of it at work. */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, CreditCard, Download, Eye, Hand, KeyRound, Keyboard, Mic, MousePointerClick, PackagePlus, Power, Send, Trash2, UserCog } from "lucide-react";
import { SkyOrb } from "./SkyOrb";
import { SkyStage } from "./SkyStage";
import { SkyControl } from "./SkyControl";
import { SkyAurora, SkyPointer, Words, at, spot, useReveal } from "./skyFx";
import { SKY_APP_LATEST, SKY_APP_VERSION, SKY_SHORTCUTS, shortcutLabel, skyDesktop, type SkyDesktop, type SkyDesktopInfo } from "@/lib/skycloud/skyDesktop";
import { skySpeed, type SkySpeed } from "@/lib/skycloud/skyProtocol";

const SPEEDS: { id: SkySpeed; label: string }[] = [{ id: "deliberate", label: "Calm" }, { id: "balanced", label: "Normal" }, { id: "fast", label: "Fast" }];
const ASKS = ["Open my Downloads folder", "Chrome lo YouTube open chey", "Oka Python calculator rasi run chey", "इस फ़ाइल का नाम बदल दो", "Find yesterday's PDF and move it to Documents", "ఈ ఫోల్డర్‌లో PDF లు వెతుకు", "Put Chrome on the left and Notepad on the right", "Look up today's gold price and note it down"];
const CHARGE = [
  { icon: Power, t: "Stop any time", d: "Press Stop on the dock, or Esc twice. It ends the task at once." },
  { icon: Hand, t: "Your mouse wins", d: "Touch your mouse and Sky Cloud waits until your hand rests." },
  { icon: Mic, t: "Change its mind", d: "Keep talking or typing while it works. It follows the new instruction." },
  { icon: Eye, t: "Sees only when open", d: "Minimize the dock and nothing is seen or heard." },
];
const ASKS_FIRST = [
  { icon: Send, t: "Sending a message, email or post" },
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
    <section className="sp-sect sp-in" aria-labelledby="sk-settings">
      <p className="sp-over">Yours to tune</p>
      <h2 id="sk-settings">Settings</h2>
      <div className="sp-prefs">
        <div className="sp-pref">
          <label htmlFor="sk-shortcut"><b>Shortcut</b><span>Opens and closes Sky Cloud from any app.</span></label>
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
          <button type="button" className="sp-btn sp-btn-line" onClick={() => void set({ consent: false })}>Turn off Sky Cloud</button>
        </div>
      </div>
    </section>
  );
}

export function SkyCloudHome({ signedIn }: { signedIn: boolean | null }) {
  const [desk, setDesk] = useState<SkyDesktop | null>(null);
  const [info, setInfo] = useState<SkyDesktopInfo | null>(null);
  const [checked, setChecked] = useState(false);
  const page = useReveal<HTMLElement>();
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
    <main ref={page} className="sky-workspace sp-page">
      <i className="sp-progress" aria-hidden="true" />
      <SkyAurora />
      <i className="sp-dots" aria-hidden="true" />
      <header className="sp-nav">
        <Link to="/" className="sp-back" aria-label="Back to AURA"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
        <span className="sp-logo"><SkyOrb state="speaking" size={30} />Sky Cloud</span>
        <span className="sp-by">a Neuron product</span>
        {!inApp && checked && <nav><Link to="/download" className="sp-nav-get"><Download className="h-4 w-4" aria-hidden="true" />Get the app</Link></nav>}
      </header>

      <section className="sp-hero sp-split sp-in">
        <div>
          <p className="sp-chip"><b>Sky Cloud</b>Works your computer for you</p>
          <h1><Words text="Say it once." /><br /><em><Words text="It does the rest." from={3} className="sp-grad" /></em></h1>
          <p className="sp-lede sp-fade">Sky Cloud lives in the AURA app, in a small dock at the top of your screen. Tell it what you want, by voice or by typing, and it opens the apps, clicks and types until the whole job is done.</p>

          {!checked ? <div className="sp-start" aria-busy="true" /> : signedIn === false ? (
            <div className="sp-start"><p><b>Sign in to AURA first.</b> Sky Cloud uses your AURA account.</p><Link to="/" className="sp-btn">Go to sign in</Link></div>
          ) : !inApp ? (
            <div className="sp-start">
              <p><b>Sky Cloud needs the AURA app on your computer.</b> A browser tab cannot float over your other apps or move the pointer, so it is not offered here.</p>
              <Link to="/download" className="sp-btn"><Download className="h-4 w-4" aria-hidden="true" />Get the AURA app</Link>
            </div>
          ) : outdated ? (
            <div className="sp-start">
              <p><b>Update the AURA app.</b> This version cannot click or type for you. Install the new one over it; your sign-in stays.</p>
              <Link to="/download" className="sp-btn"><Download className="h-4 w-4" aria-hidden="true" />Get the new AURA app</Link>
            </div>
          ) : info.consent ? (
            <div className="sp-start">
              <p><b>Sky Cloud is on.</b> Press <kbd>{shortcutLabel(info.shortcut)}</kbd> in any app, or open it here.</p>
              <button type="button" className="sp-btn" onClick={() => void desk.open()}>Open Sky Cloud<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
              {older && <p className="sp-soft">A newer AURA app is out: the app itself now checks every step, shows its own approval card and keeps a record of what was done. <Link to="/download">Get it</Link>.</p>}
            </div>
          ) : (
            <div className="sp-start">
              <p><b>Before you turn it on</b></p>
              <ul className="sp-grants">
                <li style={at(0)}><Eye className="h-4 w-4" aria-hidden="true" /><span><b>It sees your main screen</b> while the dock is open, so it can help. Minimize the dock and it sees nothing.</span></li>
                <li style={at(1)}><MousePointerClick className="h-4 w-4" aria-hidden="true" /><span><b>It clicks and types for you.</b> {info.canAct ? "Only when you ask, on AURA Ultra. It asks first before it sends a message, pays, deletes for good, installs or changes an account." : "Not on this computer yet: that works on Windows. Here it points and explains."}</span></li>
                <li style={at(2)}><KeyRound className="h-4 w-4" aria-hidden="true" /><span><b>It never types passwords or codes.</b> You enter those yourself.</span></li>
                <li style={at(3)}><Keyboard className="h-4 w-4" aria-hidden="true" /><span><b><kbd>{shortcutLabel(info.shortcut)}</kbd></b> opens and closes it from any app.</span></li>
              </ul>
              <button type="button" className="sp-btn" onClick={() => void turnOn()}>Turn on Sky Cloud</button>
            </div>
          )}
        </div>
        <div className="sp-fade" style={at(0.7, "--d")}><SkyStage /></div>
      </section>

      <SkyControl signedIn={signedIn} desk={desk} info={info} />

      <section className="sp-sect sp-in" aria-labelledby="sk-how">
        <p className="sp-over">How it works</p>
        <h2 id="sk-how">Three things, <em>again and again.</em></h2>
        <div className="sp-bento">
          <article className="sp-card" data-rise style={at(0)} onPointerMove={spot}>
            <span className="sp-num">1</span><h3>You say it</h3><p>By voice or by typing. English, Telugu, Hindi, or a mix. Short is fine.</p>
            <div className="sp-art"><span className="sp-eq" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => <i key={n} style={at(n)} />)}</span></div>
          </article>
          <article className="sp-card" data-rise style={at(1)} onPointerMove={spot}>
            <span className="sp-num">2</span><h3>It reads the screen</h3><p>It looks at what is open and reads the names of the buttons, so it knows exactly where things are.</p>
            <div className="sp-art"><span className="sp-scan" aria-hidden="true">{[0, 1, 2, 3].map((n) => <i key={n} style={at(n)} />)}</span></div>
          </article>
          <article className="sp-card" data-rise style={at(2)} onPointerMove={spot}>
            <span className="sp-num">3</span><h3>It does it</h3><p>Its own pointer travels, clicks and types. Then it looks again and takes the next step, until the job is done.</p>
            <div className="sp-art"><span className="sp-click" aria-hidden="true"><b>Save</b><i /><SkyPointer /></span></div>
          </article>
        </div>
      </section>

      <section className="sp-sect" aria-labelledby="sk-say">
        <div className="sp-in"><p className="sp-over">Your words</p><h2 id="sk-say">Just say it, <em>your way.</em></h2></div>
        <div className="sp-band">
          <div className="sp-marq"><ul>{[...ASKS, ...ASKS].map((a, i) => <li key={`${a}${i}`} aria-hidden={i >= ASKS.length ? true : undefined}>{a}</li>)}</ul></div>
        </div>
      </section>

      <section className="sp-sect sp-in" aria-labelledby="sk-charge">
        <p className="sp-over">Control</p>
        <h2 id="sk-charge">You are always <em>in charge.</em></h2>
        <div className="sp-bento sp-quad">
          {CHARGE.map((c, i) => <article key={c.t} className="sp-card" data-rise style={at(i)} onPointerMove={spot}><span className="sp-ico"><c.icon className="h-5 w-5" aria-hidden="true" /></span><h3>{c.t}</h3><p>{c.d}</p></article>)}
        </div>
        <div className="sp-firsts" data-rise>
          <p><b>It asks first only for these.</b> Everything else it simply does.</p>
          <ul>{ASKS_FIRST.map((a) => <li key={a.t}><a.icon className="h-4 w-4" aria-hidden="true" />{a.t}</li>)}</ul>
        </div>
      </section>

      {inApp && info.consent && <Settings desk={desk} info={info} onInfo={setInfo} />}
      <footer className="sp-foot">Sky Cloud, part of AURA. Made by Neuron.</footer>
    </main>
  );
}
