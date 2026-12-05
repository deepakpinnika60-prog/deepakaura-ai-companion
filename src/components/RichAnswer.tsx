import { useEffect, useState } from "react";
import { ChevronDown, Brain, Code2, Eye, Copy, Download } from "lucide-react";
import { MessageResponse } from "@/components/ai-elements/message";
import { stripSiteCode } from "@/lib/stripSiteCode";
import type { Source } from "@/components/SourceCards";
import { previewDocument } from "@/lib/chatArtifacts";
import { heroPicturesFirst, placeConceptPictures, repairImageMarkdown } from "@/lib/heroPictures";

type Part = { kind: "cards"; items: { src: string; alt: string; text: string }[] } | { kind: "gallery"; images: { src: string; alt: string }[] } | { kind: "md"; text: string } | { kind: "think"; text: string; done: boolean } | { kind: "code"; lang: string; text: string };

/** Split an answer into reasoning, runnable snippets and markdown. */
export function splitRich(text: string, anchored = false): Part[] {
  const parts: Part[] = [];
  let rest = text;
  const t = rest.match(/^\s*<think>([\s\S]*?)(<\/think>|$)/i);
  if (t) {
    parts.push({ kind: "think", text: t[1].trim(), done: !!t[2] });
    rest = rest.slice(t[0].length);
  }
  // Concept-anchored answers are already laid out; only legacy answers get the hero mosaic shuffle.
  rest = repairImageMarkdown(rest);
  const placed = placeConceptPictures(rest);
  rest = placed !== rest || anchored ? placed : heroPicturesFirst(rest);
  const re = /```(html|svg)\s*\n([\s\S]*?)```/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rest))) {
    const code = m[2];
    const lang = m[1];
    if (!code || !lang) continue;
    if (m.index > last) parts.push({ kind: "md", text: rest.slice(last, m.index) });
    parts.push({ kind: "code", lang: lang.toLowerCase(), text: code });
    last = re.lastIndex;
  }
  if (last < rest.length) parts.push({ kind: "md", text: rest.slice(last) });
  return parts.flatMap((p) => (p.kind === "md" ? splitGalleries(p.text) : [p]));
}

const IMG_LINE = /^\s*!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)\s*$/;
/** "- ![alt](url) **Title:** text" list items become ChatGPT-style thumbnail cards. */
const CARD_LINE = /^\s*(?:[-*]|\d+\.)\s+!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)\s*(\S.*)$/;
/** Runs of 2+ consecutive picture lines become one ChatGPT-style mosaic. */
function splitGalleries(text: string): Part[] {
  const out: Part[] = [];
  const lines = text.split("\n");
  let buf: string[] = [];
  let run: { src: string; alt: string }[] = [];
  const flushRun = () => {
    if (run.length >= 2) {
      if (buf.length) out.push({ kind: "md", text: buf.join("\n") });
      buf = [];
      out.push({ kind: "gallery", images: run });
    } else buf.push(...run.map((r) => `![${r.alt}](${r.src})`));
    run = [];
  };
  let cards: { src: string; alt: string; text: string }[] = [];
  const flushCards = () => {
    if (!cards.length) return;
    if (buf.length) out.push({ kind: "md", text: buf.join("\n") });
    buf = [];
    out.push({ kind: "cards", items: cards });
    cards = [];
  };
  for (const line of lines) {
    const c = line.match(CARD_LINE);
    if (c && c[2] && c[3]) { flushRun(); cards.push({ alt: c[1] ?? "", src: c[2], text: c[3] }); continue; }
    if (cards.length && !line.trim()) continue;
    flushCards();
    const m = line.match(IMG_LINE);
    if (m && m[2]) run.push({ alt: m[1] ?? "", src: m[2] });
    else if (run.length && !line.trim()) continue;
    else { flushRun(); buf.push(line); }
  }
  flushRun();
  flushCards();
  if (buf.length) out.push({ kind: "md", text: buf.join("\n") });
  return out;
}

function MosaicImg({ src, alt, className, onFail }: { src: string; alt: string; className: string; onFail?: () => void }) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { if (attempt > 1) onFail?.(); }, [attempt, onFail]);
  if (attempt > 1) return null;
  try { new URL(src); } catch { return null; }
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" title={alt} className={`relative block overflow-hidden bg-secondary/40 ${className}`}>
      <img src={attempt === 0 ? src : `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=900&output=webp`} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setAttempt((a) => a + 1)} className="h-full w-full object-cover" />
    </a>
  );
}

function ThumbCards({ items }: { items: { src: string; alt: string; text: string }[] }) {
  return (
    <div className="my-3 divide-y divide-border/60">
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3">
          <MosaicImg src={it.src} alt={it.alt} className="h-20 w-20 shrink-0 rounded-xl sm:h-24 sm:w-24" />
          <div className="min-w-0 text-sm leading-relaxed"><MessageResponse>{it.text.replace(/^\*\*([^*]+?):?\*\*:?\s*/, "**$1**\n\n")}</MessageResponse></div>
        </div>
      ))}
    </div>
  );
}

