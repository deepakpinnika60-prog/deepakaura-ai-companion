import { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Eye, Copy, Download, X, Save, Pencil, Maximize2, Minimize2, RotateCcw, Check, AppWindow } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { auraAppsAction } from "@/lib/auraApps.functions";
import { Button } from "@/components/ui/button";
import { MessageResponse } from "@/components/ai-elements/message";
import { type ChatArtifact } from "@/lib/chatArtifacts";
import { APP_SANDBOX, appDocument, appStateKey, validAppState, type AppState } from "@/lib/auraApps";
import { standaloneApp } from "@/lib/appKit";
import { toast } from "sonner";
import { appendRevision, type ArtifactRevision } from "@/lib/artifactVersions";

export function ChatArtifacts({ artifacts, onClose, onSave }: { artifacts: ChatArtifact[]; onClose: () => void; onSave: (artifact: ChatArtifact) => Promise<void> }) {
  const appsAction = useServerFn(auraAppsAction), navigate = useNavigate();
  const [index, setIndex] = useState(0), [mode, setMode] = useState("preview"), [content, setContent] = useState(""), [saving, setSaving] = useState(false), [wide, setWide] = useState(false), [copied, setCopied] = useState(false), [reload, setReload] = useState(0);
  const active = artifacts[index] ?? artifacts[0];
  const previewFrame = useRef<HTMLIFrameElement>(null);
  const appState = useRef<AppState>({});
  const previewChannel = useMemo(() => `preview-${Math.random().toString(36).slice(2)}`, [active?.id, active?.name]);
  const [revisions, setRevisions] = useState<ArtifactRevision[]>([]);
  const swipeStart = useRef<number | null>(null);
  useEffect(() => { appState.current = {}; }, [previewChannel]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source === previewFrame.current?.contentWindow && event.origin === "null" && event.data?.auraApp === previewChannel && event.data.type === "state" && validAppState(event.data.state)) appState.current = event.data.state;
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [previewChannel]);
  useEffect(() => { setIndex(0); }, [artifacts]);
  useEffect(() => { setContent(active?.content ?? ""); setRevisions(active?.revisions ?? (active ? [{content:active.content,createdAt:Date.now()}] : [])); setMode(/^(html|svg)$/.test(active?.language ?? "") || active?.url ? "preview" : "code"); }, [active?.id, active?.content]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    const previous = document.body.style.overflow;
    const mobile = window.matchMedia("(max-width: 1023px)").matches;
    if (mobile) document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", escape); if (mobile) document.body.style.overflow = previous; };
  }, [onClose]);
  if (!active) return null;
  const preview = /^(html|svg)$/.test(active.language);
  const download = async () => {
    try {
      let blob: Blob;
      if (active.url) { const response = await fetch(active.url); if (!response.ok) throw new Error("Download failed"); blob = await response.blob(); }
      else blob = new Blob([active.language === "html" ? standaloneApp(content) : content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = active.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error("Couldn't download this file. Please try again."); }
  };
  const icon = "h-8 w-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";
  const tab = (on: boolean) => `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors [&_svg]:size-3.5 ${on ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`;
  const copy = () => void navigator.clipboard.writeText(content).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => toast.error("Couldn't copy."));
  return <><Button variant="ghost" aria-label="Close Canvas backdrop" onClick={onClose} className="aura-artifact-backdrop lg:hidden" />
    <aside className={`aura-artifact-panel flex flex-col bg-background text-foreground${wide ? " aura-artifact-wide" : ""}`} aria-label="AURA Canvas">
    <div className="aura-canvas-swipe lg:hidden" aria-hidden onPointerDown={event => { swipeStart.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={event => { if (swipeStart.current !== null && event.clientY - swipeStart.current > 70) onClose(); swipeStart.current = null; }} onPointerCancel={() => { swipeStart.current = null; }}><div className="aura-drag-handle" /></div>
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-2 lg:px-4">
      <div className="flex min-w-0 items-center gap-2">
        {artifacts.length > 1
          ? <select aria-label="Canvas artifact" className="min-w-0 max-w-full truncate rounded-md bg-transparent py-1 text-sm font-medium outline-hidden hover:bg-muted" value={index} onChange={e => setIndex(Number(e.target.value))}>{artifacts.map((a, i) => <option value={i} key={a.id}>{a.name}</option>)}</select>
          : <h2 className="truncate text-sm font-medium">{active.name}</h2>}
        {!active.url && revisions.length > 1 && <select aria-label="Canvas revision" className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground outline-hidden" value={revisions.reduce((found,r,i)=>r.content===content?i:found,-1)} onChange={e=>{const revision=revisions[Number(e.target.value)];if(revision){setRevisions(current=>appendRevision(current,content));setContent(revision.content);}}}><option value={-1}>Edited</option>{revisions.map((r,i)=><option key={`${r.createdAt}-${i}`} value={i}>v{i+1}</option>)}</select>}
      </div>
      <div className="flex items-center justify-end gap-0.5">
        {preview && !active.url && <Button variant="ghost" size="icon" className={icon} title="Open as app" aria-label="Open as app" disabled={saving} onClick={async () => { setSaving(true); try { const result = await appsAction({ data: { action: "save", ...(active.canvasId ? { id: active.canvasId } : {}), title: active.name.replace(/\.(html|svg)$/i, ""), content } }); if (result.app) { try { localStorage.setItem(appStateKey(result.app.user_id, result.app.id), JSON.stringify(appState.current)); } catch { toast.error("Device storage is full; app data couldn't be kept."); } await navigate({ to: "/apps/$appId", params: { appId: result.app.id } }); } } catch { toast.error("This app couldn't be saved. Check that you're signed in and try again."); } finally { setSaving(false); } }}><AppWindow /></Button>}
        {preview && mode === "preview" && <Button variant="ghost" size="icon" className={icon} title="Reload preview" aria-label="Reload preview" onClick={() => setReload(n => n + 1)}><RotateCcw /></Button>}
        {!active.url && <Button variant="ghost" size="icon" className={icon} title="Copy artifact" aria-label="Copy artifact" onClick={copy}>{copied ? <Check /> : <Copy />}</Button>}
        <Button variant="ghost" size="icon" className={icon} title="Download artifact" aria-label="Download artifact" onClick={() => void download()}><Download /></Button>
        {!active.url && <Button variant="ghost" size="icon" className={icon} title="Save Canvas" aria-label="Save Canvas" disabled={saving} onClick={() => { const next=appendRevision(revisions,content);setRevisions(next); setSaving(true); void onSave({ ...active, content, revisions:next }).finally(() => setSaving(false)); }}><Save /></Button>}
        <Button variant="ghost" size="icon" className={`${icon} hidden lg:inline-flex`} title={wide ? "Restore Canvas" : "Maximize Canvas"} aria-label={wide ? "Restore Canvas" : "Maximize Canvas"} onClick={() => setWide(v => !v)}>{wide ? <Minimize2 /> : <Maximize2 />}</Button>
        <Button variant="ghost" size="icon" className={icon} aria-label="Close Canvas" title="Close Canvas" onClick={onClose}><X /></Button>
      </div>
    </header>
    {!active.url && <div className="flex items-center border-b border-border px-3 py-1.5 lg:px-4">
      <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Canvas view">
        {preview && <Button variant="ghost" type="button" aria-pressed={mode === "preview"} className={tab(mode === "preview")} onClick={() => {setRevisions(current=>appendRevision(current,content));setMode("preview");}}><Eye />Preview</Button>}
        <Button variant="ghost" type="button" aria-pressed={mode === "code"} className={tab(mode === "code")} onClick={() => setMode("code")}><Code2 />Code</Button>
        <Button variant="ghost" type="button" aria-pressed={mode === "edit"} className={tab(mode === "edit")} onClick={() => setMode("edit")}><Pencil />Edit</Button>
      </div>
    </div>}
    <div className="min-h-0 flex-1 overflow-auto p-3">
      {active.url ? active.mime?.startsWith("image/") ? <img src={active.url} alt={active.name} className="h-auto w-full rounded-lg border border-border object-contain" /> : <Button variant="outline" onClick={() => void download()}><Download />{active.name}</Button>
        : mode === "preview" && preview && content ? <iframe ref={previewFrame} key={`${reload}-${content}`} title="Canvas live preview" sandbox={APP_SANDBOX} referrerPolicy="no-referrer" srcDoc={appDocument(content, appState.current, previewChannel)} className="block h-full min-h-[70dvh] w-full rounded-lg border border-border bg-background lg:min-h-64" />
        : mode === "edit" ? <textarea aria-label="Artifact editor" value={content} onChange={e => setContent(e.target.value)} className="h-full min-h-64 w-full resize-none rounded-lg border border-input bg-card p-3 font-mono text-sm leading-6 text-foreground outline-hidden focus:ring-1 focus:ring-ring" />
        : <MessageResponse>{active.language === "markdown" ? content : `\`\`\`${active.language}\n${content}\n\`\`\``}</MessageResponse>}
    </div>
  </aside></>;
}

const kindOf = (a: ChatArtifact) => {
  const l = a.language.toLowerCase();
  if (/^(html|svg|jsx|tsx)$/.test(l)) return { label: "Interactive app", tone: "bg-primary/15 text-primary", glyph: "</>" };
  if (/^(csv|tsv|xlsx|json)$/.test(l)) return { label: "Data sheet", tone: "bg-secondary text-secondary-foreground", glyph: "▦" };
  if (/^(md|markdown|txt|text|pdf)$/.test(l)) return { label: "Document", tone: "bg-muted text-foreground", glyph: "≡" };
  return { label: `${l.toUpperCase()} file`, tone: "bg-muted text-muted-foreground", glyph: "{ }" };
};

/** ChatGPT/Claude-style artifact cards shown inside the reply; the Canvas opens only when tapped. */
export function ArtifactInlineCards({ artifacts, onOpen }: { artifacts: ChatArtifact[]; onOpen: (artifact: ChatArtifact) => void }) {
  if (!artifacts.length) return null;
  return (
    <div className="my-3 grid gap-2">
      {artifacts.map(a => {
        const k = kindOf(a);
        const lines = a.content.trim().split("\n").length;
        return (
          <Button variant="ghost" key={a.id + a.name} type="button" onClick={() => onOpen(a)}
            className="group grid h-auto w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card/60 p-3 text-left transition-colors hover:border-primary/60 hover:bg-card">
            <span aria-hidden className={`flex h-11 w-9 shrink-0 items-center justify-center rounded-md ${k.tone} text-[11px] font-bold shadow-sm`}>{k.glyph}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-foreground">{a.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{k.label} · {lines} lines</span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><Check className="size-3" />Ready</span>
            </span>
            <span className="shrink-0 px-2 py-1.5 text-xs font-medium text-foreground group-hover:text-primary">Open ↗</span>
          </Button>
        );
      })}
    </div>
  );
}
