import { useMemo, useState } from "react";
import { Check, Crown, TrendingDown, TrendingUp, Minus } from "lucide-react";

/** AURA luxury widgets — graphite surfaces, copper (primary) accents, serif titles. */
export type LuxBlock =
  | { type: "kpi"; title?: string; items: { label: string; value: string; delta?: string; trend?: "up" | "down" | "flat" }[] }
  | { type: "matrix"; title?: string; criteria: { name: string; weight: number }[]; options: { name: string; scores: number[] }[] }
  | { type: "checklist"; title?: string; items: { title: string; detail?: string }[] }
  | { type: "brief"; title: string; verdict: string; points?: string[]; risks?: string[]; next?: string[]; confidence?: number; lenses?: string[] };

export const LUX_TYPES = ["kpi", "matrix", "checklist", "brief"];

function Shell({ title, eyebrow, children }: { title?: string; eyebrow: string; children: React.ReactNode }) {
  return (
    <section className="my-3 overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-[0_18px_40px_-24px_color-mix(in_oklab,var(--primary)_55%,transparent)]">
      <div className="h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
      <div className="p-4">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-primary">{eyebrow}</div>
        {title && <h3 className="mt-1 font-serif text-lg leading-snug text-foreground">{title}</h3>}
        <div className="mt-3">{children}</div>
      </div>
    </section>
  );
}

function Kpi({ b }: { b: Extract<LuxBlock, { type: "kpi" }> }) {
  return (
    <Shell eyebrow="Key figures" title={b.title}>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {(b.items ?? []).slice(0, 6).map((k, i) => {
          const T = k.trend === "up" ? TrendingUp : k.trend === "down" ? TrendingDown : Minus;
          return (
            <div key={i} className="rounded-xl border border-border bg-background/60 p-3">
              <div className="text-[11px] text-muted-foreground">{k.label}</div>
              <div className="mt-1 font-serif text-2xl text-foreground">{k.value}</div>
              {k.delta && (
                <div className={`mt-1 flex items-center gap-1 text-[11px] ${k.trend === "down" ? "text-destructive" : "text-primary"}`}>
                  <T className="h-3 w-3" /> {k.delta}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

function Matrix({ b }: { b: Extract<LuxBlock, { type: "matrix" }> }) {
  const crit = (b.criteria ?? []).slice(0, 6);
  const [w, setW] = useState(() => crit.map((c) => Math.max(0, Math.min(10, Number(c.weight) || 5))));
  const ranked = useMemo(() => {
    const total = w.reduce((a, x) => a + x, 0) || 1;
    return (b.options ?? [])
      .slice(0, 5)
      .map((o) => ({ name: o.name, score: crit.reduce((s, _c, i) => s + (Number(o.scores?.[i]) || 0) * w[i], 0) / total }))
      .sort((a, z) => z.score - a.score);
  }, [w, b.options, crit]);
  const top = ranked[0]?.score || 1;
  return (
    <Shell eyebrow="Decision matrix · drag to re-weigh" title={b.title}>
      <div className="space-y-2.5">
        {crit.map((c, i) => (
          <label key={i} className="block">
            <div className="flex justify-between text-xs text-muted-foreground"><span>{c.name}</span><span className="text-primary">{w[i]}</span></div>
            <input type="range" min={0} max={10} value={w[i]} onChange={(e) => setW((p) => p.map((x, j) => (j === i ? Number(e.target.value) : x)))} className="mt-1 w-full accent-[var(--primary)]" />
          </label>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {ranked.map((r, i) => (
          <div key={r.name}>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 text-foreground">{i === 0 && <Crown className="h-3.5 w-3.5 text-primary" />}{r.name}</span>
              <span className="font-serif text-primary">{r.score.toFixed(1)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-secondary">
              <div className="h-full rounded-full bg-gradient-to-r from-primary/60 to-primary transition-all duration-500" style={{ width: `${(r.score / top) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function Checklist({ b }: { b: Extract<LuxBlock, { type: "checklist" }> }) {
  const items = (b.items ?? []).slice(0, 12);
  const [done, setDone] = useState<boolean[]>(() => items.map(() => false));
  const n = done.filter(Boolean).length;
  return (
    <Shell eyebrow={`Action plan · ${n}/${items.length}`} title={b.title}>
      <div className="mb-3 h-1 rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${items.length ? (n / items.length) * 100 : 0}%` }} />
      </div>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i}>
            <button type="button" onClick={() => setDone((p) => p.map((x, j) => (j === i ? !x : x)))} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-secondary/50">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${done[i] ? "border-primary bg-primary text-primary-foreground" : "border-primary/40"}`}>
                {done[i] && <Check className="h-3.5 w-3.5" />}
              </span>
              <span>
                <span className={`block text-sm ${done[i] ? "text-muted-foreground line-through" : "text-foreground"}`}>{it.title}</span>
                {it.detail && <span className="block text-xs text-muted-foreground">{it.detail}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

function List({ label, items }: { label: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-3">
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
      <ul className="mt-1.5 space-y-1">
        {items.slice(0, 6).map((p, i) => (
          <li key={i} className="flex gap-2 text-sm text-foreground/90"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />{p}</li>
        ))}
      </ul>
    </div>
  );
}

function Brief({ b }: { b: Extract<LuxBlock, { type: "brief" }> }) {
  const c = Math.max(0, Math.min(100, Number(b.confidence) || 0));
  return (
    <Shell eyebrow={b.lenses?.length ? `Fleet dossier · ${b.lenses.join(" · ")}` : "Executive brief"} title={b.title}>
      <p className="rounded-xl border border-primary/20 bg-primary/5 p-3 font-serif text-[15px] leading-relaxed text-foreground">{b.verdict}</p>
      {c > 0 && (
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
          Confidence
          <div className="h-1 flex-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${c}%` }} /></div>
          <span className="text-primary">{c}%</span>
        </div>
      )}
      <List label="Key findings" items={b.points} />
      <List label="Risks" items={b.risks} />
      <List label="Next moves" items={b.next} />
    </Shell>
  );
}

export function LuxuryBlock({ block }: { block: LuxBlock }) {
  switch (block.type) {
    case "kpi": return <Kpi b={block} />;
    case "matrix": return <Matrix b={block} />;
    case "checklist": return <Checklist b={block} />;
    case "brief": return <Brief b={block} />;
  }
}