function Mosaic({ images }: { images: { src: string; alt: string }[] }) {
  // Failed pictures drop out and the grid re-lays out, so no empty cells are left behind.
  const [failed, setFailed] = useState<string[]>([]);
  const ok = images.filter((im) => !failed.includes(im.src));
  const drop = (src: string) => () => setFailed((f) => (f.includes(src) ? f : [...f, src]));
  const [a, b, c] = ok;
  if (!a) return null;
  if (!b) return <WebImage src={a.src} alt={a.alt} />;
  return (
    <div className="relative my-3 grid h-56 grid-cols-3 grid-rows-2 gap-1 overflow-hidden rounded-2xl sm:h-72">
      <MosaicImg key={a.src} src={a.src} alt={a.alt} onFail={drop(a.src)} className="col-span-2 row-span-2" />
      <MosaicImg key={b.src} src={b.src} alt={b.alt} onFail={drop(b.src)} className={c ? "row-span-1" : "row-span-2"} />
      {c && <MosaicImg key={c.src} src={c.src} alt={c.alt} onFail={drop(c.src)} className="row-span-1" />}
      {ok.length > 3 && <span className="absolute bottom-2 right-2 rounded-full bg-background/85 px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm">+{ok.length - 3}</span>}
    </div>
  );
}

/** Turn [1] [2] into clickable citation links. */
function linkCitations(md: string, sources?: Source[]) {
  if (!sources?.length) return md;
  return md.replace(/\[(\d{1,2})\](?!\()/g, (all, n) => {
    const s = sources[Number(n) - 1];
    return s ? `[[${n}]](${s.url})` : all;
  });
}

function WebImage({ src, alt }: { src?: string | Blob; alt?: string }) {
  const [attempt, setAttempt] = useState(0);
  if (typeof src !== "string" || attempt > 1) return null;
  try { new URL(src); } catch { return null; }
  return (
    <span className="my-3 block w-fit max-w-full overflow-hidden rounded-2xl border border-border">
      <a href={src} target="_blank" rel="noopener noreferrer" className="block">
        <img src={attempt === 0 ? src : `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1200&output=webp`} alt={alt ?? ""} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setAttempt((a) => a + 1)} className="block h-auto max-h-96 w-auto max-w-full" />
      </a>
      {alt && <span className="block px-3 py-2 text-xs text-muted-foreground">{alt}</span>}
    </span>
  );
}

function Thinking({ text, done }: { text: string; done: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3 rounded-xl border border-border bg-secondary/40">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
        <Brain className={`h-4 w-4 ${done ? "" : "animate-pulse"}`} />
        <span>{done ? "Thought process" : "Thinking…"}</span>
        <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="whitespace-pre-wrap border-t border-border px-3 py-2 text-sm leading-6 text-muted-foreground">{text}</div>}
    </div>
  );
}

function Artifact({ lang, code }: { lang: string; code: string }) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const doc = previewDocument(code);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    a.download = `aura-snippet.${lang}`;
    a.click();
  };
  return (
    <div className="my-3 overflow-hidden rounded-xl aura-code-card border bg-card">
      <div className="flex items-center gap-1 border-b px-2 py-1.5 text-xs">
        <button type="button" onClick={() => setTab("preview")} className={`flex items-center gap-1 rounded-md px-2 py-1 ${tab === "preview" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}><Eye className="h-3.5 w-3.5" />Preview</button>
        <button type="button" onClick={() => setTab("code")} className={`flex items-center gap-1 rounded-md px-2 py-1 ${tab === "code" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}><Code2 className="h-3.5 w-3.5" />Code</button>
        <button type="button" aria-label="Copy code" onClick={() => void navigator.clipboard.writeText(code)} className="ml-auto rounded-md p-1.5 text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label="Download code" onClick={download} className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"><Download className="h-3.5 w-3.5" /></button>
      </div>
      {tab === "preview"
        ? <iframe title="Live preview" sandbox="allow-scripts" srcDoc={doc} className="h-72 w-full bg-background" />
        : <pre className="max-h-72 overflow-auto p-3 text-xs leading-5"><code>{code}</code></pre>}
    </div>
  );
}

export function RichAnswer({ text, sources, inlinePreviews = true, anchored = false }: { text: string; sources?: Source[]; inlinePreviews?: boolean; anchored?: boolean }) {
  return (
    <>
      {splitRich(text, anchored).map((p, k) =>
        p.kind === "think" ? <Thinking key={k} text={p.text} done={p.done} />
        : p.kind === "gallery" ? <Mosaic key={k} images={p.images} />
        : p.kind === "cards" ? <ThumbCards key={k} items={p.items} />
        : p.kind === "code" ? (inlinePreviews ? <Artifact key={k} lang={p.lang} code={p.text} /> : null)
        : <MessageResponse key={k} components={{ img: ({ src, alt }) => <WebImage src={src} alt={alt} /> }}>{linkCitations(stripSiteCode(p.text), sources)}</MessageResponse>)}
    </>
  );
}
