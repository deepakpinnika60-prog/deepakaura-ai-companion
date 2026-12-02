import { useEffect, useRef, useState } from "react";
import { Code2, Eye, Copy, Download, X, Save, Pencil, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessageResponse } from "@/components/ai-elements/message";
import { previewDocument, type ChatArtifact } from "@/lib/chatArtifacts";
import { toast } from "sonner";
import { appendRevision, type ArtifactRevision } from "@/lib/artifactVersions";

export function ChatArtifacts({ artifacts, onClose, onSave }: { artifacts: ChatArtifact[]; onClose: () => void; onSave: (artifact: ChatArtifact) => Promise<void> }) {
  const [index, setIndex] = useState(0), [mode, setMode] = useState("preview"), [content, setContent] = useState(""), [saving, setSaving] = useState(false), [wide, setWide] = useState(false);
  const active = artifacts[index] ?? artifacts[0];
  const [revisions, setRevisions] = useState<ArtifactRevision[]>([]);
  const swipeStart = useRef<number | null>(null);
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
      else blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = active.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error("Couldn't download this file. Please try again."); }
  };
  const icon = "h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground";
  return <><Button variant="ghost" aria-label="Close Canvas backdrop" onClick={onClose} className="aura-artifact-backdrop lg:hidden" />
    <aside className={`aura-artifact-panel flex flex-col bg-background text-foreground${wide ? " aura-artifact-wide" : ""}`} aria-label="AURA Canvas">
    <div className="aura-canvas-swipe lg:hidden" aria-hidden onPointerDown={event => { swipeStart.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={event => { if (swipeStart.current !== null && event.clientY - swipeStart.current > 70) onClose(); swipeStart.current = null; }} onPointerCancel={() => { swipeStart.current = null; }}><div className="aura-drag-handle" /></div>
    <header className="grid grid-cols-1 items-center gap-2 border-b border-border px-3 py-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:px-4 lg:py-3">
      <div className="flex min-w-0 items-center gap-2"><span className="aura-canvas-badge">Canvas</span><h2 className="truncate text-sm font-medium">{active.name}</h2>{artifacts.length > 1 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1} of {artifacts.length}</span>}</div>
      <div className="flex items-center justify-end gap-0.5">
        {!active.url && <Button variant="ghost" size="icon" className={icon} title="Copy artifact" aria-label="Copy artifact" onClick={() => void navigator.clipboard.writeText(content).then(() => toast.success("Copied")).catch(() => toast.error("Couldn't copy."))}><Copy /></Button>}
        <Button variant="ghost" size="icon" className={icon} title="Download artifact" aria-label="Download artifact" onClick={() => void download()}><Download /></Button>
        {!active.url && <Button variant="ghost" size="icon" className={icon} title="Save Canvas" aria-label="Save Canvas" disabled={saving} onClick={() => { const next=appendRevision(revisions,content);setRevisions(next); setSaving(true); void onSave({ ...active, content, revisions:next }).finally(() => setSaving(false)); }}><Save /></Button>}
        <Button variant="ghost" size="icon" className={icon} title={wide ? "Restore Canvas" : "Maximize Canvas"} aria-label={wide ? "Restore Canvas" : "Maximize Canvas"} onClick={() => setWide(v => !v)}>{wide ? <Minimize2 /> : <Maximize2 />}</Button>
        <Button variant="ghost" size="icon" className={icon} aria-label="Close Canvas" title="Close Canvas" onClick={onClose}><X /></Button>
      </div>
    </header>
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
      {artifacts.length > 1 && <select aria-label="Canvas artifact" className="min-w-0 max-w-full flex-1 rounded-md border border-input bg-background px-2 py-1.5 text-sm" value={index} onChange={e => setIndex(Number(e.target.value))}>{artifacts.map((a, i) => <option value={i} key={a.id}>{a.name}</option>)}</select>}
      {!active.url && <div className="aura-canvas-modes aura-segment" role="group" aria-label="Canvas view">
        <Button variant="ghost" type="button" aria-pressed={mode === "code"} onClick={() => setMode("code")}><Code2 />Code</Button>
        {preview && <Button variant="ghost" type="button" aria-pressed={mode === "preview"} onClick={() => {setRevisions(current=>appendRevision(current,content));setMode("preview");}}><Eye />Live Preview</Button>}
        <Button variant="ghost" type="button" aria-pressed={mode === "edit"} onClick={() => setMode("edit")}><Pencil />Edit</Button>
      </div>}
      {!active.url && revisions.length>1 && <select aria-label="Canvas revision" className="min-w-0 max-w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm" value={revisions.reduce((found,r,i)=>r.content===content?i:found,-1)} onChange={e=>{const revision=revisions[Number(e.target.value)];if(revision){setRevisions(current=>appendRevision(current,content));setContent(revision.content);}}}><option value={-1}>Unsaved edit</option>{revisions.map((r,i)=><option key={`${r.createdAt}-${i}`} value={i}>Revision {i+1}</option>)}</select>}
    </div>
    <div className="min-h-0 flex-1 overflow-auto p-3">
      {active.url ? active.mime?.startsWith("image/") ? <img src={active.url} alt={active.name} className="h-auto w-full rounded-lg border border-border object-contain" /> : <Button variant="outline" onClick={() => void download()}><Download />{active.name}</Button>
        : mode === "preview" && preview && content ? <iframe key={content} title="Canvas live preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={previewDocument(content)} className="block h-full min-h-[70dvh] w-full rounded-lg border border-border bg-background lg:min-h-64" />
        : mode === "edit" ? <textarea aria-label="Artifact editor" value={content} onChange={e => setContent(e.target.value)} className="h-full min-h-64 w-full resize-none rounded-lg border border-input bg-card p-3 font-mono text-sm leading-6 text-foreground outline-hidden focus:ring-1 focus:ring-ring" />
        : <MessageResponse>{active.language === "markdown" ? content : `\`\`\`${active.language}\n${content}\n\`\`\``}</MessageResponse>}
    </div>
  </aside></>;
}
