import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Copy, Download, Maximize2, X, FileText, FileSpreadsheet, Presentation, Play, Pause, Music, Film, Loader2, ChevronLeft, ChevronRight, Box } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";
import {
  buildDocx, buildPdf, buildPptx, slideImageUrl, buildXlsx, downloadBlob, evalSheet, renderWav, safeName, scheduleMelody,
  type DocSpec, type Note, type SheetSpec, type Slide,
} from "@/lib/officeGen";
import type { Shape3D } from "./Viewer3D";

const Viewer3D = lazy(() => import("./Viewer3D"));

export type FileBlock =
  | ({ type: "pdf" | "docx" } & DocSpec)
  | { type: "pptx"; title: string; theme?: string; slides: Slide[] }
  | { type: "xlsx"; title: string; sheets: SheetSpec[] }
  | { type: "file"; filename: string; content: string }
  | { type: "chart"; title?: string; kind?: "bar" | "line" | "area" | "pie" | "radar"; data: Record<string, string | number>[]; xKey?: string; series?: string[] }
  | { type: "audio"; title?: string; bpm?: number; wave?: OscillatorType; notes: Note[] }
  | { type: "video"; title?: string; seconds?: number; scenes: { text: string; sub?: string; emoji?: string }[] }
  | ({ type: "model3d"; title?: string } & Shape3D);

export const FILE_TYPES = ["pdf", "docx", "pptx", "xlsx", "file", "chart", "audio", "video", "model3d"];

const PALETTE = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#3b82f6", "#8b5cf6", "#ef4444"];

const ACCENT: Record<string, string> = {
  PDF: "#ef4444", Word: "#2563eb", PowerPoint: "#ea580c", Excel: "#B5652E", Chart: "#8b5cf6",
  Music: "#ec4899", Video: "#0ea5e9", "3D": "#14b8a6", File: "#64748b",
};

function Shell({ icon, label, title, meta, children, onDownload, busy, dlLabel, kind = "File", expandable = true }: {
  icon: React.ReactNode; label: string; title: string; meta?: string; children?: React.ReactNode;
  onDownload?: () => void; busy?: boolean; dlLabel?: string; kind?: string; expandable?: boolean;
}) {
  const [full, setFull] = useState(false);
  const accent = ACCENT[kind] ?? ACCENT.File;
  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [full]);
  return (
    <div
      data-full={full || undefined}
      className={full
        ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-background text-foreground animate-in fade-in"
        : "group/file my-3 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm transition hover:shadow-md animate-in fade-in slide-in-from-bottom-2 duration-500"}
    >
      <div className="relative flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(90deg, ${accent}1f, transparent 70%)` }}>
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm" style={{ background: accent, color: "#fff" }}>
          {icon}
          {dlLabel?.startsWith(".") && (
            <span className="absolute -bottom-1.5 -right-1.5 rounded-md border border-border bg-background px-1 text-[9px] font-bold uppercase leading-4 text-foreground">{dlLabel.slice(1)}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold leading-tight">{title}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{label}{meta ? ` · ${meta}` : ""}</div>
        </div>
        {expandable && (
          <button type="button" onClick={() => setFull((f) => !f)} aria-label={full ? "Close full screen" : "Open full screen"}
            className="shrink-0 rounded-full border border-border bg-background/80 p-1.5 text-muted-foreground transition hover:text-foreground">
            {full ? <X className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        )}
        {onDownload && (
          <button
            type="button"
            onClick={onDownload}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90 active:scale-95 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {dlLabel ?? "Download"}
          </button>
        )}
      </div>
      <div className={full ? "min-h-0 flex-1 overflow-auto [&_.fw-box]:max-h-none [&_.fw-tall]:h-[70vh]" : ""}>{children}</div>
    </div>
  );
}

const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/[,₹$€£\s]/g, "");
  return s !== "" && /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const SLIDE_EMOJI = ["✨", "🚀", "💡", "📌", "🎯", "📈", "🧠", "🌍", "⚡", "🔍", "🏆", "🧩"];

function useBuild() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<Blob>, name: string) => {
    setBusy(true);
    setErr(null);
    try {
      downloadBlob(await fn(), name);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create the file");
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run };
}

