import { useEffect, useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { deleteUpload, listUploads, type UploadItem } from "@/lib/uploadLibrary";

type Shown = UploadItem & { url: string };

function fmtSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function UploadsGrid() {
  const [items, setItems] = useState<Shown[]>([]);
  const [filter, setFilter] = useState<"all" | "images" | "files">("all");

  useEffect(() => {
    let urls: string[] = [];
    void listUploads().then((list) => {
      const shown = list.map((i) => ({ ...i, url: URL.createObjectURL(i.blob) }));
      urls = shown.map((s) => s.url);
      setItems(shown);
    });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const visible = items.filter((i) =>
    filter === "all" ? true : filter === "images" ? i.type.startsWith("image/") : !i.type.startsWith("image/"),
  );

  const remove = async (id: string) => {
    await deleteUpload(id);
    setItems((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="mb-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Your uploads</h3>
        <div className="flex gap-1 text-xs">
          {(["all", "images", "files"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-2.5 py-1 capitalize ${filter === f ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Photos, PDFs and documents you attach in chat will appear here. Saved only on this device.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {visible.map((i) => (
            <div key={i.id} className="group relative overflow-hidden rounded-xl border border-border bg-card">
              <a href={i.url} target="_blank" rel="noreferrer" className="block">
                {i.type.startsWith("image/") ? (
                  <img src={i.url} alt={i.name} className="aspect-square w-full object-cover" />
                ) : (
                  <div className="flex aspect-square flex-col items-center justify-center gap-1 bg-muted p-2">
                    <FileText className="h-8 w-8 text-primary" />
                    <span className="text-[10px] uppercase text-muted-foreground">
                      {i.name.split(".").pop()}
                    </span>
                  </div>
                )}
              </a>
              <div className="p-1.5">
                <p className="truncate text-xs text-foreground" title={i.name}>{i.name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {fmtSize(i.size)} · {new Date(i.ts).toLocaleDateString()}
                </p>
              </div>
              <div className="absolute right-1 top-1 flex gap-1">
                <a href={i.url} download={i.name} aria-label="Download" className="rounded-md bg-background/80 p-1 text-foreground backdrop-blur">
                  <Download className="h-3.5 w-3.5" />
                </a>
                <button type="button" aria-label="Delete" onClick={() => void remove(i.id)} className="rounded-md bg-background/80 p-1 text-destructive backdrop-blur">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
