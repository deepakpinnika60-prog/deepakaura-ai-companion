import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Apple, ArrowDownToLine, ArrowRight, Check, ChevronDown, Code2, FileArchive, FileText, Hand, Languages, Mic, Monitor, MousePointerClick, ScanEye, Search, ShieldCheck, Terminal, Timer } from "lucide-react";
import { SkyOrb } from "@/components/skycloud/SkyOrb";
import { SkyStage } from "@/components/skycloud/SkyStage";
import { SkyAurora, SkyPointer, Words, at, spot, useReveal } from "@/components/skycloud/skyFx";

export const Route = createFileRoute("/download")({
  head: () => ({
    meta: [
      { title: "Download AURA for your computer — with Sky Cloud" },
      { name: "description", content: "AURA for Windows, macOS and Linux, with Sky Cloud: say what you want and it opens apps, clicks and types on your computer until the job is done." },
      { property: "og:title", content: "Download AURA for your computer" },
      { property: "og:description", content: "Say it once. Sky Cloud works your computer for you while you watch." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DownloadPage,
});

type OS = "windows" | "mac" | "linux";

// "owner/repo" of the GitHub repository; installers come from its "desktop-latest" release.
const GITHUB_REPO = "deepakpinnika60-prog/deepakaura-ai-companion";
const rel = (f: string) => `https://github.com/${GITHUB_REPO}/releases/download/desktop-latest/${f}`;

const SYSTEMS: { id: OS; name: string; icon: typeof Monitor; file: string; needs: string; sky: string; full: boolean }[] = [
  { id: "windows", name: "Windows", icon: Monitor, file: "Aura-Setup.exe", needs: "Windows 10 or 11. One file, no admin password.", sky: "Sees, points, clicks and types", full: true },
  { id: "mac", name: "macOS", icon: Apple, file: "Aura.dmg", needs: "Apple Silicon and Intel.", sky: "Sees and points. Clicking is Windows only for now", full: false },
  { id: "linux", name: "Linux", icon: Terminal, file: "Aura.AppImage", needs: "Ubuntu, Fedora, Arch.", sky: "Sees and points. Clicking is Windows only for now", full: false },
];
const SAYINGS = ["Open my Downloads", "Notepad lo notes rasi save chey", "Turn on dark mode", "ఈ ఫైల్ పేరు మార్చు", "Search flights to Hyderabad", "इस फ़ोल्डर को खोलो", "Chrome lo YouTube open chey", "Close everything except this", "Find the PDF I saved yesterday"];
const STEPS = ["Open Notepad", "Type the meeting notes", "Save it in Documents"];
const TONGUES = ["Open my files", "నా ఫైల్స్ తెరువు", "मेरी फ़ाइलें खोलो", "Files open chey"];
const SETUP = [
  { t: "Download", d: "One file for your computer." },
  { t: "Open the file", d: "AURA installs itself and starts. Sign in once." },
  { t: "Press Ctrl + Space", d: "The Sky Cloud dock drops in over whatever you are doing. Say or type what you want." },
];
const AURA = [
  { icon: Mic, t: "Live voice" }, { icon: Search, t: "Web research with sources" }, { icon: Code2, t: "Coding help" }, { icon: FileText, t: "Your documents" },
];

function DownloadPage() {
  const [os, setOs] = useState<OS>("windows");
  const page = useReveal<HTMLDivElement>();
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Mac/i.test(ua)) setOs("mac");
    else if (/Linux/i.test(ua) && !/Android/i.test(ua)) setOs("linux");
  }, []);
  const pick = SYSTEMS.find((p) => p.id === os) ?? SYSTEMS[0]!;
  const half = Math.ceil(SAYINGS.length / 2);
  const rows = [SAYINGS.slice(0, half), SAYINGS.slice(half)];

  return (
    <div ref={page} className="aura-download sky-workspace sp-page">
      <i className="sp-progress" aria-hidden="true" />
      <SkyAurora />
      <i className="sp-dots" aria-hidden="true" />

      <header className="sp-nav">
        <Link to="/" className="sp-logo"><img src="/aura-icon.png" alt="" width={30} height={30} />AURA</Link>
        <nav>
          <Link to="/skycloud">Sky Cloud</Link>
          <a href="#systems">All systems</a>
          <a href={rel(pick.file)} download className="sp-nav-get"><ArrowDownToLine className="h-4 w-4" aria-hidden="true" />Download</a>
        </nav>
      </header>

      <section className="sp-hero sp-in">
        <p className="sp-chip"><b>New</b>AURA for your computer, with Sky Cloud</p>
        <h1><Words text="Your computer," /><br /><em><Words text="on autopilot." from={2} className="sp-grad" /></em></h1>
        <p className="sp-lede sp-fade">Say what you want done. Sky Cloud opens the apps, moves the pointer, clicks and types, start to finish, while you watch.</p>

        <div className="sp-get sp-fade" style={at(0.65, "--d")}>
          <div className="sp-seg" role="radiogroup" aria-label="Your computer" style={at(Math.max(0, SYSTEMS.findIndex((p) => p.id === os)), "--at")}>
            {SYSTEMS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={p.id === os} onClick={() => setOs(p.id)}><p.icon className="h-4 w-4" aria-hidden="true" />{p.name}</button>
            ))}
          </div>
          <a href={rel(pick.file)} download className="sp-cta"><ArrowDownToLine className="h-5 w-5" aria-hidden="true" />Download for {pick.name}</a>
          <p className="sp-fine">{pick.needs} Free to install.</p>
        </div>

        <div className="sp-show sp-fade" style={at(0.85, "--d")}><SkyStage /></div>
      </section>

      <section className="sp-band" aria-label="Things you can say">
        {rows.map((row, r) => (
          <div key={r} className="sp-marq" data-rev={r === 1}>
            <ul>{[...row, ...row].map((s, i) => <li key={`${s}${i}`} aria-hidden={i >= row.length ? true : undefined}>“{s}”</li>)}</ul>
          </div>
        ))}
      </section>

      <section className="sp-sect sp-in">
        <p className="sp-over">Sky Cloud</p>
        <h2>It does not tell you how.<br /><em>It does it.</em></h2>
        <div className="sp-bento">
          <article className="sp-card" data-span="4" data-rise style={at(0)} onPointerMove={spot}>
            <span className="sp-ico"><MousePointerClick className="h-5 w-5" aria-hidden="true" /></span>
            <h3>It does the whole job</h3>
            <p>One sentence from you, then it opens the apps, clicks, types and keeps going, step after step, until it is finished.</p>
            <div className="sp-art"><ul className="sp-list" aria-hidden="true">{STEPS.map((s, i) => <li key={s} style={at(i)}><i />{s}</li>)}</ul></div>
          </article>
          <article className="sp-card" data-rise style={at(1)} onPointerMove={spot}>
            <span className="sp-ico"><ScanEye className="h-5 w-5" aria-hidden="true" /></span>
            <h3>Clicks land on the right thing</h3>
            <p>It reads the names of the buttons from Windows itself, not only from a picture of the screen.</p>
            <div className="sp-art"><span className="sp-click" aria-hidden="true"><b>Save</b><i /><SkyPointer /></span></div>
          </article>
          <article className="sp-card" data-rise style={at(0)} onPointerMove={spot}>
            <span className="sp-ico"><Languages className="h-5 w-5" aria-hidden="true" /></span>
            <h3>Your language</h3>
            <p>English, Telugu, Hindi, or all three in one sentence.</p>
            <div className="sp-art"><div className="sp-lang" aria-hidden="true"><ul>{[...TONGUES, TONGUES[0]].map((t, i) => <li key={i}>{t}</li>)}</ul></div></div>
          </article>
          <article className="sp-card" data-rise style={at(1)} onPointerMove={spot}>
            <span className="sp-ico"><Timer className="h-5 w-5" aria-hidden="true" /></span>
            <h3>No waiting on you</h3>
            <p>It asks first only before it sends a message, pays, deletes for good, installs or changes an account.</p>
            <div className="sp-art"><span className="sp-eq" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => <i key={n} style={at(n)} />)}</span></div>
          </article>
          <article className="sp-card" data-rise style={at(2)} onPointerMove={spot}>
            <span className="sp-ico"><Hand className="h-5 w-5" aria-hidden="true" /></span>
            <h3>You can take over</h3>
            <p>Touch the mouse and it waits. Esc twice stops it.</p>
            <div className="sp-art"><p className="sp-keys sp-keys-s" aria-hidden="true"><kbd>Esc</kbd><kbd>Esc</kbd></p></div>
          </article>
          <article className="sp-card" data-span="6" data-rise onPointerMove={spot}>
            <span className="sp-ico"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></span>
            <div><h3>Private by design</h3><p>It sees the screen only while its dock is open, and never types your passwords or codes.</p></div>
            <div className="sp-art"><span className="sp-scan" aria-hidden="true">{[0, 1, 2, 3].map((n) => <i key={n} style={at(n)} />)}</span></div>
          </article>
        </div>
      </section>

      <section className="sp-sect sp-two sp-in">
        <div>
          <p className="sp-over">Set up</p>
          <h2>Ready in <em>a minute.</em></h2>
          <ol className="sp-path" data-draw>
            {SETUP.map((s, i) => <li key={s.t} data-rise style={at(i * 2)}><h3>{s.t}</h3><p>{s.d}</p></li>)}
          </ol>
        </div>
        <div className="sp-aside">
          <details className="sp-fold" data-rise>
            <summary>Windows says the app is blocked or unsafe?<ChevronDown className="h-4 w-4" aria-hidden="true" /></summary>
            <div>
              <p>AURA is new and does not carry a paid publisher certificate yet, so Windows warns about it.</p>
              <ul>
                <li><b>“Windows protected your PC”</b>: choose <b>More info</b>, then <b>Run anyway</b>.</li>
                <li><b>Your browser held the file back</b>: open Downloads, choose <b>Keep</b>, then <b>Keep anyway</b>.</li>
                <li><b>“Smart App Control blocked an app”</b>: that screen has no Run anyway. Open Windows Security, App &amp; browser control, Smart App Control settings, and turn it off. Then run the file again.</li>
              </ul>
              <p>No installer? <a href={rel("Aura-Windows.zip")} download><FileArchive className="h-3.5 w-3.5" aria-hidden="true" />Aura-Windows.zip</a> is the same app: unzip it and open AURA.</p>
            </div>
          </details>
          <details className="sp-fold" data-rise style={at(1)}>
            <summary>Already have AURA installed?<ChevronDown className="h-4 w-4" aria-hidden="true" /></summary>
            <div><p>Quit AURA from its icon near the clock, then run the new file. It installs over the old one and you stay signed in.</p></div>
          </details>
          <div className="sp-also" data-rise style={at(2)}>
            <p>And everything AURA already does</p>
            <ul>{AURA.map((a) => <li key={a.t}><a.icon className="h-4 w-4" aria-hidden="true" />{a.t}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="systems" className="sp-sect sp-in">
        <p className="sp-over">Downloads</p>
        <h2>Pick <em>your computer.</em></h2>
        <ul className="sp-rows">
          {SYSTEMS.map((p, i) => (
            <li key={p.id} data-rise style={at(i)} data-mine={p.id === os}>
              <span className="sp-row-ico"><p.icon className="h-6 w-6" aria-hidden="true" /></span>
              <div><h3>{p.name}{p.id === os && <em>Yours</em>}</h3><p>{p.needs}</p></div>
              <p className="sp-row-sky" data-full={p.full}><Check className="h-4 w-4" aria-hidden="true" />{p.sky}</p>
              <a href={rel(p.file)} download className="sp-row-get">{p.file}<ArrowDownToLine className="h-4 w-4" aria-hidden="true" /></a>
            </li>
          ))}
        </ul>
      </section>

      <section className="sp-end sp-in" data-rise>
        <SkyOrb state="speaking" size={132} />
        <p className="sp-keys" aria-hidden="true"><kbd>Ctrl</kbd><b>+</b><kbd>Space</kbd></p>
        <h2>One shortcut. <em>Then just say it.</em></h2>
        <a href={rel(pick.file)} download className="sp-cta"><ArrowDownToLine className="h-5 w-5" aria-hidden="true" />Download for {pick.name}</a>
        <Link to="/skycloud" className="sp-link">How Sky Cloud works<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </section>

      <footer className="sp-foot">AURA and Sky Cloud are products of Neuron.</footer>
    </div>
  );
}
