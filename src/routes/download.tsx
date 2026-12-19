import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Apple, ArrowDown, Download, Eye, FileArchive, Keyboard, Mic, Monitor, MousePointer2, MousePointerClick, Search, ShieldCheck, Terminal, Code2, FileText } from "lucide-react";
import { SkyBar, type SkyBarView } from "@/components/skycloud/SkyBar";

export const Route = createFileRoute("/download")({
  head: () => ({
    meta: [
      { title: "Download AURA Desktop — Windows, macOS, Linux" },
      { name: "description", content: "AURA Desktop with Sky Cloud: an AI that sees your screen and works on it with you. Download for Windows, macOS and Linux." },
      { property: "og:title", content: "Download AURA Desktop" },
      { property: "og:description", content: "AURA on your computer, with Sky Cloud: tell it what to do and watch it click and type for you." },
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

const platforms: { id: OS; name: string; icon: typeof Monitor; file: string; href: string; note: string; sky: string }[] = [
  { id: "windows", name: "Windows", icon: Monitor, file: "Aura-Setup.exe", href: rel("Aura-Setup.exe"), note: "Windows 10 and 11 · one-click install, no admin password", sky: "Sky Cloud sees, points, clicks and types" },
  { id: "mac", name: "macOS", icon: Apple, file: "Aura.dmg", href: rel("Aura.dmg"), note: "Apple Silicon and Intel", sky: "Sky Cloud sees and points; clicking is Windows only for now" },
  { id: "linux", name: "Linux", icon: Terminal, file: "Aura.AppImage", href: rel("Aura.AppImage"), note: "Ubuntu, Fedora, Arch", sky: "Sky Cloud sees and points; clicking is Windows only for now" },
];

const steps = [
  { t: "Download", d: "Get the installer for your computer. It is one file." },
  { t: "Open it", d: "Run the file. AURA installs itself and opens, with nothing else to set up." },
  { t: "Press Ctrl + Space", d: "Sky Cloud's bar drops in over whatever you are doing. Say or type what you want done." },
];

const sky = [
  { icon: Eye, t: "Sees your screen", d: "Only while its bar is open. Minimize the bar and it sees nothing." },
  { icon: MousePointerClick, t: "Clicks and types for you", d: "Opens apps, finds files, fills things in, with its own orange pointer so you can follow along." },
  { icon: Mic, t: "Talk or type", d: "Speak naturally, in your own language, or type when you would rather be quiet." },
  { icon: ShieldCheck, t: "You stay in charge", d: "It waits for your OK before it sends, deletes, pays or installs, and never types passwords. Esc twice stops it." },
];
const chat = [
  { icon: Mic, t: "Live voice", d: "Talk naturally and interrupt any time." },
  { icon: Search, t: "Research", d: "Answers grounded in the web, with sources." },
  { icon: Code2, t: "Coding", d: "Write, explain and fix code." },
  { icon: FileText, t: "Documents", d: "Summarise and question your files." },
];

const DEMO: SkyBarView = { state: "working", status: "Open “Notepad”", voice: true, working: true, reply: "", error: null, review: null };
const noop = () => {};

function DownloadPage() {
  const [os, setOs] = useState<OS>("windows");
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Mac/i.test(ua)) setOs("mac");
    else if (/Linux/i.test(ua) && !/Android/i.test(ua)) setOs("linux");
  }, []);
  const main = platforms.find((p) => p.id === os) ?? platforms[0]!;

  return (
    <div className="aura-download">
      <div className="dl-backdrop" aria-hidden="true"><span /><span /><span /></div>

      <header className="dl-header">
        <Link to="/" className="dl-brand"><img src="/aura-icon.png" alt="" width={28} height={28} />AURA</Link>
        <nav>
          <Link to="/skycloud">Sky Cloud</Link>
          <a href="#platforms">All downloads</a>
        </nav>
      </header>

      <section className="dl-hero">
        <div className="dl-copy">
          <p className="dl-eyebrow"><span aria-hidden="true" />AURA Desktop, with Sky Cloud</p>
          <h1>Tell it once.<br /><em>Watch it get done.</em></h1>
          <p className="dl-sub">AURA on your computer. Press a shortcut, say what you want, and Sky Cloud opens the apps, clicks and types for you, while you watch and stay in charge.</p>
          <div className="dl-actions">
            <a href={main.href} download className="dl-cta"><Download className="h-4.5 w-4.5" aria-hidden="true" />Download for {main.name}</a>
            <a href="#platforms" className="dl-more">Other computers<ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></a>
          </div>
          <p className="dl-note">{main.note}</p>
        </div>

        {/* A drawing of Sky Cloud at work. Decorative: the real bar looks and moves like this one. */}
        <div className="dl-stage" aria-hidden="true">
          <div className="dl-screen">
            <div className="sky-workspace dl-bar">
              <SkyBar preview view={DEMO} typing={false} onTyping={noop} onSend={noop} onVoice={noop} onStop={noop} onMinimize={noop} onReview={noop} />
            </div>
            <div className="dl-window"><i /><i /><i /><i /></div>
            <div className="dl-tiles"><b /><b /><b className="dl-hit" /><b /><b /></div>
            <MousePointer2 className="dl-pointer" fill="currentColor" />
            <span className="dl-ripple" />
          </div>
        </div>
      </section>

      <section className="dl-section" aria-label="How to start">
        <ol className="dl-steps">
          {steps.map((s, i) => (
            <li key={s.t} className="dl-card dl-reveal">
              <span className="dl-num">{i + 1}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </li>
          ))}
        </ol>
        <details className="dl-help dl-reveal">
          <summary>Windows says the app is blocked or unsafe?</summary>
          <div>
            <p>AURA is new and does not yet carry a paid publisher certificate, so Windows warns about it.</p>
            <ul>
              <li><b>“Windows protected your PC”</b>: choose <b>More info</b>, then <b>Run anyway</b>.</li>
              <li><b>Your browser held the file back</b>: open Downloads, choose <b>Keep</b>, then <b>Keep anyway</b>.</li>
              <li><b>“Smart App Control blocked an app”</b>: this screen has no Run anyway. Open Windows Security, then App &amp; browser control, then Smart App Control settings, and turn it off. Then run the file again.</li>
            </ul>
            <p>Prefer no installer? <a href={rel("Aura-Windows.zip")} download><FileArchive className="h-3.5 w-3.5" aria-hidden="true" />Aura-Windows.zip</a> holds the same app: unzip it and open AURA.</p>
          </div>
        </details>
      </section>

      <section id="platforms" className="dl-section">
        <h2 className="dl-reveal">Pick your computer</h2>
        <div className="dl-grid3">
          {platforms.map((p) => (
            <article key={p.id} className="dl-card dl-platform dl-reveal" data-current={p.id === os}>
              <p.icon className="h-7 w-7" aria-hidden="true" />
              <h3>{p.name}{p.id === os && <span>Your computer</span>}</h3>
              <p>{p.note}</p>
              <p className="dl-skyline"><MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />{p.sky}</p>
              <a href={p.href} download className="dl-file"><Download className="h-4 w-4" aria-hidden="true" />{p.file}</a>
            </article>
          ))}
        </div>
      </section>

      {[{ title: "Sky Cloud, on your screen", items: sky }, { title: "And everything AURA already does", items: chat }].map((s) => (
        <section key={s.title} className="dl-section">
          <h2 className="dl-reveal">{s.title}</h2>
          <div className="dl-grid4">
            {s.items.map((f) => (
              <article key={f.t} className="dl-card dl-feature dl-reveal">
                <span className="dl-icon"><f.icon className="h-5 w-5" aria-hidden="true" /></span>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="dl-section dl-last dl-reveal">
        <Keyboard className="h-6 w-6" aria-hidden="true" />
        <h2>One shortcut away, in every app.</h2>
        <a href={main.href} download className="dl-cta"><Download className="h-4.5 w-4.5" aria-hidden="true" />Download for {main.name}</a>
      </section>

      <footer className="dl-footer">AURA, a product of Neuron</footer>
    </div>
  );
}