/* -------- PDF / DOCX -------- */
function DocWidget({ b }: { b: Extract<FileBlock, { type: "pdf" | "docx" }> }) {
  const { busy, err, run } = useBuild();
  const sections = b.sections ?? [];
  const isPdf = b.type === "pdf";
  const words = sections.reduce((n, s) => n + `${s.heading ?? ""} ${s.body ?? ""} ${(s.bullets ?? []).join(" ")}`.split(/\s+/).filter(Boolean).length, 0);
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const jump = (i: number) => { setActive(i); refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  return (
    <Shell
      kind={isPdf ? "PDF" : "Word"}
      icon={<FileText className="h-5 w-5" />}
      label={isPdf ? "PDF document" : "Word document"}
      title={b.title || "Document"}
      meta={`${sections.length} sections · ~${Math.max(1, Math.round(words / 200))} min read`}
      busy={busy}
      dlLabel={isPdf ? ".pdf" : ".docx"}
      onDownload={() => run(() => (isPdf ? buildPdf(b) : buildDocx(b)), safeName(b.title, isPdf ? "pdf" : "docx"))}
    >
      {sections.length > 2 && (
        <div className="flex gap-1.5 overflow-x-auto border-y border-border bg-muted/30 px-3 py-2 [scrollbar-width:none]">
          {sections.map((s, i) => s.heading && (
            <button type="button" key={i} onClick={() => jump(i)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs transition ${active === i ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground"}`}>
              {s.heading}
            </button>
          ))}
        </div>
      )}
      <div className="fw-box max-h-[26rem] overflow-y-auto bg-muted/40 p-3 sm:p-5">
        <div className="mx-auto max-w-2xl rounded-md bg-background px-6 py-8 text-sm shadow-lg ring-1 ring-border sm:px-10">
          <div className="text-2xl font-bold tracking-tight">{b.title}</div>
          {b.subtitle && <div className="mt-1 text-sm text-muted-foreground">{b.subtitle}</div>}
          <div className="mt-4 h-1 w-14 rounded-full" style={{ background: ACCENT[isPdf ? "PDF" : "Word"] }} />
          {sections.map((s, i) => (
            <div key={i} ref={(el) => { refs.current[i] = el; }} className="mt-6 scroll-mt-3">
              {s.heading && <div className="text-base font-semibold">{s.heading}</div>}
              {s.body && <p className="mt-1.5 whitespace-pre-line leading-relaxed text-muted-foreground">{s.body}</p>}
              {!!s.bullets?.length && (
                <ul className="mt-2 space-y-1.5">{s.bullets.map((x, j) => (
                  <li key={j} className="flex gap-2 leading-relaxed text-muted-foreground"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{x}</li>
                ))}</ul>
              )}
              {!!s.table?.columns?.length && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-border">
                  <table className="w-full border-collapse text-xs">
                    <thead><tr>{s.table.columns.map((c, j) => <th key={j} className="bg-muted px-3 py-2 text-left font-semibold">{c}</th>)}</tr></thead>
                    <tbody>{s.table.rows.map((r, j) => <tr key={j} className="border-t border-border even:bg-muted/30">{s.table!.columns.map((_, k) => <td key={k} className="px-3 py-2">{r[k]}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
          <div className="mt-10 border-t border-border pt-2 text-center text-[10px] text-muted-foreground">Page 1 · Made with AURA</div>
        </div>
      </div>
      {err && <div className="px-4 py-2 text-xs text-destructive">{err}</div>}
    </Shell>
  );
}

/* -------- PPTX -------- */
function SlideFace({ s, i, total, deckTitle, small }: { s: Slide; i: number; total: number; deckTitle: string; small?: boolean }) {
  const C = { bg: "#16181C", card: "#22252B", ink: "#F4EFE8", mute: "#A39C92", acc: "#C8814A" };
  const serif = { fontFamily: "Georgia, 'Times New Roman', serif" };
  if (i === 0) {
    return (
      <div className="relative flex h-full overflow-hidden" style={{ background: C.bg, color: C.ink }}>
        <div className="flex w-[62%] flex-col justify-center px-[6%]">
          {!small && <div className="text-[10px] font-bold tracking-[0.2em] sm:text-xs" style={{ color: C.acc }}>PRESENTATION</div>}
          <div className={small ? "text-[7px] font-bold leading-tight" : "mt-2 text-xl font-bold leading-tight sm:text-4xl"} style={serif}>{s.title}</div>
          {!small && <div className="mt-4 text-[10px] sm:text-sm" style={{ color: C.mute }}>{total - 1} slides · Crafted by AURA</div>}
        </div>
        <div className="relative w-[38%]" style={{ background: C.acc }}>
          <img src={slideImageUrl(s.image || s.title, 640, 900)} alt="" loading="lazy" className="absolute inset-y-0 right-0 left-[2.5%] h-full w-[97.5%] object-cover animate-in fade-in duration-700" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        </div>
      </div>
    );
  }
  const lay = s.layout ?? (s.stats?.length ? "stats" : s.left ? "split" : s.quote ? "quote" : "bullets");
  const bl = s.bullets ?? [];
  const t = small ? "text-[4px]" : "text-[10px] sm:text-sm";
  const photo = s.image && lay !== "quote" && lay !== "stats" && lay !== "split" ? s.image : "";
  return (
    <div className="relative flex h-full overflow-hidden" style={{ background: C.bg, color: C.ink }}>
      <div className="w-[1%] shrink-0" style={{ background: C.acc }} />
      <div className="flex min-w-0 flex-1 flex-col px-[5.5%] py-[5%]">
        {lay === "quote" ? (
          <div className="flex flex-1 flex-col justify-center">
            <div className={small ? "text-[6px]" : "text-base leading-snug sm:text-3xl"} style={serif}>“{s.quote || s.title}”</div>
            {s.quote && !small && <div className="mt-3 text-xs font-bold" style={{ color: C.acc }}>{s.title}</div>}
          </div>
        ) : (<>
          {!small && <div className="text-[9px] font-bold tracking-[0.2em] sm:text-xs" style={{ color: C.acc }}>{(s.kicker || String(i).padStart(2, "0")).toUpperCase()}</div>}
          <div className={small ? "truncate text-[6px] font-bold" : "mt-1 text-base font-bold leading-tight sm:text-3xl"} style={serif}>{s.title}</div>
          <div className="mt-[4%] min-h-0 flex-1">
            {lay === "stats" && (
              <div className="grid h-[80%] gap-[2%]" style={{ gridTemplateColumns: `repeat(${Math.max(1, (s.stats ?? []).length)}, 1fr)` }}>
                {(s.stats ?? []).slice(0, 4).map((k, j) => (
                  <div key={j} className="overflow-hidden rounded-lg border-t-2 p-[8%]" style={{ background: C.card, borderColor: C.acc }}>
                    <div className={small ? "text-[7px] font-bold" : "text-xl font-bold sm:text-5xl"} style={{ ...serif, color: C.acc }}>{k.value}</div>
                    {!small && <div className="mt-2 text-[10px] sm:text-sm">{k.label}</div>}
                  </div>
                ))}
              </div>
            )}
            {lay === "split" && (
              <div className="grid h-full grid-cols-2 gap-[2%]">
                {[s.left, s.right].map((c, j) => c && (
                  <div key={j} className="overflow-hidden rounded-lg p-[6%]" style={{ background: j ? C.acc : C.card, color: j ? C.bg : C.ink }}>
                    <div className={small ? "text-[5px] font-bold" : "text-sm font-bold sm:text-xl"} style={serif}>{c.title}</div>
                    {!small && <ul className="mt-2 space-y-1">{c.bullets.map((x, n) => <li key={n} className={t}>— {x}</li>)}</ul>}
                  </div>
                ))}
              </div>
            )}
            {lay === "timeline" && (
              <div className="relative grid pt-[3%]" style={{ gridTemplateColumns: `repeat(${Math.max(1, bl.length)}, 1fr)` }}>
                <div className="absolute left-0 right-0 top-[calc(3%+0.6rem)] h-px" style={{ background: C.mute }} />
                {bl.slice(0, 5).map((x, j) => (
                  <div key={j} className="relative pr-2">
                    <div className={`flex items-center justify-center rounded-md font-bold ${small ? "h-1.5 w-1.5 text-[3px]" : "h-5 w-5 text-[10px] sm:h-7 sm:w-7"}`} style={{ background: C.acc, color: C.bg }}>{j + 1}</div>
                    {!small && <div className={`mt-2 ${t}`}>{x}</div>}
                  </div>
                ))}
              </div>
            )}
            {lay === "bullets" && (
              <div className={`grid gap-[2.5%] ${bl.length > 4 ? "grid-cols-2" : ""}`}>
                {bl.map((x, j) => (
                  <div key={j} className={`flex items-center gap-2 rounded-lg ${small ? "h-1.5" : "px-3 py-2"} animate-in fade-in slide-in-from-left-2`} style={{ background: C.card, animationDelay: `${j * 80}ms`, animationFillMode: "both" }}>
                    {!small && <><span className="text-sm font-bold sm:text-lg" style={{ ...serif, color: C.acc }}>{String(j + 1).padStart(2, "0")}</span><span className={t}>{x}</span></>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>)}
        {!small && <div className="flex justify-between text-[9px]" style={{ color: C.mute }}><span className="truncate">{deckTitle}</span><span>{i} / {total - 1}</span></div>}
      </div>
      {photo && <div className="relative w-[40%] shrink-0 overflow-hidden"><img src={slideImageUrl(photo, 640, 900)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-[4000ms] hover:scale-110 animate-in fade-in duration-700" onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }} /></div>}
    </div>
  );
}

function PptxWidget({ b }: { b: Extract<FileBlock, { type: "pptx" }> }) {
  const { busy, err, run } = useBuild();
  const slides = b.slides ?? [];
  const all: Slide[] = [{ title: b.title, bullets: [] }, ...slides];
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const go = (d: number) => setI((v) => Math.max(0, Math.min(all.length - 1, v + d)));
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setI((v) => (v + 1) % all.length), 3500);
    return () => clearInterval(t);
  }, [auto, all.length]);
  const touch = useRef(0);
  const s = all[Math.min(i, all.length - 1)];
  return (
    <Shell
      kind="PowerPoint"
      icon={<Presentation className="h-5 w-5" />}
      label="PowerPoint"
      title={b.title || "Presentation"}
      meta={`${slides.length} slides`}
      busy={busy}
      dlLabel=".pptx"
      onDownload={() => run(() => buildPptx(b.title, slides, b.theme), safeName(b.title, "pptx"))}
    >
      <div className="p-3" tabIndex={0} onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
        <div
          className="relative mx-auto aspect-video w-full max-w-5xl overflow-hidden rounded-xl border border-border shadow-md"
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}
        >
          <div key={i} className="h-full animate-in fade-in zoom-in-95 duration-300"><SlideFace s={s} i={i} total={all.length} deckTitle={b.title} /></div>
          <button type="button" aria-label="Previous slide" onClick={() => go(-1)} disabled={i === 0} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow backdrop-blur transition disabled:opacity-0"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" aria-label="Next slide" onClick={() => go(1)} disabled={i === all.length - 1} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow backdrop-blur transition disabled:opacity-0"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="mx-auto mt-2 flex max-w-5xl items-center gap-2">
          <button type="button" onClick={() => setAuto((a) => !a)} aria-label={auto ? "Stop slideshow" : "Play slideshow"} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            {auto ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
          </button>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {all.map((sl, j) => (
              <button type="button" key={j} aria-label={`Slide ${j + 1}`} onClick={() => setI(j)}
                className={`aspect-video w-20 shrink-0 overflow-hidden rounded-md border-2 transition ${j === i ? "border-primary" : "border-transparent opacity-60 hover:opacity-100"}`}>
                <SlideFace s={sl} i={j} total={all.length} deckTitle={b.title} small />
              </button>
            ))}
          </div>
        </div>
      </div>
      {err && <div className="px-4 py-2 text-xs text-destructive">{err}</div>}
    </Shell>
  );
}

/* -------- XLSX -------- */
function XlsxWidget({ b }: { b: Extract<FileBlock, { type: "xlsx" }> }) {
  const { busy, err, run } = useBuild();
  const sheets = (b.sheets ?? []).filter((s) => s?.columns?.length).map((s) => ({ ...s, rows: (s.rows ?? []).map((r) => r.map((c) => (typeof c === "string" && !c.startsWith("=") && num(c) !== null ? num(c)! : c))) }));
  const [tab, setTab] = useState(0);
  const [sort, setSort] = useState<{ c: number; dir: 1 | -1 } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<"table" | "chart">("table");
  const sh = sheets[Math.min(tab, sheets.length - 1)];
  const values = useMemo(() => (sh ? evalSheet(sh.columns, sh.rows) : []), [sh]);
  const order = useMemo(() => {
    const idx = values.map((_, i) => i);
    if (!sort) return idx;
    return idx.sort((a, z) => {
      const x = values[a][sort.c], y = values[z][sort.c];
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [values, sort]);
  if (!sh) return null;
  const col = (i: number) => String.fromCharCode(65 + (i % 26));
  const numCols = sh.columns.map((_, ci) => values.length > 0 && values.every((r) => typeof r[ci] === "number" || r[ci] === "" || r[ci] == null) && values.some((r) => typeof r[ci] === "number"));
  const stats = sh.columns.map((c, ci) => numCols[ci] ? { c, sum: values.reduce((a, r) => a + (typeof r[ci] === "number" ? (r[ci] as number) : 0), 0) } : null).filter(Boolean).slice(0, 3) as { c: string; sum: number }[];
  return (
    <Shell
      kind="Excel"
      icon={<FileSpreadsheet className="h-5 w-5" />}
      label="Excel workbook"
      title={b.title || "Spreadsheet"}
      meta={`${sheets.length} sheet${sheets.length > 1 ? "s" : ""} · ${values.length} rows`}
      busy={busy}
      dlLabel=".xlsx"
      onDownload={() => run(() => buildXlsx(sheets), safeName(b.title, "xlsx"))}
    >
      {stats.length > 0 && (
        <div className="grid grid-cols-2 gap-2 px-3 pt-3 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.c} className="rounded-xl border border-border bg-muted/30 px-3 py-2">
              <div className="truncate text-[11px] text-muted-foreground">Total {s.c}</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: ACCENT.Excel }}>{fmt(s.sum)}</div>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 px-3 pt-2 text-xs text-muted-foreground">
        <span className="rounded border border-border bg-background px-1.5 font-mono">{sel ?? "A1"}</span>
        <span className="truncate">Tap a column name to sort</span>
        {numCols.some(Boolean) && (
          <div className="ml-auto flex shrink-0 rounded-full border border-border p-0.5">
            {(["table", "chart"] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full px-2.5 py-0.5 text-[11px] capitalize ${view === v ? "bg-foreground text-background" : ""}`}>{v}</button>
            ))}
          </div>
        )}
      </div>
      {view === "chart" && numCols.some(Boolean) && (() => {
        const xi = sh.columns.findIndex((_, i) => !numCols[i]);
        const ys = sh.columns.map((c, i) => (numCols[i] ? c : null)).filter(Boolean).slice(0, 3) as string[];
        const data = values.filter((r) => !/^(grand )?total$/i.test(String(r[xi] ?? "").trim())).map((r, i) => {
          const o: Record<string, string | number> = { x: xi >= 0 ? String(r[xi] ?? "") : String(i + 1) };
          sh.columns.forEach((c, ci) => { if (numCols[ci]) o[c] = typeof r[ci] === "number" ? (r[ci] as number) : 0; });
          return o;
        });
        const pal = ["#C8814A", "#8A9A8C", "#D9B98F"];
        return (
          <div className="m-3 mt-1.5 h-64 rounded-lg border border-border p-2" aria-label="Spreadsheet chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 50% / 0.2)" />
                <XAxis dataKey="x" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={44} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                {ys.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
                {ys.map((y, i) => <Bar key={y} dataKey={y} fill={pal[i]} radius={[4, 4, 0, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      })()}
      <div className={`fw-box m-3 mt-1.5 max-h-80 ${view === "chart" ? "hidden" : ""} overflow-auto rounded-lg border border-border`}>
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr><th className="w-8 border-b border-r border-border bg-muted" />{sh.columns.map((_, i) => <th key={i} className="border-b border-r border-border bg-muted px-2 py-0.5 font-normal text-muted-foreground">{col(i)}</th>)}</tr>
            <tr>
              <td className="border-r border-border bg-muted text-center text-muted-foreground">1</td>
              {sh.columns.map((c, i) => (
                <th key={i} className="whitespace-nowrap border-r border-border px-2 py-1.5 text-left" style={{ background: ACCENT.Excel, color: "#fff" }}>
                  <button type="button" className="flex w-full items-center gap-1" onClick={() => setSort((s) => (s?.c === i ? (s.dir === 1 ? { c: i, dir: -1 } : null) : { c: i, dir: 1 }))}>
                    {c}<span className="opacity-80">{sort?.c === i ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map((ri, n) => {
              const r = values[ri];
              return (
                <tr key={ri} className="even:bg-muted/30 hover:bg-primary/5">
                  <td className="border-r border-t border-border bg-muted text-center text-muted-foreground">{n + 2}</td>
                  {r.map((v, ci) => {
                    const f = String(sh.rows[ri]?.[ci] ?? "").startsWith("=");
                    const id = `${col(ci)}${n + 2}`;
                    return (
                      <td key={ci} onClick={() => setSel(f ? `${id}  ${sh.rows[ri][ci]}` : id)} title={f ? String(sh.rows[ri][ci]) : undefined}
                        className={`cursor-cell whitespace-nowrap border-r border-t border-border px-2 py-1.5 ${typeof v === "number" ? "text-right tabular-nums" : ""} ${f ? "font-semibold text-primary" : ""} ${sel?.startsWith(id + " ") || sel === id ? "outline outline-2 -outline-offset-2 outline-primary" : ""}`}>
                        {typeof v === "number" ? fmt(v) : v}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sheets.length > 1 && (
        <div className="flex gap-1 border-t border-border bg-muted/40 px-2 py-1">
          {sheets.map((s, i) => <button type="button" key={i} onClick={() => { setTab(i); setSort(null); }} className={`rounded px-2 py-0.5 text-xs ${i === tab ? "bg-background font-semibold" : "text-muted-foreground"}`}>{s.name || `Sheet${i + 1}`}</button>)}
        </div>
      )}
      {err && <div className="px-4 py-2 text-xs text-destructive">{err}</div>}
    </Shell>
  );
}

/* -------- CSV / TXT / MD / code file -------- */
const MIME: Record<string, string> = { csv: "text/csv", md: "text/markdown", json: "application/json", html: "text/html", txt: "text/plain" };
function TextFileWidget({ b }: { b: Extract<FileBlock, { type: "file" }> }) {
  const [copied, setCopied] = useState(false);
  const name = b.filename || "aura.txt";
  const ext = name.split(".").pop()?.toLowerCase() ?? "txt";
  const lines = String(b.content ?? "").split("\n");
  const isCsv = ext === "csv";
  return (
    <Shell
      icon={<FileText className="h-5 w-5" />}
      label={ext.toUpperCase()}
      title={name}
      meta={`${lines.length} lines`}
      dlLabel={`.${ext}`}
      onDownload={() => downloadBlob(new Blob([b.content ?? ""], { type: `${MIME[ext] ?? "text/plain"};charset=utf-8` }), name)}
    >
      <div className="relative">
        <button
          type="button"
          onClick={() => { navigator.clipboard?.writeText(b.content ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-md border border-border bg-background/90 px-2 py-1 text-xs"
        >
          <Copy className="h-3 w-3" /> {copied ? "Copied" : "Copy"}
        </button>
        {isCsv ? (
          <div className="fw-box max-h-80 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <tbody>
                {lines.filter(Boolean).map((l, i) => (
                  <tr key={i} className={i === 0 ? "bg-muted font-semibold" : ""}>
                    {l.split(",").map((c, j) => <td key={j} className="whitespace-nowrap border border-border px-2 py-1">{c.replace(/^"|"$/g, "")}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre className="fw-box max-h-80 overflow-auto bg-muted/40 py-3 text-xs leading-5">
            {lines.map((l, i) => (
              <div key={i} className="flex"><span className="w-10 shrink-0 select-none pr-3 text-right text-muted-foreground">{i + 1}</span><span className="whitespace-pre-wrap pr-3">{l}</span></div>
            ))}
          </pre>
        )}
      </div>
    </Shell>
  );
}

/* -------- Charts -------- */
function ChartWidget({ b }: { b: Extract<FileBlock, { type: "chart" }> }) {
  const data = Array.isArray(b.data) ? b.data : [];
  const xKey = b.xKey || (data[0] ? Object.keys(data[0]).find((k) => typeof data[0][k] === "string") : undefined) || "label";
  const series = b.series?.length ? b.series : data[0] ? Object.keys(data[0]).filter((k) => k !== xKey && typeof data[0][k] === "number") : [];
  const [kind, setKind] = useState(b.kind || "bar");
  const [hidden, setHidden] = useState<string[]>([]);
  if (!data.length || !series.length) return null;
  const shown = series.filter((x) => !hidden.includes(x));
  const first = shown[0] ?? series[0];
  const vals = data.map((r) => Number(r[first]) || 0);
  const peak = vals.indexOf(Math.max(...vals));
  const csv = () => {
    const cols = [xKey, ...series];
    const body = [cols.join(","), ...data.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\n");
    downloadBlob(new Blob([body], { type: "text/csv;charset=utf-8" }), safeName(b.title || "chart", "csv"));
  };
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border, 0 0% 50%) / 0.3)" />
      <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
      <YAxis tick={{ fontSize: 11 }} width={40} />
      <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
    </>
  );
  return (
    <Shell kind="Chart" icon={<span className="text-lg">📊</span>} label="Interactive chart" title={b.title || "Chart"} meta={`${data.length} points`} dlLabel="CSV" onDownload={csv}>
      <div className="grid grid-cols-3 gap-2 px-3 pt-3">
        {[["Total", fmt(vals.reduce((a, v) => a + v, 0))], ["Average", fmt(vals.reduce((a, v) => a + v, 0) / (vals.length || 1))], ["Peak", String(data[peak]?.[xKey] ?? "")]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-muted/30 px-3 py-2"><div className="text-[11px] text-muted-foreground">{k} · {first}</div><div className="truncate text-base font-bold tabular-nums">{v}</div></div>
        ))}
      </div>
      {series.length > 1 && (
        <div className="flex flex-wrap gap-1.5 px-3 pt-2">
          {series.map((x, i) => (
            <button type="button" key={x} onClick={() => setHidden((h) => (h.includes(x) ? h.filter((y) => y !== x) : shown.length > 1 ? [...h, x] : h))}
              className={`inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs transition ${hidden.includes(x) ? "opacity-40 line-through" : ""}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: PALETTE[i % 7] }} />{x}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-1 px-3 pt-2">
        {(["bar", "line", "area", "pie", "radar"] as const).map((k) => (
          <button type="button" key={k} onClick={() => setKind(k)} className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${kind === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{k}</button>
        ))}
      </div>
      <div className="fw-tall h-72 w-full p-2">
        <ResponsiveContainer width="100%" height="100%">
          {kind === "line" ? (
            <LineChart data={data}>{axes}{series.map((s, i) => !hidden.includes(s) && <Line key={s} type="monotone" dataKey={s} stroke={PALETTE[i % 7]} strokeWidth={2.5} dot={{ r: 3 }} />)}</LineChart>
          ) : kind === "area" ? (
            <AreaChart data={data}>{axes}{series.map((s, i) => !hidden.includes(s) && <Area key={s} type="monotone" dataKey={s} stroke={PALETTE[i % 7]} fill={PALETTE[i % 7]} fillOpacity={0.25} />)}</AreaChart>
          ) : kind === "pie" ? (
            <PieChart>
              <Tooltip />
              <Legend />
              <Pie data={data} dataKey={first} nameKey={xKey} innerRadius="45%" outerRadius="80%" paddingAngle={2} label>
                {data.map((_, i) => <Cell key={i} fill={PALETTE[i % 7]} />)}
              </Pie>
            </PieChart>
          ) : kind === "radar" ? (
            <RadarChart data={data} outerRadius="75%">
              <PolarGrid />
              <PolarAngleAxis dataKey={xKey} tick={{ fontSize: 11 }} />
              <Tooltip />
              {series.map((s, i) => !hidden.includes(s) && <Radar key={s} dataKey={s} stroke={PALETTE[i % 7]} fill={PALETTE[i % 7]} fillOpacity={0.3} />)}
            </RadarChart>
          ) : (
            <BarChart data={data} key={kind}>{axes}{series.map((s, i) => !hidden.includes(s) && <Bar key={s} dataKey={s} fill={PALETTE[i % 7]} radius={[6, 6, 0, 0]} animationDuration={700} />)}</BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </Shell>
  );
}

/* -------- Audio -------- */
function AudioWidget({ b }: { b: Extract<FileBlock, { type: "audio" }> }) {
  const notes = (b.notes ?? []).filter((n) => n && typeof n.note === "string");
  const bpm = b.bpm || 110;
  const wave: OscillatorType = (["sine", "square", "triangle", "sawtooth"] as const).includes(b.wave as never) ? b.wave! : "triangle";
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(-1);
  const ctxRef = useRef<AudioContext | null>(null);
  const timers = useRef<number[]>([]);
  const { busy, err, run } = useBuild();
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    ctxRef.current?.close();
    ctxRef.current = null;
    setPlaying(false);
    setPos(-1);
  };
  useEffect(() => stop, []);
  const play = () => {
    if (playing) return stop();
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const dur = scheduleMelody(ctx, ctx.destination, notes, bpm, wave, ctx.currentTime + 0.05);
    const beat = 60 / bpm;
    let t = 0;
    notes.forEach((n, i) => {
      timers.current.push(window.setTimeout(() => setPos(i), t * 1000));
      t += (n.beats ?? 1) * beat;
    });
    timers.current.push(window.setTimeout(stop, (dur + 0.2) * 1000));
    setPlaying(true);
  };
  if (!notes.length) return null;
  return (
    <Shell kind="Music" icon={<Music className="h-5 w-5" />} label="Music" title={b.title || "Melody"} meta={`${bpm} BPM · ${notes.length} notes`} busy={busy} dlLabel=".wav" onDownload={() => run(() => renderWav(notes, bpm, wave), safeName(b.title || "melody", "wav"))}>
      <div className="flex items-center gap-3 p-3">
        <button type="button" onClick={play} aria-label={playing ? "Stop" : "Play"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>
        <div className="flex h-12 flex-1 items-end gap-[2px] overflow-hidden">
          {notes.map((n, i) => {
            const m = /(\d)$/.exec(n.note);
            const h = 20 + ((n.note.charCodeAt(0) - 65 + 7) % 7) * 8 + (m ? (Number(m[1]) - 3) * 12 : 0);
            return <div key={i} className={`flex-1 rounded-sm transition-colors ${i === pos ? "bg-primary" : i < pos ? "bg-primary/50" : "bg-muted-foreground/30"}`} style={{ height: `${Math.max(10, Math.min(100, h))}%`, flexGrow: n.beats ?? 1 }} />;
          })}
        </div>
      </div>
      {err && <div className="px-4 py-2 text-xs text-destructive">{err}</div>}
    </Shell>
  );
}

/* -------- Video / motion -------- */
function VideoWidget({ b }: { b: Extract<FileBlock, { type: "video" }> }) {
  const scenes = (b.scenes ?? []).filter((s) => s?.text);
  const total = Math.max(3, Math.min(60, b.seconds || scenes.length * 3));
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [t, setT] = useState(0);
  const [rec, setRec] = useState(false);
  const tRef = useRef(0);
  const draw = (time: number) => {
    const c = canvas.current;
    if (!c || !scenes.length) return;
    const g = c.getContext("2d")!;
    const W = c.width, H = c.height;
    const per = total / scenes.length;
    const idx = Math.min(scenes.length - 1, Math.floor(time / per));
    const local = (time - idx * per) / per;
    const s = scenes[idx];
    const hue = (idx * 67 + time * 12) % 360;
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, `hsl(${hue},70%,22%)`);
    grd.addColorStop(1, `hsl(${(hue + 60) % 360},70%,12%)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) {
      const x = ((i * 97 + time * 30 * (1 + (i % 3))) % (W + 80)) - 40;
      const y = (i * 53) % H;
      g.fillStyle = `hsla(${(hue + i * 20) % 360},80%,70%,0.12)`;
      g.beginPath();
      g.arc(x, y, 10 + (i % 5) * 8, 0, Math.PI * 2);
      g.fill();
    }
    const fade = Math.min(1, local * 5, (1 - local) * 5);
    const rise = (1 - Math.min(1, local * 4)) * 20;
    g.globalAlpha = fade;
    g.textAlign = "center";
    g.fillStyle = "#fff";
    if (s.emoji) { g.font = `${H * 0.16}px sans-serif`; g.fillText(s.emoji, W / 2, H * 0.36 + rise); }
    g.font = `bold ${H * 0.085}px sans-serif`;
    const words = s.text.split(" ");
    let line = "", lines: string[] = [];
    for (const w of words) { if (g.measureText(line + w).width > W * 0.85) { lines.push(line); line = ""; } line += `${w} `; }
    lines.push(line);
    lines = lines.slice(0, 3);
    lines.forEach((l, i) => g.fillText(l.trim(), W / 2, H * 0.55 + rise + i * H * 0.1));
    if (s.sub) { g.font = `${H * 0.045}px sans-serif`; g.fillStyle = "rgba(255,255,255,0.75)"; g.fillText(s.sub, W / 2, H * 0.55 + rise + lines.length * H * 0.1 + 8); }
    g.globalAlpha = 1;
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.fillRect(0, H - 4, W, 4);
    g.fillStyle = "#fff";
    g.fillRect(0, H - 4, (W * time) / total, 4);
  };
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) { tRef.current = (tRef.current + dt) % total; setT(tRef.current); }
      draw(tRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, total, scenes.length]);
  const record = () => {
    const c = canvas.current;
    if (!c || typeof MediaRecorder === "undefined") return;
    const mime = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const rec = new MediaRecorder(c.captureStream(30), mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => { setRec(false); downloadBlob(new Blob(chunks, { type: rec.mimeType || "video/webm" }), safeName(b.title || "aura-video", rec.mimeType.includes("mp4") ? "mp4" : "webm")); };
    tRef.current = 0;
    setPlaying(true);
    setRec(true);
    rec.start();
    setTimeout(() => rec.stop(), total * 1000);
  };
  if (!scenes.length) return null;
  return (
    <Shell kind="Video" icon={<Film className="h-5 w-5" />} label="Motion video" title={b.title || "Video"} meta={`${Math.round(total)}s · ${scenes.length} scenes`} busy={rec} dlLabel={rec ? "Recording…" : "Video"} onDownload={record}>
      <div className="relative">
        <canvas ref={canvas} width={960} height={540} className="block aspect-video w-full" />
        <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"} className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur">
          {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
        </button>
        <div className="absolute bottom-4 right-3 rounded bg-background/70 px-1.5 text-xs tabular-nums">{t.toFixed(1)}s / {total}s</div>
      </div>
    </Shell>
  );
}

/* -------- 3D -------- */
function Model3DWidget({ b }: { b: Extract<FileBlock, { type: "model3d" }> }) {
  const ok = ["cube", "sphere", "torus", "cone", "cylinder", "knot", "molecule", "solar"].includes(b.shape);
  if (!ok) return null;
  const fallback = <div className="flex h-full items-center justify-center text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  return (
    <Shell kind="3D" icon={<Box className="h-5 w-5" />} label="3D viewer · drag to rotate, pinch to zoom" title={b.title || "3D model"}>
      <div className="fw-tall h-72 w-full sm:h-80">
        <ClientOnly fallback={fallback}>
          <Suspense fallback={fallback}>
            <Viewer3D spec={b} />
          </Suspense>
        </ClientOnly>
      </div>
    </Shell>
  );
}

export function FileBlockView({ block }: { block: FileBlock }) {
  switch (block.type) {
    case "pdf":
    case "docx": return <DocWidget b={block} />;
    case "pptx": return <PptxWidget b={block} />;
    case "xlsx": return <XlsxWidget b={block} />;
    case "file": return <TextFileWidget b={block} />;
    case "chart": return <ChartWidget b={block} />;
    case "audio": return <AudioWidget b={block} />;
    case "video": return <VideoWidget b={block} />;
    case "model3d": return <Model3DWidget b={block} />;
    default: return null;
  }
}
