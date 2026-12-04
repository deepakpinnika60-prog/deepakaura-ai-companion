import { useState } from "react";
import { ChevronDown, Brain, Code2, Eye, Copy, Download } from "lucide-react";
import { MessageResponse } from "@/components/ai-elements/message";
import { stripSiteCode } from "@/lib/stripSiteCode";
import type { Source } from "@/components/SourceCards";
import { previewDocument } from "@/lib/chatArtifacts";

type Part = { kind: "md"; text: string } | { kind: "think"; text: string; done: boolean } | { kind: "code"; lang: string; text: string };

/** Split an answer into reasoning, runnable snippets and markdown. */
export function splitRich(text: string): Part[] {
  const parts: Part[] = [];
  let rest = text;
  const t = rest.match(/^\s*<think>([\s\S]*?)(<\/think>|$)/i);
  if (t) {
    parts.push({ kind: "think", text: t[1].trim(), done: !!t[2] });
    rest = rest.slice(t[0].length);
  }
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
  return parts;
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
  let domain = "";
  try { domain = new URL(src).hostname.replace(/^www\./, ""); } catch { return null; }
  return (
    <span className="my-3 block overflow-hidden rounded-2xl border border-border bg-secondary/30">
      <a href={src} target="_blank" rel="noopener noreferrer" className="relative block">
        <img src={attempt === 0 ? src : `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1200&output=webp`} alt={alt ?? ""} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setAttempt((a) => a + 1)} className="mx-auto max-h-96 w-full object-contain" />
        <span className="absolute bottom-2 left-2 rounded-full bg-background/85 px-2 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-sm">{domain}</span>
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

export function RichAnswer({ text, sources, inlinePreviews = true }: { text: string; sources?: Source[]; inlinePreviews?: boolean }) {
  return (
    <>
      {splitRich(text).map((p, k) =>
        p.kind === "think" ? <Thinking key={k} text={p.text} done={p.done} />
        : p.kind === "code" ? (inlinePreviews ? <Artifact key={k} lang={p.lang} code={p.text} /> : null)
        : <MessageResponse key={k} components={{ img: ({ src, alt }) => <WebImage src={src} alt={alt} /> }}>{linkCitations(stripSiteCode(p.text), sources)}</MessageResponse>)}
    </>
  );
}
