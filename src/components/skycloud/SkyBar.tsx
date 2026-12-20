/**
 * The Sky Cloud dock: a pill of dark glass at the top of the screen. Its orb is alive and shows the state,
 * a ring of light runs round the pill while Sky Cloud is busy, and the line next to the orb says the same
 * thing in words. Pure view; the session lives in the hook.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AudioLines, ArrowUp, Hand, Mic, Pause, Play, ShieldAlert, Square, TriangleAlert, X } from "lucide-react";
import { SkyOrb } from "./SkyOrb";

export type SkyBarState = "idle" | "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "working" | "held" | "paused" | "review" | "error";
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
  /** `onScreen`: the AURA app shows its own card for the step; only a click on that card approves it. */
  review: { text: string; reason: string; onScreen?: boolean } | null;
  /** Which of Sky Cloud's agents is at work, in a word. */
  agent?: string;
  /** The user paused the task: Resume is shown. */
  paused?: boolean;
};
type Props = {
  view: SkyBarView;
  /** Typing shows the text field; voice shrinks the dock to its orb and the status line. */
  typing: boolean;
  onTyping: (on: boolean) => void;
  onSend: (text: string) => void;
  onVoice: () => void;
  onStop: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onMinimize: () => void;
  onReview: (ok: boolean) => void;
  /** The demo on the Sky Cloud and download pages shows the same dock with nothing behind it. */
  preview?: boolean;
};

// The dock's window has no title bar: the dock itself is what you drag. Controls opt out.
const drag = { WebkitAppRegion: "drag" } as CSSProperties;
const still = { WebkitAppRegion: "no-drag" } as CSSProperties;

/** A little moving sign next to the words: sound bars while a voice is heard or speaking, dots while it thinks. */
function Signal({ state }: { state: SkyBarState }) {
  if (state === "hearing" || state === "speaking") return <span className="sc-eq" data-state={state} aria-hidden="true"><i /><i /><i /><i /><i /></span>;
  if (state === "thinking" || state === "connecting") return <span className="sc-think" aria-hidden="true"><i /><i /><i /></span>;
  return null;
}

export function SkyBar({ view, typing, onTyping, onSend, onVoice, onStop, onPause, onResume, onMinimize, onReview, preview }: Props) {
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
    <div className="sc-wrap">
      <div className="sc-pill" data-state={view.state} data-typing={typing} style={preview ? undefined : drag}>
        <i className="sc-aura" aria-hidden="true" />
        <span className="sc-orb" aria-hidden="true">
          <SkyOrb state={view.state} />
          {view.state === "working" && steps > 0 ? <b key={steps}>{steps > 99 ? "99" : steps}</b>
            : view.state === "held" ? <em><Hand /></em>
            : view.state === "review" ? <em data-tone="gold"><ShieldAlert /></em>
            : view.state === "error" ? <em data-tone="red"><TriangleAlert /></em> : null}
        </span>
        {typing ? (
          <form className="sc-body" onSubmit={submit} style={still}>
            <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What should I do on this computer?" aria-label="Tell Sky Cloud what to do" autoComplete="off" spellCheck={false} maxLength={1000} readOnly={preview} />
            {quiet
              ? draft.trim() && <button type="submit" className="sc-send" aria-label="Send"><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
              : <span className="sc-tag" data-state={view.state} role="status"><span key={view.status}>{view.status}</span></span>}
          </form>
        ) : (
          <button type="button" className="sc-body sc-line" data-state={view.state} onClick={() => onTyping(true)} style={still} aria-label={`${view.status}. Open the text field`}>
            <span key={view.status} className="sc-now" role="status">{view.agent && view.working ? <i className="sc-who">{view.agent}</i> : null}{view.status}</span>
          </button>
        )}
        <Signal state={view.state} />
        {view.working && (view.paused ? onResume : onPause) && (
          <button type="button" className="sc-hold" onClick={view.paused ? onResume : onPause} style={still} aria-label={view.paused ? "Resume the task" : "Pause the task"} title={view.paused ? "Resume" : "Pause"}>
            {view.paused ? <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />}
          </button>
        )}
        {view.working && (
          <button type="button" className="sc-stop" onClick={onStop} style={still}><Square className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true" />Stop</button>
        )}
        <button type="button" className="sc-mic" data-on={view.voice} onClick={onVoice} style={still} aria-pressed={view.voice}
          aria-label={view.voice ? "End voice" : "Start talking"} title={view.voice ? "End voice (Ctrl + D)" : "Talk (Ctrl + D)"}>
          {view.voice ? <AudioLines className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button type="button" className="sc-x" onClick={onMinimize} style={still} aria-label="Minimize Sky Cloud" title="Minimize"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
      </div>
      {view.review ? (
        <div className="sc-sheet sc-ask" role="alertdialog" aria-label="Approve this step">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <div>
            <p><b>Approve this step?</b> {view.review.text}</p>
            <p className="sc-soft">{view.review.reason}</p>
            {view.review.onScreen ? (
              <div className="sc-pair">
                <span className="sc-where">Answer on the card on your screen.</span>
                <button type="button" className="sc-no" onClick={() => onReview(false)}>Skip<kbd>Esc</kbd></button>
              </div>
            ) : (
              <div className="sc-pair">
                <button type="button" className="sc-yes" onClick={() => onReview(true)}>Do it<kbd>Enter</kbd></button>
                <button type="button" className="sc-no" onClick={() => onReview(false)}>Skip<kbd>Esc</kbd></button>
              </div>
            )}
          </div>
        </div>
      ) : view.error ? (
        <div className="sc-sheet sc-bad" role="alert"><TriangleAlert className="h-4 w-4" aria-hidden="true" /><p>{view.error}</p></div>
      ) : view.reply ? (
        <div className="sc-sheet sc-said" aria-live="polite"><p>{view.reply}</p></div>
      ) : null}
    </div>
  );
}
