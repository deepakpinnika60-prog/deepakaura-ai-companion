import { useState, type ReactNode } from "react";

// Interactive, app-specific preview widgets for plugin detail pages (ChatGPT-style).
type W = { color: string };

const Tabs = ({ items, value, onChange, color }: { items: string[]; value: string; onChange: (v: string) => void; color: string }) => (
  <span className="flex gap-1 rounded-full bg-foreground/5 p-1">
    {items.map((t) => (
      <button key={t} type="button" onClick={() => onChange(t)} className="flex-1 rounded-full px-2 py-1 text-[11px] font-medium transition"
        style={value === t ? { background: color, color: "var(--background)" } : { color: "var(--muted-foreground)" }}>{t}</button>
    ))}
  </span>
);
const Frame = ({ children }: { children: ReactNode }) => <span className="mt-3 flex min-h-44 flex-col gap-2 rounded-2xl bg-background/95 p-3 text-foreground">{children}</span>;

function Lovable({ color }: W) {
  const [view, setView] = useState("Preview");
  const [device, setDevice] = useState("Desktop");
  return (
    <Frame>
      <Tabs items={["Preview", "Code"]} value={view} onChange={setView} color={color} />
      {view === "Preview" ? (
        <span className={`mx-auto flex flex-col gap-1.5 rounded-xl border border-foreground/10 p-2 transition-all ${device === "Phone" ? "w-24" : "w-full"}`}>
          <span className="h-3 w-1/2 rounded" style={{ background: color }} />
          <span className="h-10 rounded-lg bg-foreground/10" />
          <span className="flex gap-1"><span className="h-6 flex-1 rounded bg-foreground/5" /><span className="h-6 flex-1 rounded bg-foreground/5" /></span>
        </span>
      ) : (
        <span className="rounded-lg bg-foreground/5 p-2 font-mono text-[10px] leading-relaxed text-foreground/80">
          {"export function Tickets() {"}<br />&nbsp;&nbsp;{"return <Dashboard live />"}<br />{"}"}
        </span>
      )}
      <Tabs items={["Desktop", "Phone"]} value={device} onChange={setDevice} color={color} />
    </Frame>
  );
}

function GitHub({ color }: W) {
  const data: Record<string, string[]> = {
    "Pull requests": ["#142 feat: voice mode", "#139 fix: login redirect"],
    Issues: ["#89 Memory leak in canvas", "#87 Crash on Android 14"],
    Commits: ["a1f3c2 update README", "9be410 add dark mode"],
  };
  const [tab, setTab] = useState("Pull requests");
  const [merged, setMerged] = useState<string[]>([]);
  return (
    <Frame>
      <Tabs items={Object.keys(data)} value={tab} onChange={setTab} color={color} />
      {data[tab]?.map((r) => (
        <span key={r} className="flex items-center gap-2 rounded-lg border border-foreground/10 px-2 py-1.5 text-[11px]">
          <span className="h-2 w-2 rounded-full" style={{ background: merged.includes(r) ? "var(--muted-foreground)" : color }} />
          <span className="flex-1 truncate font-mono">{r}</span>
          {tab === "Pull requests" && (
            <button type="button" onClick={() => setMerged((m) => [...m, r])} disabled={merged.includes(r)} className="rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] disabled:opacity-50">{merged.includes(r) ? "Merged" : "Review"}</button>
          )}
        </span>
      ))}
    </Frame>
  );
}

function Canva({ color }: W) {
  const swatches = [color, "var(--primary)", "var(--foreground)", "var(--accent)"];
  const [bg, setBg] = useState(0);
  const [tpl, setTpl] = useState("Poster");
  return (
    <Frame>
      <Tabs items={["Poster", "Story", "Slide"]} value={tpl} onChange={setTpl} color={color} />
      <span className={`mx-auto flex flex-col items-center justify-center rounded-xl text-center transition-all ${tpl === "Story" ? "h-32 w-20" : tpl === "Slide" ? "h-20 w-full" : "h-28 w-24"}`} style={{ background: swatches[bg] }}>
        <span className="font-serif text-lg font-bold text-background">FEST</span>
        <span className="text-[9px] text-background/80">Nov 28</span>
      </span>
      <span className="flex justify-center gap-2">
        {swatches.map((s, i) => <button key={i} type="button" aria-label={`Colour ${i + 1}`} onClick={() => setBg(i)} className={`h-5 w-5 rounded-full border-2 ${bg === i ? "border-foreground" : "border-transparent"}`} style={{ background: s }} />)}
      </span>
    </Frame>
  );
}

function Notion({ color }: W) {
  const [items, setItems] = useState([["Kinematics", true], ["Laws of motion", true], ["Thermodynamics", false], ["Optics", false]] as [string, boolean][]);
  const done = items.filter((i) => i[1]).length;
  return (
    <Frame>
      <span className="text-[13px] font-semibold">📘 Exam notes — Physics</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full transition-all" style={{ width: `${(done / items.length) * 100}%`, background: color }} /></span>
      {items.map(([t, on], i) => (
        <button key={t} type="button" onClick={() => setItems((s) => s.map((x, j) => (j === i ? [x[0], !x[1]] : x)))} className="flex items-center gap-2 text-left text-[12px]">
          <span className="flex h-4 w-4 items-center justify-center rounded border border-foreground/30 text-[10px]" style={on ? { background: color, color: "var(--background)" } : {}}>{on ? "✓" : ""}</span>
          <span className={on ? "text-muted-foreground line-through" : ""}>{t}</span>
        </button>
      ))}
    </Frame>
  );
}

