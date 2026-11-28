import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, Maximize2, MousePointer2, Pause, Play, Radio, Send, Sparkles, Square, X } from "lucide-react";
import type { OperatorFrame, OperatorView } from "@/lib/operatorClient";

const host = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
const ACT: Record<string, string> = { click: "Clicking", type: "Typing", fill: "Filling", select: "Choosing" };

type Props = {
  view: OperatorView;
  onStop?: () => void;
  /** Take the wheel mid-task (same cloud browser). */
  onGrab?: () => void;
  /** Redirect AURA mid-task with a new instruction. */
  onSteer?: (text: string) => void;
};

/**
 * Live view of AURA's cloud browser: every screen it sees, a copper cursor on the exact
 * element it's about to touch, its reasoning as a caption, a scrubbable timeline and replay.
 */
export function OperatorLiveScreen(props: Props) {
  const { view } = props;
  const frames = view.frames ?? [];
  const [pin, setPin] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [big, setBig] = useState(false);

  // Replay: walk the timeline once, then return to the latest screen.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setPin((p) => {
        const next = (p ?? -1) + 1;
        if (next >= frames.length) { setPlaying(false); return null; }
        return next;
      });
    }, 1300);
    return () => clearInterval(t);
  }, [playing, frames.length]);

  if (!frames.length) return null;
  const idx = pin === null ? frames.length - 1 : Math.max(0, Math.min(pin, frames.length - 1));
  const live = view.running && pin === null;
  const shared = { ...props, frames, idx, live, playing, setPin, setPlaying };

  return (
    <>
      <Screen {...shared} onExpand={() => setBig(true)} />
      {big && createPortal(
        <div className="fixed inset-0 z-[190] flex flex-col bg-background/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Watch AURA work">
          <div className="flex items-center gap-3 border-b border-primary/25 bg-card px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-primary">AURA Web Operator · watching</div>
              <p className="mt-0.5 truncate font-serif text-base text-foreground">{view.goal}</p>
            </div>
            <button type="button" aria-label="Close" onClick={() => setBig(false)} className="rounded-full p-1.5 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="mx-auto max-w-5xl"><Screen {...shared} large /></div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function Screen({ frames, idx, live, playing, setPin, setPlaying, view, onStop, onGrab, onSteer, onExpand, large }: Props & {
  frames: OperatorFrame[]; idx: number; live: boolean; playing: boolean;
  setPin: (f: number | null | ((p: number | null) => number | null)) => void; setPlaying: (p: boolean) => void;
  onExpand?: () => void; large?: boolean;
}) {
  const f = frames[idx];
  const [say, setSay] = useState("");
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { if (live) strip.current?.scrollTo({ left: strip.current.scrollWidth, behavior: "smooth" }); }, [frames.length, live]);
  const canSteer = view.running && !!view.checkpoint;
  const caption = (live ? view.thought : f.thought) || f.status;
  const box = f.focus;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background/60">
      {/* Browser chrome */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex gap-1"><span className="h-2 w-2 rounded-full bg-primary/70" /><span className="h-2 w-2 rounded-full bg-muted-foreground/30" /><span className="h-2 w-2 rounded-full bg-muted-foreground/30" /></span>
        <span className="min-w-0 flex-1 truncate rounded-md bg-muted/50 px-2 py-0.5">{host(f.url) || host(view.url) || "cloud browser"}</span>
        {live ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-primary/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-primary">
            <Radio className="h-3 w-3 animate-pulse" /> Live
          </span>
        ) : (
          <span className="rounded-full border border-border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em] tabular-nums">
            {playing ? `Replay ${idx + 1}/${frames.length}` : view.running || idx < frames.length - 1 ? `Step ${idx + 1}/${frames.length}` : `Finished · ${frames.length} screens`}
          </span>
        )}
        {onExpand && (
          <button type="button" aria-label="Watch full screen" onClick={onExpand} className="rounded p-0.5 hover:text-foreground"><Maximize2 className="h-3.5 w-3.5" /></button>
        )}
      </div>

      {/* Screen + AURA's cursor */}
      <div className={large ? "flex justify-center bg-background" : ""}>
        <div className="relative block w-full overflow-hidden">
          <img key={f.shot.length + idx} src={f.shot} alt={`Cloud browser: ${f.status}`}
            className={`block w-full animate-in fade-in duration-500 ${large ? "h-auto" : "h-auto max-h-80 object-cover object-top"}`} />
          {box && (
            <>
              <div className="pointer-events-none absolute rounded-md border-2 border-primary shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_22%,transparent)] transition-all duration-500"
                style={{ left: `${box[0]}%`, top: `${box[1]}%`, width: `${Math.max(box[2], 1.5)}%`, height: `${Math.max(box[3], 1.5)}%` }}>
                <span className="absolute inset-0 animate-ping rounded-md border border-primary/60" />
              </div>
              {/* Near the right edge the label sits left of the cursor so it never leaves the screen. */}
              <div className={`pointer-events-none absolute flex items-center gap-1 transition-all duration-700 ease-out ${box[0] + box[2] / 2 > 65 ? "-translate-x-full flex-row-reverse" : ""}`}
                style={{ left: `${Math.min(96, box[0] + box[2] / 2)}%`, top: `${Math.min(90, box[1] + box[3] / 2)}%` }}>
                <MousePointer2 className={`h-5 w-5 fill-primary text-primary-foreground drop-shadow ${box[0] + box[2] / 2 > 65 ? "-scale-x-100" : ""}`} />
                {f.act && ACT[f.act] && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground shadow">{ACT[f.act]}</span>}
              </div>
            </>
          )}
          {view.running && live && <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary/70" />}
        </div>
      </div>

      {/* Live caption: what AURA is thinking */}
      <div className="flex items-start gap-1.5 border-t border-border px-3 py-2 text-[12px] leading-snug">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="min-w-0 text-foreground/90">{caption}</span>
      </div>

      {/* Timeline */}
      {frames.length > 1 && (
        <div className="flex items-center gap-2 border-t border-border px-2 py-2">
          <button type="button" aria-label={playing ? "Pause replay" : "Replay"} onClick={() => { if (playing) setPlaying(false); else { setPin(0); setPlaying(true); } }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground">
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <div ref={strip} className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto scrollbar-none">
            {frames.map((x, k) => (
              <button key={k} type="button" onClick={() => { setPlaying(false); setPin(k === frames.length - 1 ? null : k); }} title={x.status}
                className={`relative h-10 w-16 shrink-0 overflow-hidden rounded-md border transition ${k === idx ? "border-primary ring-1 ring-primary" : "border-border opacity-60 hover:opacity-100"}`}>
                <img src={x.shot} alt="" className="h-full w-full object-cover object-top" />
                {x.focus && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" />}
              </button>
            ))}
          </div>
          {!live && view.running && (
            <button type="button" onClick={() => { setPlaying(false); setPin(null); }} className="shrink-0 rounded-full border border-primary/50 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-primary">Live</button>
          )}
        </div>
      )}

      {/* Steer while it works */}
      {canSteer && (onSteer || onGrab) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-2 py-2">
          {onSteer && (
            <form className="flex min-w-[12rem] flex-1 items-center gap-1 rounded-full border border-border bg-background px-3 py-1"
              onSubmit={(e) => { e.preventDefault(); const t = say.trim(); if (t) { onSteer(t); setSay(""); } }}>
              <input value={say} onChange={(e) => setSay(e.target.value)} maxLength={300} placeholder="Tell AURA something… (e.g. choose the cheaper one)"
                aria-label="New instruction for AURA" className="min-w-0 flex-1 bg-transparent py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground" />
              <button type="submit" aria-label="Send instruction" disabled={!say.trim()} className="text-primary disabled:opacity-40"><Send className="h-3.5 w-3.5" /></button>
            </form>
          )}
          {onGrab && (
            <button type="button" onClick={onGrab} className="inline-flex items-center gap-1 rounded-full border border-primary/50 px-3 py-1.5 text-xs text-foreground">
              <Hand className="h-3.5 w-3.5 text-primary" /> Take control
            </button>
          )}
          {large && onStop && (
            <button type="button" onClick={onStop} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
              <Square className="h-3 w-3" /> Stop
            </button>
          )}
        </div>
      )}
    </div>
  );
}
