/**
 * The Sky Cloud bar: one glass pill that floats at the top of the screen. Pure view; the session lives in the hook.
 * What it is doing is shown twice over: the mark on the left moves differently in every state, and the badge names it.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AudioLines, Mic, Square, X } from "lucide-react";

export type SkyBarState = "idle" | "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "working" | "held" | "review" | "error";
export type SkyBarView = {
  state: SkyBarState;
  /** One short line under the orb: Listening, Working, or what it is doing right now. */
  status: string;
  voice: boolean;
  /** A task is running: Stop is shown. */
  working: boolean;
  reply: string;
  error: string | null;
  review: { text: string; reason: string } | null;
};
type Props = {
  view: SkyBarView;
  /** Typing shows the text field; voice shrinks the bar to the orb and its status. */
  typing: boolean;
  onTyping: (on: boolean) => void;
  onSend: (text: string) => void;
  onVoice: () => void;
  onStop: () => void;
  onMinimize: () => void;
  onReview: (ok: boolean) => void;
  /** The walkthrough on the Sky Cloud page shows the same bar with nothing behind it. */
  preview?: boolean;
};

// The bar window has no title bar: the pill itself is what you drag. Controls opt out.
const drag = { WebkitAppRegion: "drag" } as CSSProperties;
const still = { WebkitAppRegion: "no-drag" } as CSSProperties;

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
  return (
    <div className="sky-barwrap">
      <div className="sky-bar" data-state={view.state} data-typing={typing} style={preview ? undefined : drag}>
        <span className="sky-glyph" data-state={view.state} aria-hidden="true"><i /><i /><i /><i /><i /></span>
        {typing ? (
          <form className="sky-field" onSubmit={submit} style={still}>
            <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Control computer" aria-label="Tell Sky Cloud what to do" autoComplete="off" spellCheck={false} maxLength={1000} readOnly={preview} />
            <span className="sky-chip" data-state={view.state} role="status"><span key={view.status} className="sky-status">{view.status}</span></span>
          </form>
        ) : (
          <button type="button" className="sky-compact" data-state={view.state} onClick={() => onTyping(true)} style={still} aria-label={`${view.status}. Open the text field`}>
            <span key={view.status} className="sky-status" role="status">{view.status}</span>
          </button>
        )}
        {view.working && (
          <button type="button" className="sky-stop" onClick={onStop} style={still}><Square className="h-3 w-3" fill="currentColor" aria-hidden="true" />Stop</button>
        )}
        <button type="button" className="sky-round" data-on={view.voice} onClick={onVoice} style={still} aria-pressed={view.voice}
          aria-label={view.voice ? "End voice" : "Start talking"} title={view.voice ? "End voice (Ctrl + D)" : "Talk (Ctrl + D)"}>
          {view.voice ? <AudioLines className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button type="button" className="sky-x" onClick={onMinimize} style={still} aria-label="Minimize Sky Cloud" title="Minimize"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
      </div>
      {view.review ? (
        <div className="sky-panel sky-review" role="alertdialog" aria-label="A review is pending">
          <p><b>A review is pending.</b> {view.review.text}</p>
          <p className="sky-dim">{view.review.reason} Press Enter or Continue when ready.</p>
          <div className="sky-row">
            <button type="button" className="sky-go" onClick={() => onReview(true)}>Continue</button>
            <button type="button" className="sky-quiet" onClick={() => onReview(false)}>Cancel</button>
          </div>
        </div>
      ) : view.error ? (
        <div className="sky-panel sky-alert" role="alert">{view.error}</div>
      ) : view.reply ? (
        <div className="sky-panel" aria-live="polite">{view.reply}</div>
      ) : null}
    </div>
  );
}
