import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ingestKnowledgeFile,knowledgeStats,repairKnowledgeIndex } from "@/lib/rag.functions";
import { Button } from "@/components/ui/button";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { Upload, Trash2, Download, FileText, ImageIcon, Loader2, X, HardDrive,RefreshCw } from "lucide-react";
import {
  listFiles,
  uploadFile,
  deleteFile,
  fileUrl,
  type CloudFile,
} from "@/lib/auraCloud";

type Tab = "all" | "image" | "file";

function prettySize(bytes: number | null): string {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Inline storage manager — used inside Settings and by the standalone sheet. */
export function StoragePanel({ active = true }: { active?: boolean }) {
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const inputRef = useRef<HTMLInputElement>(null);
  const ingest = useServerFn(ingestKnowledgeFile);
  const stats=useServerFn(knowledgeStats);
  const repair=useServerFn(repairKnowledgeIndex);
  const [index,setIndex]=useState<{chunks:number;pending:number}|null>(null);
  const [repairing,setRepairing]=useState(false);
  const activeRef=useRef(active);
  useEffect(()=>{activeRef.current=active;return()=>{activeRef.current=false};},[active]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listFiles();
      setFiles(rows);
      setIndex(await stats());
      const imgs = rows.filter((f) => f.kind === "image").slice(0, 40);
      const entries = await Promise.all(
        imgs.map(async (f) => [f.id, (await fileUrl(f.path)) ?? ""] as const),
      );
      setThumbs(Object.fromEntries(entries.filter(([, u]) => u)));
    } catch {
      toast.error("Couldn't load your storage.");
    } finally {
      setLoading(false);
    }
  }, [stats]);

  const repairIndex=async()=>{
    if(repairing)return;
    setRepairing(true);
    try {
      let remaining=true;
      while(remaining&&activeRef.current) {
        const result=await repair();remaining=result.remaining;
        setIndex(await stats());
        if(remaining&&result.updated===0)throw new Error("Document index changed. Please try again.");
      }
      if(!remaining)toast.success("Document search updated.");
    } catch(error){toast.error(error instanceof Error?error.message:"Couldn't update document search.");}
    finally{setRepairing(false);}
  };

  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);

  const onPick = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      let indexed = 0;
      for (const f of Array.from(list)) {
        if (f.size > 25 * 1024 * 1024) {
          toast.error(`${f.name} is larger than 25 MB.`);
          continue;
        }
        const row = await uploadFile(f);
        // Text-like documents are indexed into the knowledge base for RAG.
        if (row) {
          try {
            const res = await ingest({ data: { fileId: row.id } });
            if (res?.ok) indexed += 1;
          } catch {
            /* indexing is best-effort; storage still works */
          }
        }
      }
      toast.success(
        indexed
          ? `Uploaded. ${indexed} document${indexed > 1 ? "s" : ""} added to AURA knowledge.`
          : "Uploaded to your storage.",
      );
      await refresh();
    } catch {
      toast.error("Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const openFile = async (f: CloudFile) => {
    const url = await fileUrl(f.path);
    if (url) window.open(url, "_blank", "noopener");
    else toast.error("Couldn't open that file.");
  };

  const remove = async (f: CloudFile) => {
    setBusy(true);
    try {
      await deleteFile(f);
      setFiles((prev) => prev.filter((x) => x.id !== f.id));
      toast.success("File deleted");
    } catch {
      toast.error("Delete failed.");
    } finally {
      setBusy(false);
      setConfirmId(null);
    }
  };

  const shown = files.filter((f) => (tab === "all" ? true : f.kind === tab));
  const used = files.reduce((s, f) => s + (f.size ?? 0), 0);
  const imageCount = files.filter((f) => f.kind === "image").length;

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="flex items-center gap-3.5 rounded-2xl bg-muted/30 px-4 py-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted/60">
          <HardDrive className="h-[18px] w-[18px] text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-foreground">{prettySize(used) || "0 B"} used</div>
          <div className="text-xs text-muted-foreground">
            {files.length} item{files.length === 1 ? "" : "s"} · {imageCount} image{imageCount === 1 ? "" : "s"} · {files.length - imageCount} file{files.length - imageCount === 1 ? "" : "s"}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Upload
        </button>
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => void onPick(e.target.files)} />
      </div>

      {index&&<div className="flex items-center justify-between gap-3 px-2 text-xs text-muted-foreground">
        <span>{index.chunks} indexed passages{index.pending?` · ${index.pending} awaiting update`:""}</span>
        <Button variant="ghost" size="icon" aria-label="Update document search" title="Update document search" disabled={repairing||!index.pending} onClick={()=>void repairIndex()}>
          {repairing?<Loader2 className="h-4 w-4 animate-spin"/>:<RefreshCw className="h-4 w-4"/>}
        </Button>
      </div>}

      {/* Tabs */}
      <div className="flex rounded-full bg-muted/30 p-0.5">
        {(["all", "image", "file"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full py-1.5 text-xs transition ${
              tab === t ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "all" ? "All" : t === "image" ? "Images" : "Files"}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex h-32 items-center justify-center text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-muted/20 px-4 py-10 text-center text-sm text-muted-foreground">
          Nothing here yet. Upload a file or create an image — it will show up here.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-muted/30 divide-y divide-border/30">
          {shown.map((f) => (
            <div key={f.id} className="flex items-center gap-3 px-3 py-2.5">
              <button
                type="button"
                onClick={() => void openFile(f)}
                className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/60 text-muted-foreground"
              >
                {f.kind === "image" && thumbs[f.id] ? (
                  <img src={thumbs[f.id]} alt={f.name} className="h-full w-full object-cover" />
                ) : f.kind === "image" ? (
                  <ImageIcon className="h-5 w-5" />
                ) : (
                  <FileText className="h-5 w-5" />
                )}
              </button>
              <button type="button" onClick={() => void openFile(f)} className="min-w-0 flex-1 text-left">
                <div className="truncate text-sm text-foreground">{f.name}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(f.created_at).toLocaleDateString()}{f.size ? ` · ${prettySize(f.size)}` : ""}
                </div>
              </button>
              {confirmId === f.id ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button type="button" onClick={() => setConfirmId(null)}
                    className="rounded-full bg-muted/60 px-2.5 py-1 text-xs text-foreground">Cancel</button>
                  <button type="button" disabled={busy} onClick={() => void remove(f)}
                    className="rounded-full bg-[color:var(--jarvis-red)] px-2.5 py-1 text-xs font-medium text-background disabled:opacity-60">Delete</button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void openFile(f)}
                    aria-label={`Open ${f.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted/60 hover:text-foreground"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(f.id)}
                    aria-label={`Delete ${f.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-[color:var(--jarvis-red)]/10 hover:text-[color:var(--jarvis-red)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="px-2 text-xs leading-relaxed text-muted-foreground">
        Documents you upload are also added to AURA's knowledge so it can answer from them. Max 25 MB per file.
      </p>
    </div>
  );
}

export function AuraStorageSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex h-[88vh] flex-col rounded-t-3xl border-t border-border/40 bg-[oklch(0.13_0.006_265/0.98)] p-0 backdrop-blur-xl [&>button:first-of-type]:hidden"
      >
        <div className="relative mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <SheetHeader className="shrink-0 px-5 pb-3 pt-3 text-left">
          <div className="flex items-center gap-2">
            <SheetTitle className="flex-1 text-lg font-semibold text-foreground">Storage</SheetTitle>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close storage"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-muted/40 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">Your uploaded files and created images.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6">
          <StoragePanel active={open} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
