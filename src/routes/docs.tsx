import { createFileRoute, Link } from "@tanstack/react-router";

const SECTIONS = [
  { id: "overview", title: "Overview", body: [
    "AURA is a personal AI assistant created by Deepak Pinnika. It answers questions, researches the web with sources, builds small apps, runs long tasks and joins meetings.",
    "AURA routes each request to the best available model and switches automatically when one is busy, so conversations keep working.",
  ]},
  { id: "chat", title: "Chat & research", body: [
    "Ask anything in English, Telugu, Hindi or mixed languages. Replies follow the language you write in.",
    "Web answers show sources after the text. Turn web or document search on or off from the chat tools.",
  ]},
  { id: "apps", title: "Apps & Canvas", body: [
    "Ask AURA to build a calculator, game or tool. It appears as a card in the reply; tap it to open, run and edit it in Canvas.",
    "Save apps to My Apps to reopen them later or install them on your phone.",
  ]},
  { id: "max", title: "MAX tasks", body: [
    "MAX handles multi-step research and reports in the background, even when the app is closed.",
    "MAX never pays, submits or changes your accounts on its own — anything like that waits for your Approve tap.",
  ]},
  { id: "live", title: "Live voice", body: [
    "Talk to AURA in real time. The camera stays off until you turn it on.",
  ]},
  { id: "meetings", title: "Meetings", body: [
    "Paste a meeting link and AURA joins to take notes. Notes are written only when real discussion happened.",
  ]},
  { id: "plans", title: "Plans & limits", body: [
    "AURA Lite is free with daily limits. AURA Ultra unlocks advanced reasoning, Web Operator and higher limits.",
  ]},
  { id: "privacy", title: "Privacy & security", body: [
    "Your chats, files and memories are private to your account. We never sell data or store card numbers, UPI PINs or OTPs.",
  ]},
];

export const Route = createFileRoute("/docs")({
  head: () => ({
    meta: [
      { title: "Documentation — AURA" },
      { name: "description", content: "Official AURA documentation: chat, research, apps, MAX tasks, Live voice, meetings, plans and privacy." },
      { property: "og:title", content: "Documentation — AURA" },
      { property: "og:description", content: "Official guide to everything AURA can do." },
    ],
  }),
  component: Docs,
});

function Docs() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <Link to="/" className="text-sm font-semibold tracking-wide">AURA <span className="text-muted-foreground font-normal">Docs</span></Link>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">v2.0</span>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Sections" className="lg:sticky lg:top-20 lg:self-start">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">On this page</p>
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {SECTIONS.map((s) => (
              <li key={s.id}><a href={`#${s.id}`} className="block rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">{s.title}</a></li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 space-y-12">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">AURA Documentation</h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">Everything you need to know about using AURA.</p>
          </div>
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 border-t border-border pt-8">
              <h2 className="text-xl font-semibold">{s.title}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
                {s.body.map((p) => <p key={p}>{p}</p>)}
              </div>
            </section>
          ))}
          <footer className="border-t border-border pt-6 text-sm text-muted-foreground">
            © AURA · <Link to="/privacy" className="underline">Privacy Policy</Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
