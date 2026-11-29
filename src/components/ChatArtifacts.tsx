import { useEffect, useState } from "react";
import { Code2, Eye, Copy, Download, X, Save, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessageResponse } from "@/components/ai-elements/message";
import { previewDocument, type ChatArtifact } from "@/lib/chatArtifacts";
import { toast } from "sonner";

export function ChatArtifacts({ artifacts, onClose, onSave }: { artifacts: ChatArtifact[]; onClose: () => void; onSave: (artifact: ChatArtifact) => Promise<void> }) {
  const [index, setIndex] = useState(0), [mode, setMode] = useState("preview"), [content, setContent] = useState(""), [saving, setSaving] = useState(false);
  const active = artifacts[index] ?? artifacts[0];
  useEffect(() => { setIndex(0); }, [artifacts]);
  useEffect(() => { setContent(active?.content ?? ""); setMode(/^(html|svg)$/.test(active?.language ?? "") || active?.url ? "preview" : "code"); }, [active?.id, active?.content]);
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
  return <aside className="aura-artifact-panel flex flex-col border-border bg-background text-foreground" aria-label="AURA Canvas">
    <header className="flex items-center gap-2 border-b border-border px-4 py-3"><h2 className="min-w-0 flex-1 font-serif text-2xl">AURA Canvas</h2><Button variant="ghost" size="icon" aria-label="Close Canvas" title="Close Canvas" onClick={onClose}><X /></Button></header>
    <div className="flex flex-wrap items-center gap-1 border-b border-border px-3 py-2">
      <select aria-label="Canvas artifact" className="min-w-0 max-w-full flex-1 rounded-md border border-input bg-background p-2 text-sm" value={index} onChange={e => setIndex(Number(e.target.value))}>{artifacts.map((a, i) => <option value={i} key={a.id}>{a.name}</option>)}</select>
      <Button variant="ghost" size="icon" title="Download artifact" aria-label="Download artifact" onClick={() => void download()}><Download /></Button>
      {!active.url && <><Button variant="ghost" size="icon" title="Copy artifact" aria-label="Copy artifact" onClick={() => void navigator.clipboard.writeText(content).then(() => toast.success("Copied")).catch(() => toast.error("Couldn't copy."))}><Copy /></Button><Button variant="ghost" size="icon" title="Save Canvas" aria-label="Save Canvas" disabled={saving} onClick={() => { setSaving(true); void onSave({ ...active, content }).finally(() => setSaving(false)); }}><Save /></Button></>}
    </div>
    {!active.url && <div className="aura-canvas-modes flex gap-1 overflow-x-auto border-b border-border px-3 py-2"><Button aria-pressed={mode === "code"} variant={mode === "code" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("code")}><Code2 />Code</Button>{preview && <Button aria-pressed={mode === "preview"} variant={mode === "preview" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("preview")}><Eye />Live Preview</Button>}<Button aria-pressed={mode === "edit"} variant={mode === "edit" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("edit")}><Pencil />Edit</Button></div>}
    <div className="min-h-0 flex-1 overflow-auto p-3">
      {active.url ? active.mime?.startsWith("image/") ? <img src={active.url} alt={active.name} className="h-auto w-full object-contain" /> : <Button variant="outline" onClick={() => void download()}><Download />{active.name}</Button>
        : mode === "preview" && preview && content ? <iframe key={content} title="Canvas live preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={previewDocument(content)} className="h-full min-h-64 w-full border-0 bg-background" />
        : mode === "edit" ? <textarea aria-label="Artifact editor" value={content} onChange={e => setContent(e.target.value)} className="h-full min-h-64 w-full resize-none rounded-md border border-input bg-background p-3 font-mono text-sm leading-6 text-foreground" />
        : <MessageResponse>{active.language === "markdown" ? content : `\`\`\`${active.language}\n${content}\n\`\`\``}</MessageResponse>}
    </div>
  </aside>;
}