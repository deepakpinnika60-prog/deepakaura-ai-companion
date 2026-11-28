import { useEffect, useState } from "react";

/** ChatGPT-style "Sketching it out" placeholder: animated dot grid + progress pill. */
export function ImageSketching() {
  const [pct, setPct] = useState(3);
  const [t, setT] = useState(0);
  useEffect(() => {
    const p = setInterval(() => setPct((v) => (v >= 95 ? v : v + Math.max(1, Math.round((95 - v) / 18)))), 600);
    const a = setInterval(() => setT((v) => v + 1), 90);
    return () => { clearInterval(p); clearInterval(a); };
  }, []);
  const cols = 18, rows = 24;
  return (
    <div className="w-full">
      <p className="mb-3 animate-pulse text-base text-muted-foreground">Sketching it out</p>
      <div className="relative aspect-[3/4] w-full max-w-[300px] overflow-hidden rounded-2xl bg-background">
        <div className="grid h-full w-full p-3" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols * rows }).map((_, i) => {
            const x = i % cols, y = Math.floor(i / cols);
            const wave = Math.sin((x + y) * 0.45 - t * 0.25) * 0.5 + 0.5;
            const edge = Math.min(x, y, cols - 1 - x, rows - 1 - y) / 4;
            const o = Math.min(1, edge) * (0.15 + wave * 0.85);
            return (
              <span key={i} className="flex items-center justify-center">
                <span className="h-[3px] w-[3px] rounded-full bg-primary" style={{ opacity: o }} />
              </span>
            );
          })}
        </div>
        <span className="absolute bottom-3 right-3 rounded-full border border-border bg-secondary px-3 py-1 text-sm text-foreground">
          {pct}%
        </span>
      </div>
    </div>
  );
}
