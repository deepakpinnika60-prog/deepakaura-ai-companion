/**
 * The Sky Cloud dock: a small dark slab at the top of the screen with a glowing core on its left.
 * Pure view; the session lives in the hook. The core shows the state (it breathes, ripples, spins or
 * counts steps), and the line next to it says the same thing in words.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AudioLines, CornerDownLeft, Hand, Mic, ShieldAlert, Square, TriangleAlert, X } from "lucide-react";

export type SkyBarState = "idle" | "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "working" | "held" | "review" | "error";
export type SkyBarView = {
  state: SkyBarState;
  /** One short line: Listening, Thinking, or what it is doing right now. */
  status: string;
  voice: boolean;
  /** A task is running: Stop is shown. */
  working: boolean;
  /** Actions done so far in the running task. */
  steps?: number;
  reply: string;
  error: string | null;
  review: { text: string; reason: string } | null;
};
type Props = {
  view: SkyBarView;
  /** Typing shows the text field; voice shrinks the dock to its core and the status line. */
  typing: boolean;
  onTyping: (on: boolean) => void;
  onSend: (text: string) => void;
  onVoice: () => void;
  onStop: () => void;
  onMinimize: () => void;
  onReview: (ok: boolean) => void;
  /** The demo on the Sky Cloud and download pages shows the same dock with nothing behind it. */
  preview?: boolean;
};

// The dock's window has no title bar: the dock itself is what you drag. Controls opt out.
const drag = { WebkitAppRegion: "drag" } as CSSProperties;
const still = { WebkitAppRegion: "no-drag" } as CSSProperties;

function Core({ state, steps }: { state: SkyBarState; steps: number }) {
  return (
    <span className="sk-core" data-state={state} aria-hidden="true">
      <i className="sk-core-halo" />
      <i className="sk-core-ring" />
      <i className="sk-core-sun" />
      {state === "working" && steps > 0 ? <b>{steps > 99 ? "99" : steps}</b>
        : state === "held" ? <Hand className="sk-core-icon" />
        : state === "review" ? <ShieldAlert className="sk-core-icon" />
        : state === "error" ? <TriangleAlert className="sk-core-icon" /> : null}
    </span>
  );
}

export function SkyBar({ view, typing, onTyping, onSend, onVoice, onStop, onMinimize, onReview, preview }: Props) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (typing && !preview) input.current?.focus(); }, [typing, preview]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    onSend(text);
  };
  const steps = view.steps ?? 0;
  const quiet = view.state === "idle" || (view.state === "listening" && !view.voice);
  return (
    <div className="sk-wrap">
      <div className="sk-dock" data-state={view.state} data-typing={typing} style={preview ? undefined : drag}>
        <Core state={view.state} steps={steps} />
        {typing ? (
          <form className="sk-body" onSubmit={submit} style={still}>
            <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What should I do on this computer?" aria-label="Tell Sky Cloud what to do" autoComplete="off" spellCheck={false} maxLength={1000} readOnly={preview} />
            {quiet
              ? draft.trim() && <button type="submit" className="sk-send" aria-label="Send"><CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" /></button>
              : <span className="sk-tag" data-state={view.state} role="status"><span key={view.status}>{view.status}</span></span>}
          </form>
        ) : (
          <button type="button" className="sk-body sk-line" data-state={view.state} onClick={() => onTyping(true)} style={still} aria-label={`${view.status}. Open the text field`}>
            <span key={view.status} className="sk-now" role="status">{view.status}</span>
          </button>
        )}
        {view.working && (
          <button type="button" className="sk-stop" onClick={onStop} style={still}><Square className="h-3 w-3" fill="currentColor" aria-hidden="true" />Stop</button>
        )}
        <button type="button" className="sk-mic" data-on={view.voice} onClick={onVoice} style={still} aria-pressed={view.voice}
          aria-label={view.voice ? "End voice" : "Start talking"} title={view.voice ? "End voice (Ctrl + D)" : "Talk (Ctrl + D)"}>
          {view.voice ? <AudioLines className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button type="button" className="sk-close" onClick={onMinimize} style={still} aria-label="Minimize Sky Cloud" title="Minimize"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
        <i className="sk-run" aria-hidden="true" />
      </div>
      {view.review ? (
        <div className="sk-sheet sk-ask" role="alertdialog" aria-label="Approve this step">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <div>
            <p><b>Approve this step?</b> {view.review.text}</p>
            <p className="sk-soft">{view.review.reason}</p>
            <div className="sk-pair">
              <button type="button" className="sk-yes" onClick={() => onReview(true)}>Do it<kbd>Enter</kbd></button>
              <button type="button" className="sk-no" onClick={() => onReview(false)}>Skip<kbd>Esc</kbd></button>
            </div>
          </div>
        </div>
      ) : view.error ? (
        <div className="sk-sheet sk-bad" role="alert"><TriangleAlert className="h-4 w-4" aria-hidden="true" /><p>{view.error}</p></div>
      ) : view.reply ? (
        <div className="sk-sheet sk-said" aria-live="polite"><p>{view.reply}</p></div>
      ) : null}
    </div>
  );
}
