import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Apple, ArrowDownToLine, ArrowRight, Check, ChevronDown, Code2, FileArchive, FileText, Hand, Languages, Mic, Monitor, MousePointerClick, ScanEye, Search, ShieldCheck, Terminal, Timer } from "lucide-react";
import { SkyStage } from "@/components/skycloud/SkyStage";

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
const POWERS = [
  { icon: MousePointerClick, t: "It does the whole job", d: "One sentence from you, then it opens the apps, clicks, types and keeps going, step after step, until it is finished.", wide: true },
  { icon: ScanEye, t: "Clicks land on the right thing", d: "It reads the names of the buttons from Windows itself, not only from a picture of the screen." },
  { icon: Languages, t: "Your language", d: "English, Telugu, Hindi, or all three in one sentence." },
  { icon: Timer, t: "No waiting on you", d: "It asks first only before it pays, deletes for good, installs or changes an account." },
  { icon: Hand, t: "You can take over", d: "Touch the mouse and it waits. Esc twice stops it." },
  { icon: ShieldCheck, t: "Private by design", d: "It sees the screen only while its dock is open, and never types your passwords or codes.", wide: true },
];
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
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Mac/i.test(ua)) setOs("mac");
    else if (/Linux/i.test(ua) && !/Android/i.test(ua)) setOs("linux");
  }, []);
  const pick = SYSTEMS.find((p) => p.id === os) ?? SYSTEMS[0]!;

  return (
    <div className="aura-download">
      <div className="dx-dawn" aria-hidden="true"><i /><i /></div>

      <header className="dx-nav">
        <Link to="/" className="dx-logo"><img src="/aura-icon.png" alt="" width={30} height={30} />AURA</Link>
        <nav>
          <Link to="/skycloud">Sky Cloud</Link>
          <a href="#systems">All systems</a>
          <a href={rel(pick.file)} download className="dx-nav-get"><ArrowDownToLine className="h-4 w-4" aria-hidden="true" />Download</a>
        </nav>
      </header>

      <section className="dx-hero">
        <p className="dx-chip"><i aria-hidden="true" />AURA for your computer, with Sky Cloud</p>
        <h1>Your computer,<br /><span>on autopilot.</span></h1>
        <p className="dx-lede">Say what you want done. Sky Cloud opens the apps, moves the pointer, clicks and types, start to finish, while you watch.</p>

        <div className="dx-get">
          <div className="dx-os" role="radiogroup" aria-label="Your computer">
            {SYSTEMS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={p.id === os} onClick={() => setOs(p.id)}><p.icon className="h-4 w-4" aria-hidden="true" />{p.name}</button>
            ))}
          </div>
          <a href={rel(pick.file)} download className="dx-cta"><ArrowDownToLine className="h-5 w-5" aria-hidden="true" />Download for {pick.name}</a>
          <p className="dx-fine">{pick.needs} Free to install.</p>
        </div>

        <div className="dx-show sky-workspace"><SkyStage /></div>
      </section>

      <section className="dx-band" aria-label="Things you can say">
        <ul className="dx-says">{SAYINGS.map((s) => <li key={s} className="dx-rise">“{s}”</li>)}</ul>
      </section>

      <section className="dx-sect">
        <p className="dx-over">Sky Cloud</p>
        <h2>It does not tell you how.<br />It does it.</h2>
        <div className="dx-bento">
          {POWERS.map((f) => (
            <article key={f.t} className="dx-rise" data-wide={f.wide === true}>
              <span><f.icon className="h-5 w-5" aria-hidden="true" /></span>
              <h3>{f.t}</h3>
              <p>{f.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="dx-sect dx-two">
        <div>
          <p className="dx-over">Set up</p>
          <h2>Ready in a minute.</h2>
          <ol className="dx-path">
            {SETUP.map((s) => <li key={s.t} className="dx-rise"><h3>{s.t}</h3><p>{s.d}</p></li>)}
          </ol>
        </div>
        <div className="dx-aside">
          <details className="dx-fold dx-rise">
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
          <details className="dx-fold dx-rise">
            <summary>Already have AURA installed?<ChevronDown className="h-4 w-4" aria-hidden="true" /></summary>
            <div><p>Quit AURA from its icon near the clock, then run the new file. It installs over the old one and you stay signed in.</p></div>
          </details>
          <div className="dx-also dx-rise">
            <p>And everything AURA already does</p>
            <ul>{AURA.map((a) => <li key={a.t}><a.icon className="h-4 w-4" aria-hidden="true" />{a.t}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="systems" className="dx-sect">
        <p className="dx-over">Downloads</p>
        <h2>Pick your computer.</h2>
        <ul className="dx-rows">
          {SYSTEMS.map((p) => (
            <li key={p.id} className="dx-rise" data-mine={p.id === os}>
              <span className="dx-row-icon"><p.icon className="h-6 w-6" aria-hidden="true" /></span>
              <div className="dx-row-name"><h3>{p.name}{p.id === os && <em>Yours</em>}</h3><p>{p.needs}</p></div>
              <p className="dx-row-sky" data-full={p.full}><Check className="h-4 w-4" aria-hidden="true" />{p.sky}</p>
              <a href={rel(p.file)} download className="dx-row-get">{p.file}<ArrowDownToLine className="h-4 w-4" aria-hidden="true" /></a>
            </li>
          ))}
        </ul>
      </section>

      <section className="dx-end dx-rise">
        <div className="dx-keys" aria-hidden="true"><kbd>Ctrl</kbd><b>+</b><kbd>Space</kbd></div>
        <h2>One shortcut. Then just say it.</h2>
        <a href={rel(pick.file)} download className="dx-cta"><ArrowDownToLine className="h-5 w-5" aria-hidden="true" />Download for {pick.name}</a>
        <Link to="/skycloud" className="dx-link">How Sky Cloud works<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </section>

      <footer className="dx-foot">AURA and Sky Cloud are products of Neuron.</footer>
    </div>
  );
}
