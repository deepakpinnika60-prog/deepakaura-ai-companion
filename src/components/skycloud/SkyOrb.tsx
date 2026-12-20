/**
 * Sky Cloud's orb: a small ball of moving light, painted on a canvas. It is the one face of Sky Cloud
 * everywhere (dock, pages, demo) and shows what it is doing without a word: it breathes when idle,
 * grows spokes while it hears you, sends out rings while it speaks and spins arcs while it thinks or works.
 */
import { useEffect, useRef } from "react";
import type { SkyBarState } from "./SkyBar";

type Look = { energy: number; spin: number; bars: number; rings: number; arcs: number; tone: keyof typeof TONES };
const TONES = {
  warm: ["#fff3e2", "#ff8a3d", "#e8380a"],
  gold: ["#fff8dc", "#ffc24b", "#d98500"],
  red: ["#ffe6e2", "#ff5a4f", "#a8160c"],
  calm: ["#f1e8e0", "#b98a63", "#5c3b25"],
} as const;
const LOOKS: Record<SkyBarState, Look> = {
  idle: { energy: 0.3, spin: 0.3, bars: 0, rings: 0, arcs: 0, tone: "warm" },
  listening: { energy: 0.5, spin: 0.4, bars: 0.3, rings: 0, arcs: 0, tone: "warm" },
  connecting: { energy: 0.6, spin: 2.6, bars: 0, rings: 0, arcs: 0.7, tone: "warm" },
  hearing: { energy: 1, spin: 0.6, bars: 1, rings: 0, arcs: 0, tone: "warm" },
  thinking: { energy: 0.8, spin: 3.4, bars: 0, rings: 0, arcs: 1, tone: "warm" },
  speaking: { energy: 0.9, spin: 0.5, bars: 0, rings: 1, arcs: 0, tone: "warm" },
  working: { energy: 1.25, spin: 5, bars: 0, rings: 0, arcs: 1, tone: "warm" },
  held: { energy: 0.08, spin: 0, bars: 0, rings: 0, arcs: 0, tone: "calm" },
  paused: { energy: 0.12, spin: 0, bars: 0, rings: 0.3, arcs: 0, tone: "calm" },
  review: { energy: 0.4, spin: 0.5, bars: 0, rings: 0.7, arcs: 0, tone: "gold" },
  error: { energy: 0.15, spin: 0, bars: 0, rings: 0, arcs: 0, tone: "red" },
};
const TAU = Math.PI * 2;
const SPOKES = 20;

type Live = { energy: number; bars: number; rings: number; arcs: number; flow: number; angle: number };

function paint(ctx: CanvasRenderingContext2D, s: number, v: Live, tone: Look["tone"]) {
  const [core, mid, edge] = TONES[tone];
  const c = s / 2, breathe = 1 + 0.05 * Math.sin(v.flow * 1.6), r = s * 0.27 * breathe;
  ctx.clearRect(0, 0, s, s);
  // The light it throws around itself.
  let g = ctx.createRadialGradient(c, c, r * 0.6, c, c, r * 1.75);
  g.addColorStop(0, `${mid}99`); g.addColorStop(1, `${mid}00`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, r * 1.75, 0, TAU); ctx.fill();
  // The ball, with three slow lights drifting inside it.
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.clip();
  g = ctx.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.1, c, c, r * 1.15);
  g.addColorStop(0, mid); g.addColorStop(1, edge);
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    const a = v.flow * (0.9 + i * 0.37) + i * 2.1, x = c + Math.cos(a) * r * 0.5, y = c + Math.sin(a * 1.3 + i) * r * 0.5;
    const b = ctx.createRadialGradient(x, y, 0, x, y, r * 0.95);
    b.addColorStop(0, `${core}${i === 0 ? "d0" : "70"}`); b.addColorStop(1, `${core}00`);
    ctx.fillStyle = b; ctx.fillRect(0, 0, s, s);
  }
  ctx.restore();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = Math.max(1, s * 0.014);
  ctx.beginPath(); ctx.arc(c, c, r - ctx.lineWidth, -2.7, -1); ctx.stroke();
  // Hearing: spokes that jump like a voice.
  if (v.bars > 0.02) {
    ctx.strokeStyle = core; ctx.lineWidth = Math.max(1.2, s * 0.03);
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * TAU + v.angle * 0.2;
      const lift = 0.5 + 0.5 * Math.sin(v.flow * 7 + i * 1.7) * Math.sin(v.flow * 4.3 + i * 0.6);
      const from = r * 1.2, to = from + r * (0.1 + 0.5 * lift) * v.bars;
      ctx.globalAlpha = Math.min(1, v.bars) * (0.45 + 0.55 * lift);
      ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * from, c + Math.sin(a) * from); ctx.lineTo(c + Math.cos(a) * to, c + Math.sin(a) * to); ctx.stroke();
    }
  }
  // Speaking: rings that leave it, one after another.
  if (v.rings > 0.02) {
    ctx.strokeStyle = mid; ctx.lineWidth = Math.max(1, s * 0.02);
    for (let i = 0; i < 2; i++) {
      const p = (v.flow * 0.55 + i * 0.5) % 1;
      ctx.globalAlpha = (1 - p) * v.rings;
      ctx.beginPath(); ctx.arc(c, c, r * (1.1 + 0.62 * p), 0, TAU); ctx.stroke();
    }
  }
  // Thinking and working: two arcs chasing each other round it.
  if (v.arcs > 0.02) {
    ctx.lineWidth = Math.max(1.4, s * 0.04);
    ctx.globalAlpha = v.arcs; ctx.strokeStyle = core;
    ctx.beginPath(); ctx.arc(c, c, r * 1.42, v.angle, v.angle + 1.5); ctx.stroke();
    ctx.globalAlpha = v.arcs * 0.55; ctx.strokeStyle = mid;
    ctx.beginPath(); ctx.arc(c, c, r * 1.42, v.angle + Math.PI, v.angle + Math.PI + 0.9); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function SkyOrb({ state, size = 46, className }: { state: SkyBarState; size?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const want = useRef<Look>(LOOKS[state]);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => { want.current = LOOKS[state]; redraw.current(); }, [state]);
  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(size * dpr); el.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const v: Live = { ...want.current, flow: 1.2, angle: -1 };
    if (still) {
      // One calm picture per state, redrawn only when the state changes.
      redraw.current = () => { const w = want.current; Object.assign(v, { energy: w.energy, bars: w.bars, rings: w.rings, arcs: w.arcs }); paint(ctx, size, v, w.tone); };
      redraw.current();
      return () => { redraw.current = () => {}; };
    }
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), w = want.current, k = Math.min(1, dt * 7);
      last = now;
      v.energy += (w.energy - v.energy) * k; v.bars += (w.bars - v.bars) * k; v.rings += (w.rings - v.rings) * k; v.arcs += (w.arcs - v.arcs) * k;
      v.flow += dt * (0.35 + v.energy * 1.3); v.angle += dt * w.spin;
      paint(ctx, size, v, w.tone);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size]);
  return <canvas ref={canvas} className={className} style={{ width: size, height: size }} aria-hidden="true" />;
}