function Stripe({ color }: W) {
  const sets: Record<string, [string, number[]]> = { Day: ["₹8,420", [3, 5, 2, 6, 4]], Week: ["₹48,205", [4, 6, 5, 8, 7]], Month: ["₹1,92,300", [5, 7, 6, 9, 10]] };
  const [range, setRange] = useState("Week");
  const [total, bars] = sets[range] ?? sets["Week"]!;
  return (
    <Frame>
      <Tabs items={Object.keys(sets)} value={range} onChange={setRange} color={color} />
      <span className="text-xl font-semibold">{total}<span className="ml-2 text-[11px] font-medium" style={{ color }}>+12%</span></span>
      <span className="flex h-16 items-end gap-2">
        {bars.map((b, i) => <span key={i} className="flex-1 rounded-t-md transition-all duration-500" style={{ height: `${b * 10}%`, background: `color-mix(in oklab, ${color} ${50 + i * 10}%, var(--background))` }} />)}
      </span>
    </Frame>
  );
}

function Linear({ color }: W) {
  const states = ["Todo", "In progress", "Done"];
  const [s, setS] = useState<Record<string, number>>({ "ENG-21 Onboarding": 1, "ENG-18 Fix search": 0, "ENG-12 Dark mode": 2 });
  return (
    <Frame>
      <span className="text-[12px] font-semibold">My issues · tap to move</span>
      {Object.entries(s).map(([k, v]) => (
        <button key={k} type="button" onClick={() => setS((o) => ({ ...o, [k]: ((o[k] ?? 0) + 1) % 3 }))} className="flex items-center justify-between rounded-lg border border-foreground/10 px-2 py-1.5 text-left text-[11px]">
          <span className="truncate">{k}</span>
          <span className="rounded-full px-2 py-0.5 text-[10px]" style={v === 2 ? { background: color, color: "var(--background)" } : { background: "color-mix(in oklab, var(--foreground) 8%, transparent)" }}>{states[v]}</span>
        </button>
      ))}
    </Frame>
  );
}

function Vercel({ color }: W) {
  const steps = ["Cloning repo", "Installing", "Building", "Deployed to production"];
  const [n, setN] = useState(4);
  return (
    <Frame>
      <span className="flex items-center justify-between font-mono text-[12px]"><span>aura-prod · main</span>
        <button type="button" onClick={() => { setN(0); steps.forEach((_, i) => setTimeout(() => setN(i + 1), (i + 1) * 500)); }} className="rounded-full px-2 py-0.5 text-[10px] text-background" style={{ background: color }}>Redeploy</button>
      </span>
      {steps.map((t, i) => <span key={t} className={`font-mono text-[11px] transition ${i < n ? "text-foreground" : "text-muted-foreground/40"}`}>{i < n ? "✓" : "○"} {t}</span>)}
    </Frame>
  );
}

function Supabase({ color }: W) {
  const tables: Record<string, string[]> = { profiles: ["ravi · Hyderabad", "priya · Vizag"], messages: ["hi there 👋", "order shipped"], orders: ["#320 · ₹1,999", "#319 · ₹499"] };
  const [t, setT] = useState("profiles");
  return (
    <Frame>
      <Tabs items={Object.keys(tables)} value={t} onChange={setT} color={color} />
      {tables[t]?.map((r, i) => <span key={r} className="flex gap-2 border-b border-foreground/10 py-1 font-mono text-[11px] last:border-0"><span className="text-muted-foreground">{i + 1}</span>{r}</span>)}
    </Frame>
  );
}

function HuggingFace({ color }: W) {
  const [liked, setLiked] = useState<string[]>([]);
  const models = ["ai4bharat/indic-tts", "openai/whisper-large-v3", "google/gemma-2b"];
  return (
    <Frame>
      <span className="text-[12px] font-semibold">🤗 Trending models</span>
      {models.map((m) => (
        <span key={m} className="flex items-center justify-between rounded-lg border border-foreground/10 px-2 py-1.5 font-mono text-[11px]">
          <span className="truncate">{m}</span>
          <button type="button" onClick={() => setLiked((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]))} style={liked.includes(m) ? { color } : {}}>{liked.includes(m) ? "★" : "☆"}</button>
        </span>
      ))}
    </Frame>
  );
}

function DeepWiki({ color }: W) {
  const parts: Record<string, string> = { Reconciler: "Diffs the Fiber tree and decides what to update.", Scheduler: "Orders work by priority so typing stays smooth.", Hooks: "Keeps state attached to each component fiber." };
  const [open, setOpen] = useState("Reconciler");
  return (
    <Frame>
      <span className="font-mono text-[12px] font-semibold">facebook/react</span>
      {Object.entries(parts).map(([k, v]) => (
        <button key={k} type="button" onClick={() => setOpen(k)} className="rounded-lg border border-foreground/10 px-2 py-1.5 text-left text-[11px]">
          <span className="font-semibold" style={open === k ? { color } : {}}>{open === k ? "▾" : "▸"} {k}</span>
          {open === k && <span className="mt-1 block text-muted-foreground">{v}</span>}
        </button>
      ))}
    </Frame>
  );
}

export const PLUGIN_WIDGETS: Record<string, ((p: W) => ReactNode)[]> = {
  lovable: [Lovable], github: [GitHub], canva: [Canva], notion: [Notion], stripe: [Stripe],
  linear: [Linear], vercel: [Vercel], supabase: [Supabase], huggingface: [HuggingFace], deepwiki: [DeepWiki],
};
