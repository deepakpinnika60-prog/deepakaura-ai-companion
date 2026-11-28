import { useMemo, useState, type ReactNode } from "react";
import { Check, X, Sparkles } from "lucide-react";
import { FileBlockView, FILE_TYPES, type FileBlock } from "./FileWidgets";
import { LuxuryBlock, LUX_TYPES, type LuxBlock } from "./LuxuryWidgets";

/**
 * AURA Intelligent UI — renders ```aura-ui JSON blocks the model emits
 * inside a reply as interactive components (tabs, cards, table, steps,
 * bars, quiz, calculator). Anything invalid falls back to nothing, so a
 * bad block never breaks the chat.
 */

type Block =
  | { type: "tabs"; title?: string; tabs: { label: string; body: string }[] }
  | { type: "cards"; title?: string; items: { title: string; body: string; tag?: string }[] }
  | { type: "table"; title?: string; columns: string[]; rows: (string | number)[][] }
  | { type: "steps"; title?: string; items: { title: string; body?: string }[] }
  | { type: "bars"; title?: string; unit?: string; items: { label: string; value: number }[] }
  | { type: "quiz"; title?: string; questions: { q: string; options: string[]; answer: number; explain?: string }[] }
  | {
      type: "calculator";
      title?: string;
      inputs: { key: string; label: string; min: number; max: number; step?: number; value: number }[];
      formula: string;
      outputLabel?: string;
      unit?: string;
    }
  | { type: "compare"; title?: string; items: { name: string; tag?: string; points: string[]; verdict?: string }[] }
  | { type: "flow"; title?: string; nodes: { label: string; detail?: string }[] }
  | { type: "timeline"; title?: string; events: { when: string; title: string; body?: string }[] }
  | { type: "line"; title?: string; unit?: string; points: { label: string; value: number }[] }
  | { type: "image"; title?: string; query: string; caption?: string }
  | { type: "gallery"; images: { query: string; caption?: string }[] }
  | { type: "visualsteps"; title?: string; items: { title: string; emoji?: string; body: string; sub?: string; image?: string }[] }
  | { type: "processflow"; title?: string; items: { title: string; sub?: string }[] }
  | {
      type: "equation";
      title?: string;
      left?: string;
      condition?: string;
      right?: string;
      formula?: string;
      formulaCondition?: string;
    }
  | LuxBlock
  | FileBlock;

const KNOWN = new Set([
  "tabs", "cards", "table", "steps", "bars", "quiz", "calculator", "compare",
  "flow", "timeline", "line", "image", "gallery", "visualsteps", "equation", "processflow", ...LUX_TYPES, ...FILE_TYPES,
]);

// Accept ```aura-ui, and also ```json / ```aura when the JSON is one of our views
// (models sometimes mislabel the fence — that leaked raw JSON into chat before).
const FENCE = /```(aura-ui|aura|json)\s*\n([\s\S]*?)```/g;

export type Part = { kind: "md"; text: string } | { kind: "ui"; block: Block } | { kind: "pending" };

const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋" };
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻" };

/** Turn simple inline LaTeX ($CO_2$, $x^2$, \rightarrow) into readable Unicode. */
export function cleanMath(text: string): string {
  return text.replace(/\$\$?([^$\n]{1,80})\$\$?/g, (_, inner: string) =>
    inner
      .replace(/\\(?:text|mathrm)\{([^}]*)\}/g, "$1")
      .replace(/\\xrightarrow\{([^}]*)\}/g, " →($1) ")
      .replace(/\\(?:rightarrow|to|longrightarrow)/g, "→")
      .replace(/\\times/g, "×")
      .replace(/_\{([^}]*)\}|_(\S)/g, (_m, a, b) => [...(a ?? b)].map((c) => SUB[c] ?? c).join(""))
      .replace(/\^\{([^}]*)\}|\^(\S)/g, (_m, a, b) => [...(a ?? b)].map((c) => SUP[c] ?? c).join(""))
      .replace(/[{}\\]/g, "")
      .trim(),
  );
}

