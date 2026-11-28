import { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";

/** Circle cropper: drag to position, slider to zoom, outputs a 256px JPEG. */
export function AvatarCropModal({ src, onCancel, onSave }: { src: string; onCancel: () => void; onSave: (dataUrl: string) => void }) {
  const SIZE = 260;
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => { const i = new Image(); i.onload = () => setImg(i); i.src = src; }, [src]);

  const rotated = rot % 180 !== 0;
  const w0 = img ? (rotated ? img.height : img.width) : 1;
  const h0 = img ? (rotated ? img.width : img.height) : 1;
  const base = SIZE / Math.min(w0, h0);

  const save = () => {
    if (!img) return;
    const out = 256, k = out / SIZE;
    const c = document.createElement("canvas"); c.width = c.height = out;
    const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.translate(out / 2 + off.x * k, out / 2 + off.y * k);
    ctx.rotate((rot * Math.PI) / 180);
    const s = base * zoom * k;
    ctx.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s);
    onSave(c.toDataURL("image/jpeg", 0.9));
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-6 bg-background/95 p-6 backdrop-blur">
      <h2 className="font-serif text-2xl text-foreground">Adjust photo</h2>
      <div
        className="relative touch-none overflow-hidden rounded-full border-2 border-aura bg-muted"
        style={{ width: SIZE, height: SIZE }}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) setOff({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }); }}
        onPointerUp={() => (drag.current = null)}
      >
        {img && (
          <img src={src} alt="Crop preview" draggable={false} className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
            style={{ width: img.width * base * zoom, height: img.height * base * zoom, transform: `translate(-50%,-50%) translate(${off.x}px,${off.y}px) rotate(${rot}deg)` }} />
        )}
      </div>
      <div className="flex w-full max-w-xs items-center gap-3">
        <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" className="flex-1 accent-[color:var(--aura-lav)]" />
        <button type="button" aria-label="Rotate" onClick={() => setRot((r) => (r + 90) % 360)} className="rounded-full bg-muted p-2.5 text-foreground"><RotateCw className="h-4 w-4" /></button>
      </div>
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="rounded-full bg-muted px-6 py-2.5 text-sm text-foreground">Cancel</button>
        <button type="button" onClick={save} className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">Save photo</button>
      </div>
    </div>
  );
}
