import { useEffect, useRef, type RefObject } from "react";
import type { ScreenFeed } from "@/lib/skycloud/skyCapture";
import { drawMarks, fitRect, lensRect, liveMarks } from "@/lib/skycloud/skyInk";
import type { SkyMark } from "@/lib/skycloud/skyProtocol";

type Shared = { feed: RefObject<ScreenFeed | null>; marks: RefObject<SkyMark[]> };

/** Draw loop bound to the window that owns the canvas (the floating bar has its own). */
function useCanvasLoop(ref: RefObject<HTMLCanvasElement | null>, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const canvas = ref.current;
    const win = canvas?.ownerDocument.defaultView;
    if (!canvas || !win) return;
    let raf = 0;
    const tick = () => {
      const box = canvas.getBoundingClientRect(), dpr = Math.min(2, win.devicePixelRatio || 1);
      const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
      if (w && h) {
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext("2d");
        if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, box.width, box.height); drawRef.current(ctx, box.width, box.height); }
      }
      raf = win.requestAnimationFrame(tick);
    };
    raf = win.requestAnimationFrame(tick);
    return () => win.cancelAnimationFrame(raf);
  }, [ref]);
}

/** The shared screen with Sky Cloud's ink on top. */
export function SkyStage({ feed, marks, onFrozen }: Shared & { onFrozen?: (frozen: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useRef<HTMLCanvasElement | null>(null);
  const copied = useRef(0);
  const frozen = useRef(false);
  useCanvasLoop(ref, (ctx, w, h) => {
    const f = feed.current;
    if (!f?.active || !f.width) return;
    // Sharing the whole screen while this window is in front would show a screen inside a screen:
    // keep the last frame from before the user came back instead.
    const freeze = f.surface() === "monitor" && document.hasFocus() && copied.current > 0;
    if (freeze !== frozen.current) { frozen.current = freeze; onFrozen?.(freeze); }
    const copy = (still.current ??= document.createElement("canvas"));
    if (!freeze && copied.current !== f.frameAt) {
      copy.width = f.width; copy.height = f.height;
      copy.getContext("2d")?.drawImage(f.canvas, 0, 0);
      copied.current = f.frameAt;
    }
    if (!copy.width) return;
    const rect = fitRect(copy.width, copy.height, w, h);
    ctx.drawImage(copy, rect.x, rect.y, rect.w, rect.h);
    drawMarks(ctx, liveMarks(marks.current ?? [], performance.now()), performance.now(), rect);
  });
  return <canvas ref={ref} data-testid="sky-stage" className="h-full w-full" aria-label="Your shared screen with Sky Cloud's marks" />;
}

/** A zoomed view around the newest mark, for the small floating bar. */
export function SkyLens({ feed, marks }: Shared) {
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvasLoop(ref, (ctx, w, h) => {
    const f = feed.current;
    if (!f?.active || !f.width) return;
    const now = performance.now();
    const alive = liveMarks(marks.current ?? [], now);
    const focus = alive[alive.length - 1];
    if (!focus) {
      const rect = fitRect(f.width, f.height, w, h);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(f.canvas, rect.x, rect.y, rect.w, rect.h);
      ctx.globalAlpha = 1;
      return;
    }
    const src = lensRect(focus, f.width, f.height, w, h);
    const scale = Math.min(w / src.w, h / src.h);
    const ox = (w - src.w * scale) / 2, oy = (h - src.h * scale) / 2;
    ctx.drawImage(f.canvas, src.x, src.y, src.w, src.h, ox, oy, src.w * scale, src.h * scale);
    drawMarks(ctx, alive, now, { x: ox - src.x * scale, y: oy - src.y * scale, w: f.width * scale, h: f.height * scale });
  });
  return <canvas ref={ref} data-testid="sky-lens" className="h-full w-full" aria-label="Close-up of where Sky Cloud is pointing" />;
}
