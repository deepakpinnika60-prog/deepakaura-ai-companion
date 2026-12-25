import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, ArrowRight, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { AuraMaxBrand } from "./AuraMaxBrand";
import type { AuraLiveSession, LiveState } from "@/lib/auraLive";

export function AuraMaxVoice({
  open,
  onClose,
  signedIn,
  onUse,
}: {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  onUse: (text: string) => void;
}) {
  const session = useRef<AuraLiveSession | null>(null);
  const generation = useRef(0);
  const [state, setState] = useState<LiveState>("closed");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [draft, setDraft] = useState("");
  const [caption, setCaption] = useState("");
  const stop = () => {
    generation.current++;
    session.current?.close();
    session.current = null;
    setState("closed");
  };
  useEffect(() => {
    if (!open) {
      generation.current++;
      session.current?.close();
      session.current = null;
      setState("closed");
    }
    return () => {
      generation.current++;
      session.current?.close();
      session.current = null;
    };
  }, [open]);
  async function start() {
    if (!signedIn || session.current || state === "connecting") return;
    const revision = ++generation.current;
    setState("connecting");
    setError("");
    setMuted(false);
    setQuiet(false);
    setCaption("");
    setDraft("");
    try {
      const { AuraLiveSession } = await import("@/lib/auraLive");
      if (revision !== generation.current) return;
      const current = () => revision === generation.current;
      const call = new AuraLiveSession(() => ({ surface: "max" }), {
        onState: (next) => {
          if (current()) setState(next);
        },
        onError: (message) => {
          if (current()) setError(message);
        },
        onUserText: (text) => {
          if (current()) setDraft(text.slice(0, 600));
        },
        onAuraText: (text) => {
          if (current()) setCaption(text.slice(-1500));
        },
        onTurn: () => {},
      });
      session.current = call;
      await call.start();
      if (!current()) call.close();
    } catch {
      if (revision === generation.current) {
        session.current?.close();
        session.current = null;
        setState("error");
        setError("Voice could not start. Please continue in MAX chat.");
      }
    }
  }
  const active = !["closed", "error"].includes(state);
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          stop();
          onClose();
        }
      }}
    >
      <DialogContent className="max-workspace mx-dialog mx-voice">
        <DialogTitle>Talk to MAX</DialogTitle>
        <DialogDescription>
          Discuss your ideas out loud. Microphone access starts only when you tap Start voice.
          Camera stays off.
        </DialogDescription>
        <div className="mx-voice-agent">
          <AuraMaxBrand size={88} />
          <span role="status">{state === "closed" ? "Ready when you are" : state}</span>
        </div>
        {!signedIn && (
          <p className="mx-connector-notice">
            A verified account and active Lovable Cloud are required. The website password is not an
            account login.
          </p>
        )}
        {error && (
          <p role="alert" className="mx-connector-notice">
            {error}
          </p>
        )}
        {caption && (
          <p className="mx-voice-caption" aria-live="polite">
            {caption}
          </p>
        )}
        <div className="mx-voice-actions">
          {!active ? (
            <Button
              disabled={!signedIn}
              onClick={() => {
                session.current?.close();
                session.current = null;
                void start();
              }}
            >
              <Phone size={17} />
              Start voice
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                aria-label={muted ? "Unmute MAX microphone" : "Mute MAX microphone"}
                onClick={() => {
                  session.current?.setMic(muted);
                  setMuted(!muted);
                }}
              >
                {muted ? <MicOff size={18} /> : <Mic size={18} />}
              </Button>
              <Button
                variant="outline"
                aria-label={quiet ? "Enable MAX speaker" : "Mute MAX speaker"}
                onClick={() => {
                  session.current?.setSpeaker(quiet);
                  setQuiet(!quiet);
                }}
              >
                {quiet ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </Button>
              <Button variant="outline" onClick={() => session.current?.interrupt()}>
                Interrupt
              </Button>
            </>
          )}
          <Button variant="outline" disabled={!active} onClick={stop}>
            <PhoneOff size={18} />
            End voice
          </Button>
        </div>
        <label className="mx-field">
          Review your spoken request
          <textarea
            aria-label="MAX voice task draft"
            value={draft}
            maxLength={600}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <Button
          disabled={!signedIn || !draft.trim() || active}
          onClick={() => {
            onUse(draft.trim());
            onClose();
          }}
        >
          <ArrowRight size={16} />
          Use in task composer
        </Button>
        <p className="mx-footnote">
          Existing Live allowance applies. Voice does not send emails, save reminders or start tasks
          automatically. End the call, review the request, then choose whether to submit it.
        </p>
      </DialogContent>
    </Dialog>
  );
}