export function splitIntelligent(text: string): Part[] {
  const parts: Part[] = [];
  const md = (t: string) => t && parts.push({ kind: "md", text: cleanMath(t) });
  let last = 0;
  for (const m of text.matchAll(FENCE)) {
    let b: { type?: unknown } | null = null;
    try {
      b = JSON.parse(m[2]);
    } catch {
      b = null;
    }
    const ok = b && typeof b.type === "string" && KNOWN.has(b.type);
    if (!ok && m[1] === "json") continue; // a real JSON code sample — leave it as markdown
    if (m.index! > last) md(text.slice(last, m.index));
    if (ok) parts.push({ kind: "ui", block: b as Block });
    last = m.index! + m[0].length;
  }
  let rest = text.slice(last);
  const open = rest.search(/```(aura-ui|aura)\b|```json\s*\n\s*\{\s*"type"/);
  if (open >= 0) {
    if (open > 0) md(rest.slice(0, open));
    parts.push({ kind: "pending" });
    rest = "";
  }
  md(rest);
  return parts;
}

export function hasIntelligent(text: string) {
  return /```(aura-ui|aura)\b|```json\s*\n\s*\{\s*"type"/.test(text) || /\$[^$\n]{1,80}\$/.test(text);
}

const imgSrc = (q: string, w: number, h: number) => `/api/public/img?q=${encodeURIComponent(q)}&w=${w}&h=${h}`;

function SafeImg({ q, w, h, className, alt, emoji }: { q: string; w: number; h: number; className: string; alt?: string; emoji?: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (failed)
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-primary/15 via-accent/40 to-muted p-2 text-center`}>
        <span className="text-3xl">{emoji || "✨"}</span>
        <span className="line-clamp-2 text-xs font-semibold text-foreground/80">{q}</span>
      </div>
    );
  return (
    <img
      src={imgSrc(q, w, h)}
      alt={alt ?? q}
      loading="lazy"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} ${className.includes("object-contain") ? "" : "object-cover"} ${loaded ? "bg-background" : "animate-pulse bg-muted"}`}
    />
  );
}

function Gallery({ b }: { b: Extract<Block, { type: "gallery" }> }) {
  const imgs = (b.images ?? []).filter((i) => i?.query);
  const [open, setOpen] = useState<number | null>(null);
  if (!imgs.length) return null;
  const [a, ...others] = imgs;
  void others;
  const side: typeof imgs = []; // one focused picture, ChatGPT-style
  return (
    <>
      <div className="my-3 grid h-56 grid-cols-[1.5fr_1fr] gap-1 overflow-hidden rounded-3xl sm:h-72">
        <button type="button" onClick={() => setOpen(0)} className={side.length ? "h-full" : "col-span-2 h-full"}>
          <SafeImg q={a.query} w={768} h={640} alt={a.caption} className="h-full w-full" />
        </button>
        {side.length > 0 && (
          <div className="grid h-full gap-1" style={{ gridTemplateRows: `repeat(${side.length}, 1fr)` }}>
            {side.map((im, i) => (
              <button key={i} type="button" onClick={() => setOpen(i + 1)} className="relative h-full min-h-0">
                <SafeImg q={im.query} w={512} h={384} alt={im.caption} className="h-full w-full" />
                {i === side.length - 1 && imgs.length > 1 && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-background/70 px-2 py-0.5 text-xs font-semibold text-foreground backdrop-blur">
                    🖼 {imgs.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {open !== null && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background/95 p-4" onClick={() => setOpen(null)}>
          <button type="button" className="ml-auto rounded-full bg-secondary p-2" aria-label="Close"><X className="h-5 w-5" /></button>
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <SafeImg q={imgs[open].query} w={1024} h={768} alt={imgs[open].caption} className="max-h-[70vh] w-full rounded-2xl" />
            {imgs[open].caption && <div className="text-sm text-muted-foreground">{imgs[open].caption}</div>}
            <div className="flex gap-2">
              {imgs.map((_, i) => (
                <button key={i} type="button" onClick={(e) => { e.stopPropagation(); setOpen(i); }} className={`h-2 w-2 rounded-full ${i === open ? "bg-foreground" : "bg-muted-foreground/40"}`} aria-label={`Image ${i + 1}`} />
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function VisualSteps({ b }: { b: Extract<Block, { type: "visualsteps" }> }) {
  const items = (b.items ?? []).filter((i) => i?.title);
  if (!items.length) return null;
  return (
    <div className="my-3">
      {b.title && <h3 className="mb-3 text-xl font-bold">{b.title}</h3>}
      <div className="divide-y divide-border">
        {items.map((it, i) => (
          <div key={i} className="flex gap-4 py-4 first:pt-0">
            {it.image ? (
              <SafeImg q={it.image} emoji={it.emoji} w={400} h={400} alt={it.title} className="h-28 w-28 shrink-0 rounded-2xl bg-muted/40 object-contain p-1.5 sm:h-32 sm:w-32" />
            ) : (
              <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 via-accent/40 to-muted text-5xl sm:h-32 sm:w-32">
                {it.emoji || "✨"}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-lg font-bold leading-snug">{i + 1}. {it.title}</div>
              <div className="mt-1 text-[15px] leading-relaxed text-foreground/90">{cleanMath(it.body ?? "")}</div>
              {it.sub && <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{it.sub}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProcessFlow({ b }: { b: Extract<Block, { type: "processflow" }> }) {
  const items = (b.items ?? []).filter((i) => i?.title);
  if (!items.length) return null;
  return (
    <div className="my-3 rounded-3xl border border-border p-3">
      {b.title && <h3 className="mb-3 px-1 text-lg font-bold">{b.title}</h3>}
      {items.map((it, i) => (
        <div key={i}>
          {i > 0 && <div className="py-1.5 text-center text-lg text-muted-foreground">↓</div>}
          <div className={`rounded-2xl border border-border px-4 py-3.5 text-center ${i === 0 ? "bg-secondary" : "bg-card"}`}>
            <div className="text-base font-bold">{i + 1}. {it.title.replace(/^\s*\d+[.)]\s*/, "")}</div>
            {it.sub && <div className="mt-0.5 text-sm text-muted-foreground">{it.sub}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** "6CO2 + 6H2O" → digits after a letter or ")" become subscripts. */
function Chem({ s }: { s: string }) {
  const out: ReactNode[] = [];
  const re = /([A-Za-z)\]])(\d+)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    out.push(s.slice(last, m.index! + 1));
    out.push(<sub key={m.index}>{m[2]}</sub>);
    last = m.index! + m[0].length;
  }
  out.push(s.slice(last));
  return <>{out}</>;
}

function Equation({ b }: { b: Extract<Block, { type: "equation" }> }) {
  if (!b.formula && !b.left) return null;
  const [fl, fr] = (b.formula ?? "").split(/\s*(?:->|→|=>)\s*/);
  return (
    <div className="my-3">
      {b.title && <h3 className="mb-3 text-xl font-bold">{b.title}</h3>}
      <div className="rounded-3xl border border-border bg-card px-4 py-5 text-center text-card-foreground">
        {b.left && (
          <div className="pb-4">
            <div className="text-xl font-bold sm:text-2xl">{b.left}</div>
            {b.condition && <div className="mt-1 text-sm text-muted-foreground">{b.condition}</div>}
            <div className="my-1 text-lg">↓</div>
            <div className="text-xl font-bold sm:text-2xl">{b.right}</div>
          </div>
        )}
        {b.formula && (
          <div className={`overflow-x-auto font-serif text-lg italic sm:text-xl ${b.left ? "border-t border-border pt-4" : ""}`}>
            {fr !== undefined ? (
              <span className="inline-flex items-end gap-2 whitespace-nowrap">
                <Chem s={fl} />
                <span className="inline-flex flex-col items-center not-italic leading-none">
                  {b.formulaCondition && <span className="text-xs">{b.formulaCondition}</span>}
                  <span>→</span>
                </span>
                <Chem s={fr} />
              </span>
            ) : (
              <Chem s={b.formula} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const Frame = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="my-3 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
    {title && <div className="border-b border-border px-4 py-2.5 text-sm font-semibold">{title}</div>}
    <div className="p-4">{children}</div>
  </div>
);

function Tabs({ b }: { b: Extract<Block, { type: "tabs" }> }) {
  const [i, setI] = useState(0);
  const tabs = b.tabs ?? [];
  return (
    <Frame title={b.title}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {tabs.map((t, k) => (
          <button
            key={k}
            onClick={() => setI(k)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${k === i ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{tabs[i]?.body}</p>
    </Frame>
  );
}

function Cards({ b }: { b: Extract<Block, { type: "cards" }> }) {
  return (
    <Frame title={b.title}>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {(b.items ?? []).map((c, k) => (
          <div key={k} className="rounded-xl border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">{c.title}</div>
              {c.tag && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">{c.tag}</span>}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{c.body}</p>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Table({ b }: { b: Extract<Block, { type: "table" }> }) {
  const [sort, setSort] = useState<{ c: number; d: 1 | -1 } | null>(null);
  const rows = useMemo(() => {
    const r = [...(b.rows ?? [])];
    if (sort) r.sort((x, y) => (x[sort.c] > y[sort.c] ? 1 : x[sort.c] < y[sort.c] ? -1 : 0) * sort.d);
    return r;
  }, [b.rows, sort]);
  return (
    <Frame title={b.title}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              {(b.columns ?? []).map((c, k) => (
                <th
                  key={k}
                  onClick={() => setSort((s) => ({ c: k, d: s?.c === k && s.d === 1 ? -1 : 1 }))}
                  className="cursor-pointer select-none px-2 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  {c} {sort?.c === k ? (sort.d === 1 ? "↑" : "↓") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => (
              <tr key={k} className="border-b border-border/50 last:border-0">
                {r.map((v, j) => <td key={j} className="px-2 py-2">{String(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

function Steps({ b }: { b: Extract<Block, { type: "steps" }> }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  return (
    <Frame title={b.title}>
      <ol className="space-y-2">
        {(b.items ?? []).map((s, k) => (
          <li key={k}>
            <button
              onClick={() => setDone((d) => { const n = new Set(d); n.has(k) ? n.delete(k) : n.add(k); return n; })}
              className="flex w-full gap-3 text-left"
            >
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done.has(k) ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>
                {done.has(k) ? <Check className="h-3.5 w-3.5" /> : k + 1}
              </span>
              <span>
                <span className={`block text-sm font-medium ${done.has(k) ? "line-through opacity-60" : ""}`}>{s.title}</span>
                {s.body && <span className="block text-xs text-muted-foreground">{s.body}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function Bars({ b }: { b: Extract<Block, { type: "bars" }> }) {
  const items = (b.items ?? []).filter((x) => Number.isFinite(x.value));
  const max = Math.max(1, ...items.map((x) => Math.abs(x.value)));
  return (
    <Frame title={b.title}>
      <div className="space-y-2">
        {items.map((x, k) => (
          <div key={k}>
            <div className="mb-0.5 flex justify-between text-xs"><span>{x.label}</span><span className="text-muted-foreground">{x.value}{b.unit ?? ""}</span></div>
            <div className="h-2 rounded-full bg-secondary"><div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${(Math.abs(x.value) / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Quiz({ b }: { b: Extract<Block, { type: "quiz" }> }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const qs = b.questions ?? [];
  const score = qs.filter((q, i) => picked[i] === q.answer).length;
  return (
    <Frame title={b.title ?? "Quick quiz"}>
      <div className="space-y-4">
        {qs.map((q, i) => (
          <div key={i}>
            <div className="mb-2 text-sm font-medium">{i + 1}. {q.q}</div>
            <div className="grid gap-1.5">
              {q.options.map((o, j) => {
                const chosen = picked[i] === j;
                const show = picked[i] !== undefined;
                const right = j === q.answer;
                return (
                  <button
                    key={j}
                    disabled={show}
                    onClick={() => setPicked((p) => ({ ...p, [i]: j }))}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition ${show && right ? "border-primary bg-primary/10" : chosen ? "border-destructive bg-destructive/10" : "border-border hover:bg-accent"}`}
                  >
                    {o}
                    {show && right && <Check className="h-4 w-4" />}
                    {chosen && !right && <X className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
            {picked[i] !== undefined && q.explain && <p className="mt-1.5 text-xs text-muted-foreground">{q.explain}</p>}
          </div>
        ))}
        {Object.keys(picked).length === qs.length && qs.length > 0 && (
          <div className="text-sm font-semibold">Score: {score} / {qs.length}</div>
        )}
      </div>
    </Frame>
  );
}

const MATH_FNS = new Set(["min", "max", "pow", "sqrt", "round", "floor", "ceil", "abs", "log", "exp", "PI"]);

/** Safe arithmetic: only numbers, operators, parentheses, input keys and Math.* whitelist. */
export function evalFormula(formula: string, vars: Record<string, number>): number | null {
  if (!/^[\w\s+\-*/%().,^]*$/.test(formula)) return null;
  const ids = formula.replace(/Math\.(\w+)/g, (_, f) => (MATH_FNS.has(f) ? "" : "§")).match(/[A-Za-z_]\w*|§/g) ?? [];
  if (ids.some((id) => !(id in vars))) return null;
  try {
    const keys = Object.keys(vars);
    // eslint-disable-next-line no-new-func
    const fn = new Function(...keys, `"use strict"; return (${formula.replace(/\^/g, "**")});`);
    const v = Number(fn(...keys.map((k) => vars[k])));
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function Calculator({ b }: { b: Extract<Block, { type: "calculator" }> }) {
  const [vals, setVals] = useState<Record<string, number>>(() => Object.fromEntries((b.inputs ?? []).map((i) => [i.key, i.value])));
  const out = evalFormula(b.formula ?? "", vals);
  return (
    <Frame title={b.title}>
      <div className="space-y-3">
        {(b.inputs ?? []).map((i) => (
          <label key={i.key} className="block">
            <div className="mb-1 flex justify-between text-xs"><span>{i.label}</span><span className="font-semibold">{vals[i.key]?.toLocaleString()}</span></div>
            <input
              type="range"
              min={i.min}
              max={i.max}
              step={i.step ?? 1}
              value={vals[i.key]}
              onChange={(e) => setVals((v) => ({ ...v, [i.key]: Number(e.target.value) }))}
              className="w-full accent-[hsl(var(--primary))]"
            />
          </label>
        ))}
        <div className="rounded-xl bg-secondary px-4 py-3">
          <div className="text-xs text-muted-foreground">{b.outputLabel ?? "Result"}</div>
          <div className="text-xl font-semibold">
            {out === null ? "—" : `${out.toLocaleString(undefined, { maximumFractionDigits: 2 })}${b.unit ? ` ${b.unit}` : ""}`}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function Compare({ b }: { b: Extract<Block, { type: "compare" }> }) {
  const items = (b.items ?? []).slice(0, 4);
  return (
    <Frame title={b.title}>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(160px, 1fr))` }}>
        {items.map((it, k) => (
          <div key={k} className="flex flex-col rounded-xl border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold">{it.name}</div>
              {it.tag && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">{it.tag}</span>}
            </div>
            <ul className="mt-2 flex-1 space-y-1.5 text-sm text-muted-foreground">
              {(it.points ?? []).map((p, j) => (
                <li key={j} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />{p}</li>
              ))}
            </ul>
            {it.verdict && <div className="mt-3 rounded-lg bg-secondary px-2.5 py-1.5 text-xs">{it.verdict}</div>}
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Flow({ b }: { b: Extract<Block, { type: "flow" }> }) {
  const [sel, setSel] = useState<number | null>(0);
  const nodes = (b.nodes ?? []).slice(0, 10);
  return (
    <Frame title={b.title}>
      <div className="flex flex-col items-stretch">
        {nodes.map((n, k) => (
          <div key={k} className="flex flex-col items-center">
            <button
              onClick={() => setSel(sel === k ? null : k)}
              className={`w-full max-w-sm rounded-xl border px-4 py-2.5 text-center text-sm font-medium transition ${sel === k ? "border-primary bg-primary/10" : "border-border bg-background hover:border-primary/50"}`}
            >
              <span className="mr-2 text-xs text-muted-foreground">{k + 1}</span>{n.label}
              {sel === k && n.detail && <div className="mt-1.5 text-left text-xs font-normal text-muted-foreground">{n.detail}</div>}
            </button>
            {k < nodes.length - 1 && <div className="h-5 w-px bg-border" />}
          </div>
        ))}
      </div>
      <div className="mt-2 text-center text-[11px] text-muted-foreground">Tap a step to see details</div>
    </Frame>
  );
}

function Timeline({ b }: { b: Extract<Block, { type: "timeline" }> }) {
  return (
    <Frame title={b.title}>
      <ol className="relative ml-2 border-l border-border">
        {(b.events ?? []).map((e, k) => (
          <li key={k} className="mb-4 ml-4 last:mb-0">
            <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-background bg-primary" />
            <div className="text-xs font-semibold text-primary">{e.when}</div>
            <div className="text-sm font-medium">{e.title}</div>
            {e.body && <div className="text-sm text-muted-foreground">{e.body}</div>}
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function Line({ b }: { b: Extract<Block, { type: "line" }> }) {
  const pts = (b.points ?? []).filter((p) => Number.isFinite(p.value));
  const [hi, setHi] = useState<number | null>(null);
  if (pts.length < 2) return null;
  const W = 320, H = 140, P = 16;
  const vs = pts.map((p) => p.value);
  const mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
  const xy = pts.map((p, i) => [P + (i * (W - 2 * P)) / (pts.length - 1), H - P - ((p.value - mn) / rg) * (H - 2 * P)]);
  const shown = hi ?? pts.length - 1;
  return (
    <Frame title={b.title}>
      <div className="mb-1 text-sm"><span className="text-muted-foreground">{pts[shown].label}: </span><span className="font-semibold">{pts[shown].value.toLocaleString()}{b.unit ? ` ${b.unit}` : ""}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setHi(null)}>
        <polyline fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinejoin="round" points={xy.map((c) => c.join(",")).join(" ")} />
        {xy.map(([x, y], i) => (
          <g key={i} onMouseEnter={() => setHi(i)} onClick={() => setHi(i)} className="cursor-pointer">
            <rect x={x - 12} y={0} width={24} height={H} fill="transparent" />
            <circle cx={x} cy={y} r={i === shown ? 5 : 3} fill="hsl(var(--primary))" />
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-muted-foreground"><span>{pts[0].label}</span><span>{pts[pts.length - 1].label}</span></div>
    </Frame>
  );
}

function Img({ b }: { b: Extract<Block, { type: "image" }> }) {
  const [failed, setFailed] = useState(false);
  if (!b.query || failed) return null;
  return (
    <Frame title={b.title}>
      <img
        src={`/api/public/img?q=${encodeURIComponent(b.query)}&w=768&h=432`}
        alt={b.caption ?? b.query}
        loading="lazy"
        onError={() => setFailed(true)}
        className="aspect-video w-full rounded-xl bg-secondary object-cover"
      />
      {b.caption && <div className="mt-2 text-xs text-muted-foreground">{b.caption}</div>}
    </Frame>
  );
}

export function IntelligentBlock({ block }: { block: Block }) {
  switch (block.type) {
    case "tabs": return <Tabs b={block} />;
    case "cards": return <Cards b={block} />;
    case "table": return <Table b={block} />;
    case "steps": return <Steps b={block} />;
    case "bars": return <Bars b={block} />;
    case "quiz": return <Quiz b={block} />;
    case "calculator": return <Calculator b={block} />;
    case "compare": return <Compare b={block} />;
    case "kpi": case "matrix": case "checklist": case "brief": return <LuxuryBlock block={block} />;
    case "flow": return <Flow b={block} />;
    case "timeline": return <Timeline b={block} />;
    case "line": return <Line b={block} />;
    case "image": return <Img b={block} />;
    case "gallery": return <Gallery b={block} />;
    case "visualsteps": return <VisualSteps b={block} />;
    case "processflow": return <ProcessFlow b={block} />;
    case "equation": return <Equation b={block} />;
    case "pdf": case "docx": case "pptx": case "xlsx": case "file": case "chart": case "audio": case "video": case "model3d":
      return <FileBlockView block={block} />;
    default: return null;
  }
}

export function IntelligentPending() {
  return (
    <div className="my-3 flex items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
      <Sparkles className="h-4 w-4 animate-pulse" /> Building interactive view…
    </div>
  );
}
