/** Motion pieces shared by the Sky Cloud page and the download page: the moving light behind the top of the page, reveal on scroll, a light that follows the mouse over a card, and Sky Cloud's pointer. */
import { Fragment, useEffect, useId, useRef, type CSSProperties, type PointerEvent } from "react";

const RIBBONS = [
  { y: 0.26, a: 0.1, k: 1.3, s: 0.21, w: 0.2, from: "#ff4a0a", to: "#ff7a2f" },
  { y: 0.44, a: 0.13, k: 0.9, s: -0.16, w: 0.16, from: "#ff7a2f", to: "#ffc24b" },
  { y: 0.6, a: 0.09, k: 1.7, s: 0.27, w: 0.12, from: "#ff3d6e", to: "#ff7a2f" },
  { y: 0.16, a: 0.07, k: 2.1, s: -0.3, w: 0.08, from: "#ffb070", to: "#ff3d6e" },
] as const;

/** Slow ribbons of warm light. Painted small and blurred by the stylesheet, so it costs very little; it rests while off screen. */
export function SkyAurora() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, seen = true;
    const draw = (now: number) => {
      const W = el.width, H = el.height, t = now / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.globalAlpha = 0.6;
      RIBBONS.forEach((r, i) => {
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, `${r.from}00`); g.addColorStop(0.25, r.from); g.addColorStop(0.7, r.to); g.addColorStop(1, `${r.to}00`);
        ctx.strokeStyle = g; ctx.lineWidth = H * r.w * (0.8 + 0.2 * Math.sin(t * 0.5 + i));
        ctx.beginPath();
        for (let n = 0; n <= 24; n++) {
          const u = n / 24, y = H * (r.y + r.a * Math.sin(u * 6.283 * r.k + t * r.s * 3) + r.a * 0.5 * Math.sin(u * 9 - t * r.s * 2 + i));
          if (n) ctx.lineTo(u * W, y); else ctx.moveTo(0, y);
        }
        ctx.stroke();
      });
    };
    const size = () => { el.width = Math.max(40, Math.round(el.clientWidth / 6)); el.height = Math.max(30, Math.round(el.clientHeight / 6)); draw(last || 4000); };
    const loop = (now: number) => {
      if (!seen) { raf = 0; return; }
      if (now - last > 32) { last = now; draw(now); }
      raf = requestAnimationFrame(loop);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    if (still) return () => ro.disconnect();
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); });
    io.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  return <canvas ref={ref} className="sp-aurora" aria-hidden="true" />;
}

/** Everything marked data-rise inside the page comes into view as you scroll to it. Without scripts nothing is hidden. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-rise], [data-draw]")];
    // What is already on screen stays put: only what lies below gets hidden and revealed.
    const below = items.filter((el) => { if (el.getBoundingClientRect().top < window.innerHeight * 0.92) { el.setAttribute("data-in", ""); return false; } return true; });
    root.classList.add("sp-armed");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.setAttribute("data-in", ""); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -7% 0px", threshold: 0.06 });
    below.forEach((el) => io.observe(el));
    return () => { io.disconnect(); root.classList.remove("sp-armed"); };
  }, []);
  return ref;
}

/** A soft light follows the mouse across a card. */
export const spot = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
};

/** A custom property for the stylesheet, such as a place in a sequence. */
export const at = (i: number, name = "--i") => ({ [name]: i }) as CSSProperties;

/** A headline whose words arrive one after another. */
export function Words({ text, from = 0, className }: { text: string; from?: number; className?: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <Fragment key={`${w}${i}`}><span className={className ? `sp-w ${className}` : "sp-w"} style={at(from + i)}>{w}</span>{" "}</Fragment>
      ))}
    </>
  );
}

/** Sky Cloud's own pointer, the same shape it has on the real screen: a soft rounded arrowhead on a small cloud of orange light. */
export function SkyPointer() {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" style={{ overflow: "visible" }}>
      <defs>
        <radialGradient id={`${id}c`}><stop offset="0" stopColor="#ffe9d2" /><stop offset="0.5" stopColor="#ff8a3d" /><stop offset="1" stopColor="#ff5a14" /></radialGradient>
        <linearGradient id={`${id}p`} x1="0.1" y1="0.1" x2="0.75" y2="0.75"><stop offset="0" stopColor="#ffb26b" /><stop offset="0.45" stopColor="#ff6a1c" /><stop offset="1" stopColor="#c93400" /></linearGradient>
        <filter id={`${id}b`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6" /></filter>
      </defs>
      <g fill={`url(#${id}c)`} filter={`url(#${id}b)`} opacity="0.6"><circle cx="17" cy="17" r="10" /><circle cx="17" cy="6.5" r="7.5" /><circle cx="26.1" cy="11.7" r="7.5" /><circle cx="26.1" cy="22.3" r="7.5" /><circle cx="17" cy="27.5" r="7.5" /><circle cx="7.9" cy="22.3" r="7.5" /><circle cx="7.9" cy="11.7" r="7.5" /></g>
      {/* The tip, at the top left, is the exact spot. */}
      <path d="M6.6 6.6 L27.4 13.2 L18.8 18.8 L13.2 27.4 Z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
      <path d="M6.6 6.6 L27.4 13.2 L18.8 18.8 L13.2 27.4 Z" fill={`url(#${id}p)`} stroke={`url(#${id}p)`} strokeWidth="3.2" strokeLinejoin="round" />
    </svg>
  );
}
