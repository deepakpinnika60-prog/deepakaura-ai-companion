/** Sky Cloud ink: where marks land on a letterboxed frame and how they are drawn. Browser canvas only. */
import type { SkyMark } from "./skyProtocol";

export type Rect = { x: number; y: number; w: number; h: number };
export const SKY_COLORS = { guide: "#62d6ff", act: "#ffae5c", text: "#06131c" } as const;
const FADE_IN = 160, FADE_OUT = 700, STROKE_MS = 520;

/** The area a frame of srcW×srcH occupies when fitted whole inside boxW×boxH. */
export function fitRect(srcW: number, srcH: number, boxW: number, boxH: number): Rect {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) return { x: 0, y: 0, w: Math.max(0, boxW), h: Math.max(0, boxH) };
  const scale = Math.min(boxW / srcW, boxH / srcH);
  const w = srcW * scale, h = srcH * scale;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

/** 0 before birth and after expiry; eases in and out in between. */
export function markAlpha(m: SkyMark, now: number): number {
  const age = now - m.born;
  if (age < 0 || age >= m.ttl) return 0;
  return Math.min(1, age / FADE_IN, (m.ttl - age) / FADE_OUT);
}

export const liveMarks = (marks: SkyMark[], now: number) => marks.filter((m) => now - m.born < m.ttl);

/** The source rectangle (in frame pixels) of a zoomed view centred on a mark, kept inside the frame. */
export function lensRect(m: { x: number; y: number }, frameW: number, frameH: number, viewW: number, viewH: number, zoom = 1.6): Rect {
  const w = Math.min(frameW, viewW / zoom), h = Math.min(frameH, viewH / zoom);
  const x = Math.min(Math.max(0, m.x * frameW - w / 2), Math.max(0, frameW - w));
  const y = Math.min(Math.max(0, m.y * frameH - h / 2), Math.max(0, frameH - h));
  return { x, y, w, h };
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, bounds: Rect) {
  ctx.font = "600 12px Inter, system-ui, sans-serif";
  const w = Math.min(260, ctx.measureText(text).width + 16), h = 22;
  let lx = x + 14, ly = y - h - 12;
  if (lx + w > bounds.x + bounds.w) lx = x - w - 14;
  if (ly < bounds.y) ly = y + 14;
  lx = Math.max(bounds.x + 2, lx);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(lx, ly, w, h, 6);
  ctx.fill();
  ctx.fillStyle = SKY_COLORS.text;
  ctx.textBaseline = "middle";
  ctx.fillText(text, lx + 8, ly + h / 2 + 0.5, w - 16);
}

/** Draws every living mark into `rect` (the on-canvas area of the frame). */
export function drawMarks(ctx: CanvasRenderingContext2D, marks: SkyMark[], now: number, rect: Rect) {
  for (const m of marks) {
    const alpha = markAlpha(m, now);
    if (alpha <= 0) continue;
    const color = SKY_COLORS[m.tone];
    const px = rect.x + m.x * rect.w, py = rect.y + m.y * rect.h;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    if (m.kind === "point") {
      const pulse = ((now - m.born) % 1400) / 1400;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = alpha * (1 - pulse);
      ctx.beginPath(); ctx.arc(px, py, 15 + pulse * 26, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
    } else if (m.kind === "box") {
      const w = (m.w ?? 0) * rect.w, h = (m.h ?? 0) * rect.h;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(px - 4, py - 4, w + 8, h + 8, 8); ctx.stroke();
      ctx.globalAlpha = alpha * 0.1;
      ctx.fill();
    } else if (m.path && m.path.length >= 4) {
      const pts: [number, number][] = [];
      for (let i = 0; i + 1 < m.path.length; i += 2) pts.push([rect.x + (m.path[i] ?? 0) * rect.w, rect.y + (m.path[i + 1] ?? 0) * rect.h]);
      const progress = Math.min(1, (now - m.born) / STROKE_MS);
      ctx.lineWidth = 3.5;
      if (m.kind === "circle") {
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const rx = Math.max(14, (Math.max(...xs) - Math.min(...xs)) / 2 + 8), ry = Math.max(14, (Math.max(...ys) - Math.min(...ys)) / 2 + 8);
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress); ctx.stroke();
      } else {
        // The pen travels along the path, so the stroke is seen being drawn.
        let total = 0;
        const seg = pts.slice(1).map((p, i) => { const q = pts[i] ?? p; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); total += d; return d; });
        let left = total * progress, end = pts[0] ?? [px, py], prev = end;
        ctx.beginPath(); ctx.moveTo(end[0], end[1]);
        for (let i = 1; i < pts.length && left > 0; i++) {
          const a = pts[i - 1] ?? end, b = pts[i] ?? end, d = seg[i - 1] ?? 0;
          const t = d > 0 ? Math.min(1, left / d) : 1;
          prev = a; end = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          ctx.lineTo(end[0], end[1]);
          left -= d;
        }
        ctx.stroke();
        if (m.kind === "arrow" && progress >= 1) {
          const ang = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
          ctx.beginPath();
          ctx.moveTo(end[0], end[1]);
          ctx.lineTo(end[0] - 14 * Math.cos(ang - 0.45), end[1] - 14 * Math.sin(ang - 0.45));
          ctx.moveTo(end[0], end[1]);
          ctx.lineTo(end[0] - 14 * Math.cos(ang + 0.45), end[1] - 14 * Math.sin(ang + 0.45));
          ctx.stroke();
        }
      }
    }
    ctx.shadowBlur = 0;
    if (m.label) label(ctx, m.label, px, py, color, rect);
    ctx.restore();
  }
}
