import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X, AudioLines, Share2, FileDown, Copy, ShieldCheck, Delete, Check, Eye, MessageSquare, SwitchCamera, MonitorUp, Video, VideoOff, Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import { AuraLogo } from "@/components/AuraMark";
import { AuraLiveSession, type LiveConfig, type LiveState } from "@/lib/auraLive";
import { assessVoiceTurn, voiceSignalMessage } from "@/lib/voiceQuality";
import { liveMediaSource } from "@/lib/liveMedia";
import { stripConceptAnchor } from "@/lib/heroPictures";
import { FrameSampler } from "@/lib/auraLiveSignal";
import { AuraVoiceFallback } from "@/lib/auraVoiceFallback";
import { Button } from "@/components/ui/button";

export const PIN_KEY = "jarvis.pin";
export const PIN_ENABLED_KEY = "jarvis.pinEnabled";

/* ============================================================
 * PIN LOCK
 * ============================================================ */

function Keypad({
  value,
  onChange,
  onSubmit,
  max = 6,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: (v: string) => void;
  max?: number;
}) {
  const press = (d: string) => {
    if (value.length >= max) return;
    const next = value + d;
    onChange(next);
    // Pass the completed value explicitly — reading parent state here would
    // observe the pre-update value and break PIN confirmation.
    if (next.length === max && onSubmit) setTimeout(() => onSubmit(next), 60);
  };
  const back = () => onChange(value.slice(0, -1));
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  return (
    <div className="mx-auto grid w-full max-w-[280px] grid-cols-3 gap-3">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => press(k)}
          className="font-hud h-14 rounded-full border border-[color:var(--aura-lav)]/40 bg-[color:var(--aura-lav)]/5 text-xl text-[color:var(--aura-lav)] transition active:scale-95 active:bg-[color:var(--aura-lav)]/25"
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        onClick={back}
        aria-label="Backspace"
        className="flex h-14 items-center justify-center rounded-full border border-[color:var(--aura-lav)]/30 text-[color:var(--aura-lav)] transition active:scale-95 active:bg-[color:var(--aura-lav)]/10"
      >
        <Delete className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => press("0")}
        className="font-hud h-14 rounded-full border border-[color:var(--aura-lav)]/40 bg-[color:var(--aura-lav)]/5 text-xl text-[color:var(--aura-lav)] transition active:scale-95 active:bg-[color:var(--aura-lav)]/25"
      >
        0
      </button>
      <button
        type="button"
        onClick={() => onSubmit?.(value)}
        disabled={value.length < max}
        aria-label="Enter"
        className="flex h-14 items-center justify-center rounded-full border border-[color:var(--aura-lav)]/60 bg-[color:var(--aura-lav)]/15 text-[color:var(--aura-lav)] transition active:scale-95 disabled:opacity-30"
      >
        <Check className="h-5 w-5" />
      </button>
    </div>
  );
}


function PinDots({ length, filled, error }: { length: number; filled: number; error?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-3">
      {Array.from({ length }).map((_, i) => (
        <div
          key={i}
          className={`h-3 w-3 rounded-full border transition ${
            error
              ? "border-[color:var(--jarvis-red)] bg-[color:var(--jarvis-red)]"
              : i < filled
                ? "border-[color:var(--aura-lav)] bg-[color:var(--aura-lav)] shadow-[0_0_10px_var(--aura-lav)]"
                : "border-[color:var(--aura-lav)]/40"
          }`}
        />
      ))}
    </div>
  );
}

export function PinLockGate({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const saved =
    typeof window !== "undefined" ? localStorage.getItem(PIN_KEY) ?? "" : "";

  const submit = useCallback((entered?: string) => {
    const candidate = entered ?? pin;
    if (candidate === saved) {
      onUnlock();
    } else {
      setError(true);
      setTimeout(() => {
        setPin("");
        setError(false);
      }, 500);
    }
  }, [pin, saved, onUnlock]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[oklch(0.06_0.02_260)] px-6">
      <div className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(transparent 1px, transparent 1px), linear-gradient(90deg, transparent 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }} />
      <div className="mb-6 flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-[color:var(--aura-lav)]" />
        <span className="font-hud text-[11px] tracking-[0.3em] text-[color:var(--aura-lav)]">
          SECURE ACCESS
        </span>
      </div>
      <h2 className="font-hud text-center text-2xl text-[color:var(--aura-lav)]">
        Enter Privacy PIN
      </h2>
      <p className="mt-2 font-hud text-[10px] tracking-widest text-muted-foreground">
        6-DIGIT UNLOCK CODE
      </p>
      <div className="mt-8 mb-8">
        <PinDots length={6} filled={pin.length} error={error} />
      </div>
      <Keypad value={pin} onChange={setPin} onSubmit={submit} />
      {error && (
        <div className="mt-4 font-hud text-[10px] tracking-widest text-[color:var(--jarvis-red)]">
          ▮ ACCESS DENIED
        </div>
      )}
    </div>
  );
}

export function PinSetupDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep(1);
      setFirst("");
      setSecond("");
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const submit = (entered?: string) => {
    const candidate = entered ?? (step === 1 ? first : second);
    if (step === 1) {
      if (candidate.length === 6) {
        setFirst(candidate);
        setStep(2);
      }
      return;
    }
    if (candidate !== first) {
      setError("PINs do not match");
      setTimeout(() => {
        setSecond("");
        setError(null);
      }, 700);
      return;
    }
    try {
      localStorage.setItem(PIN_KEY, first);
      localStorage.setItem(PIN_ENABLED_KEY, "1");
    } catch {
      /* noop */
    }
    onSaved();
    onClose();
  };

  const value = step === 1 ? first : second;
  const setValue = step === 1 ? setFirst : setSecond;

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/90 backdrop-blur-md px-6">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-[color:var(--aura-lav)]/40 text-[color:var(--aura-lav)] transition hover:bg-[color:var(--aura-lav)]/10"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="mb-6 flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-[color:var(--aura-lav)]" />
        <span className="font-hud text-[11px] tracking-[0.3em] text-[color:var(--aura-lav)]">
          {step === 1 ? "SET PRIVACY PIN" : "CONFIRM PIN"}
        </span>
      </div>
      <h2 className="font-hud text-center text-xl text-[color:var(--aura-lav)]">
        {step === 1 ? "Enter a 6-digit privacy password" : "Retype the password to confirm"}
      </h2>
      <div className="mt-8 mb-8">
        <PinDots length={6} filled={value.length} error={!!error} />
      </div>
      <Keypad value={value} onChange={setValue} onSubmit={submit} />
      {error && (
        <div className="mt-4 font-hud text-[10px] tracking-widest text-[color:var(--jarvis-red)]">
          ▮ {error.toUpperCase()}
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * WAVEFORM RING (around orb)
 * ============================================================ */

export function WaveformRing({ level, active }: { level: number; active: boolean }) {
  const bars = 48;
  const arr = useMemo(() => Array.from({ length: bars }), []);
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="relative h-full w-full">
        {arr.map((_, i) => {
          const angle = (i / bars) * 360;
          // Pseudo per-bar variance for organic pulse.
          const variance = 0.5 + 0.5 * Math.abs(Math.sin(i * 1.7 + Date.now() * 0.002));
          const amp = active ? 8 + level * 60 * variance : 4 + variance * 2;
          return (
            <span
              key={i}
              className="absolute left-1/2 top-1/2 origin-bottom rounded-full bg-[color:var(--aura-lav)]"
              style={{
                width: 2,
                height: `${amp}px`,
                transform: `translate(-50%, -100%) rotate(${angle}deg) translateY(-46%)`,
                opacity: active ? 0.55 + level * 0.4 : 0.25,
                boxShadow: active
                  ? `0 0 6px var(--aura-lav)`
                  : "none",
                transition: "height 90ms linear, opacity 120ms linear",
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export type LiveMsg = { role: "user" | "assistant"; content: string; ts: number };

/* ============================================================
 * LIVE VISION (camera + AI narration)
 * ============================================================ */

type SpeechRecLike = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

/** Everything the user says in AURA Live, live as they speak; long sentences scroll, newest words stay visible. */
function HeardBubble({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);
  return (
    <div className="mx-auto mb-3 flex max-w-md justify-end px-2">
      <div
        ref={ref}
        className="max-h-[7.5rem] max-w-[90%] overflow-y-auto whitespace-pre-wrap break-words rounded-3xl bg-white/12 px-4 py-2.5 text-[15px] leading-snug text-white/95 backdrop-blur [scrollbar-width:none]"
      >
        {text}
      </div>
    </div>
  );
}

/** Silent vision: the camera view stays clean; AURA's insight floats up as one copper pill only when it speaks. Tap to expand. */
function InsightPill({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      className="mx-auto mb-5 flex max-w-md animate-in fade-in slide-in-from-bottom-4 items-start gap-3 rounded-3xl border border-primary/40 bg-background/55 px-4 py-3 text-left shadow-[0_12px_40px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)] backdrop-blur-xl duration-500"
    >
      <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
      <span className={`text-[15px] leading-relaxed text-foreground ${open ? "max-h-64 overflow-y-auto" : "line-clamp-2"}`}>{text}</span>
    </button>
  );
}

export function LiveVisionOverlay({
  open,
  onClose,
  userName,
  liveConfig,
  onTurn,
}: {
  open: boolean;
  onClose: () => void;
  /** Legacy opening hint; camera consent is always requested inside Live. */
  startCamera?: boolean;
  userName?: string;
  /** Persona, memories, custom instructions and recent chat for the live session. */
  liveConfig: () => LiveConfig;
  /** Every finished live turn (what the user said + what AURA said) joins the chat. */
  onTurn?: (user: string, aura: string) => void;
  // Legacy props (ignored — AURA Live now streams through Gemini Live directly).
  onFrame?: unknown;
  onScreenFrame?: unknown;
  onInterrupt?: unknown;
  onAsk?: unknown;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameSampler = useRef(new FrameSampler());
  const sampleCanvas = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pendingScreenRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<AuraLiveSession | AuraVoiceFallback | null>(null);
  const [voiceFallback, setVoiceFallback] = useState(false);
  const cfgRef = useRef(liveConfig);
  cfgRef.current = liveConfig;
  const onTurnRef = useRef(onTurn);
  onTurnRef.current = onTurn;
  const [source, setSource] = useState<"camera" | "screen" | "off">("off");
  const [captions, setCaptions] = useState(true);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [reply, setReply] = useState("");
  const [heard, setHeard] = useState("");
  const [liveState, setLiveState] = useState<LiveState>("connecting");
  const [micOn, setMicOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  const guideRef = useRef(false);
  guideRef.current = !!guide;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const busy = liveState === "thinking" || liveState === "speaking";
  const hearing = liveState === "hearing";

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Small frames = fast upload; screen keeps more detail for reading text.
  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return null;
    const isScreen = sourceRef.current === "screen";
    const w = Math.min(isScreen ? 1024 : 768, video.videoWidth);
    const h = Math.round((video.videoHeight / video.videoWidth) * w);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const small = sampleCanvas.current ?? document.createElement("canvas");
    sampleCanvas.current = small;
    small.width = 32; small.height = 24;
    const sample = small.getContext("2d", { willReadFrequently: true });
    if (sample) {
      sample.drawImage(canvas, 0, 0, 32, 24);
      if (!frameSampler.current.shouldSend(sample.getImageData(0, 0, 32, 24).data, performance.now())) return null;
    }
    const jpeg = canvas.toDataURL("image/jpeg", isScreen ? 0.7 : 0.65).split(",")[1];
    return jpeg ? { jpeg, changed: frameSampler.current.changed } : null;
  }, []);

  // Every opening starts voice-only, including the header's vision shortcut.
  useEffect(() => {
    if (open) { setSource(liveMediaSource("open")); setVoiceFallback(false); }
  }, [open]);

  // One live session per open: mic + camera + AURA's voice on a single connection.
  useEffect(() => {
    if (!open) return;
    setReply("");
    setHeard("");
    setError(null);
    setMicOn(true);
    setGuide(null);
    const Session = voiceFallback ? AuraVoiceFallback : AuraLiveSession;
    const s = new Session(() => cfgRef.current(), {
      onState: (st) => { setLiveState(st); if (st === "listening" || st === "speaking") setError(null); },
      onUserText: (t, fresh) => {
        // A new user sentence clears AURA's previous subtitle.
        if (fresh) setReply("");
        setHeard(t);
      },
      onAuraText: (t) => setReply(t),
      onTurn: (u, a) => {
        onTurnRef.current?.(u, a);
        // Bug detector: language drift, speech heard as another language, replies to silence, slow replies.
        const latency = s instanceof AuraLiveSession ? s.lastReplyLatencyMs() : undefined;
        const signals = assessVoiceTurn({ user: u, assistant: a, latencyMs: latency, guiding: guideRef.current });
        if (signals.length) void import("@/lib/errorAlert").then((m) => signals.forEach((x) => m.sendErrorAlert(voiceSignalMessage(voiceFallback ? "Voice Chat" : "Live", x), "voice-quality")));
      },
      onError: (m) => setError(m),
      onGuide: (t) => setGuide(t),
    });
    sessionRef.current = s;
    void s.start();
    return () => {
      s.close();
      sessionRef.current = null;
    };
  }, [open, voiceFallback]);

  useEffect(() => { sessionRef.current?.setMic(micOn); }, [micOn]);
  // A terminal voice failure must release camera/screen capture as well as the microphone.
  useEffect(() => {
    if (liveState !== "error" && liveState !== "closed") return;
    setSource("off");
    stopTracks();
    pendingScreenRef.current?.getTracks().forEach(t => t.stop());
    pendingScreenRef.current = null;
  }, [liveState, stopTracks]);
  useEffect(() => {
    frameSampler.current.reset();
    sessionRef.current?.setVideoAvailable(source !== "off" && open);
  }, [source, open]);

  // Stream the current camera/screen frame once a second so AURA always sees "now".
  useEffect(() => {
    if (!open || source === "off" || liveState === "connecting" || liveState === "error" || liveState === "closed") return;
    const iv = window.setInterval(() => {
      const f = capture();
      if (f) sessionRef.current?.sendFrame(f.jpeg, f.changed);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [open, source, liveState === "connecting" || liveState === "error" || liveState === "closed", capture]);

  // Video stream for the camera / screen background.
  useEffect(() => {
    if (!open || source === "off") {
      stopTracks();
      if (!open) setSource("off");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let stream: MediaStream;
        if (source === "screen") {
          const pending = pendingScreenRef.current;
          pendingScreenRef.current = null;
          if (!pending) { setSource(liveMediaSource("screen-ended")); return; }
          stream = pending;
          stream.getVideoTracks()[0]?.addEventListener("ended", () => {
            if (!cancelled) setSource(liveMediaSource("screen-ended"));
          });
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        }
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        stopTracks();
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
      } catch {
        if (source !== "screen") setError("Camera access denied. Enable it in your settings.");
        setSource("off");
      }
    })();
    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [open, source, facing, stopTracks]);

  // Must call getDisplayMedia directly inside the click (user gesture), never in an effect.
  const startScreenShare = async () => {
    if (source === "screen") { setSource(liveMediaSource("screen-ended")); return; }
    const md = navigator.mediaDevices as MediaDevices & {
      getDisplayMedia?: (c: DisplayMediaStreamOptions) => Promise<MediaStream>;
    };
    const native = await import("@/lib/auraNative");
    if (native.hasNativeJarvis()) {
      try {
        await native.Jarvis.startScreenCapture();
        // Paint native frames onto a canvas and expose it as a normal video stream.
        const cv = document.createElement("canvas");
        cv.width = 720; cv.height = 1280;
        const ctx = cv.getContext("2d");
        const stream = (cv as HTMLCanvasElement & { captureStream: (f: number) => MediaStream }).captureStream(2);
        const track = stream.getVideoTracks()[0];
        let live = true;
        let seen = false;
        const tick = async () => {
          if (!live) return;
          try {
            const f = await native.Jarvis.getScreenFrame();
            if (f.running) seen = true;
            if (seen && !f.running) { live = false; track.stop(); track.dispatchEvent(new Event("ended")); return; }
            if (f.jpeg && ctx) {
              const img = new Image();
              img.onload = () => {
                if (cv.width !== img.width) { cv.width = img.width; cv.height = img.height; }
                ctx.drawImage(img, 0, 0);
              };
              img.src = "data:image/jpeg;base64," + f.jpeg;
            }
          } catch { /* noop */ }
          setTimeout(tick, 800);
        };
        const origStop = track.stop.bind(track);
        track.stop = () => { live = false; origStop(); void native.Jarvis.stopScreenCapture().catch(() => {}); };
        setTimeout(tick, 600);
        setError(null);
        pendingScreenRef.current = stream;
        setSource("screen");
      } catch { /* user declined */ }
      return;
    }
    if (!md?.getDisplayMedia) {
      setError("Phone browsers don't allow screen sharing (Google blocks it). Install the AURA Android app to share your phone screen.");
      return;
    }
    try {
      const stream = await md.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      setError(null);
      pendingScreenRef.current = stream;
      setSource("screen");
    } catch (e) {
      const name = (e as { name?: string } | null)?.name;
      if (name !== "NotAllowedError" && name !== "AbortError") setError("Screen share failed. Please try again.");
    }
  };

  if (!open) return null;

  const btn =
    "flex h-14 w-14 shrink-0 items-center justify-center rounded-full backdrop-blur transition active:scale-95";
  const mode = busy ? "think" : hearing ? "hear" : micOn ? "idle" : "off";
  const speed = mode === "think" ? "1.2s" : mode === "hear" ? "0.7s" : "3s";
  const camOn = source === "camera";
  const first = (userName || "").trim().split(/\s+/)[0];
  const greeting = first ? `Hi ${first}, what's on your mind?` : "Hi, what's on your mind?";
  // AURA palette: listening = cool blue, thinking/speaking = copper, idle = soft blue.
  const glow = mode === "think" ? "oklch(0.68 0.15 50)" : mode === "hear" ? "oklch(0.62 0.17 255)" : "oklch(0.45 0.14 260)";
  const status = error
    ? error
    : liveState === "connecting" ? "Connecting…"
    : liveState === "thinking" ? "Thinking…"
    : liveState === "speaking" ? "Talk anytime to interrupt"
    : hearing ? "Listening…"
    : !micOn ? "Mic is off"
    : guide ? (source === "off" ? "Turn the camera on so I can guide you" : "Watching — do the step, I'll guide you") : "";

  return (
    <div className="aura-live-screen fixed inset-0 z-[72] flex flex-col overflow-hidden bg-black text-white">
      {/* Screen share is never mirrored back on screen (that caused the endless tunnel). */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${camOn ? "opacity-100" : "opacity-0"}`}
      />
      <canvas ref={canvasRef} className="hidden" />
      <style>{`
        @keyframes gemA { 0%,100% { transform: translate(-30%,10%) scale(1) } 50% { transform: translate(20%,-5%) scale(1.25) } }
        @keyframes gemB { 0%,100% { transform: translate(25%,15%) scale(1.1) } 50% { transform: translate(-25%,0%) scale(.9) } }
        @keyframes gemC { 0%,100% { transform: translate(0%,20%) scale(.9) } 50% { transform: translate(10%,5%) scale(1.3) } }
        @keyframes auraBreath { 0%,100% { opacity:.75; transform: scaleY(1) } 50% { opacity:1; transform: scaleY(1.12) } }
      `}</style>

      {/* Aurora glow rising from the bottom when the camera is off */}
      {!camOn && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[65%] origin-bottom transition-[background] duration-700"
          style={{
            background: `radial-gradient(120% 90% at 50% 100%, ${glow} 0%, transparent 70%)`,
            animation: `auraBreath ${speed} ease-in-out infinite`,
          }}
        />
      )}
      {camOn && <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />}

      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={() => setCaptions((c) => !c)}
          aria-label={captions ? "Hide captions" : "Show captions"}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition ${captions ? "bg-white/15" : "bg-white/5 text-white/50"}`}
        >
          <MessageSquare className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.25em] text-white/70">
          <span className={`h-1.5 w-1.5 rounded-full ${micOn ? "bg-[oklch(0.72_0.15_50)] animate-pulse" : "bg-white/30"}`} />
          {voiceFallback ? "Voice Chat · Audio only" : "AURA Live"}
        </div>
        {camOn ? (
          <button
            type="button"
            onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
            aria-label="Switch camera"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur"
          >
            <SwitchCamera className="h-5 w-5" />
          </button>
        ) : (
          <span className="h-11 w-11" />
        )}
      </div>

      {/* Center */}
      <div className="aura-live-content relative z-10 flex min-h-0 flex-1 flex-col items-center [justify-content:safe_center] overflow-y-auto px-7 text-center">
        {source === "screen" ? (
          <>
            <MonitorUp className="mb-4 h-10 w-10 text-white/80" />
            <p className="text-lg text-white/90">AURA is watching your screen</p>
            <p className="mt-2 text-sm text-white/55">Switch to any app and talk — AURA will hear you and see it.</p>
          </>
        ) : !camOn && !reply ? (
          <>
            <AuraLogo size={44} className="mb-6" />
            <h2 className="font-serif text-[2rem] leading-tight text-white/95">{greeting}</h2>
          </>
        ) : null}
        {!camOn && reply && captions && (
          <p className="max-w-md shrink-0 text-2xl font-light leading-relaxed text-white/95">{reply}</p>
        )}
      </div>

      {/* Bottom: captions over camera, user speech pill, status, dock */}
      <div className="relative z-10 px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {camOn && reply && captions && <InsightPill key={reply.slice(0, 24)} text={reply} />}
        {heard && captions && <HeardBubble text={heard} />}
        {liveState === "error" && error ? (
          <div role="alert" className="mx-auto mb-4 max-w-md rounded-2xl border border-white/15 bg-black/60 p-4 text-center backdrop-blur-md">
            <p className="text-sm leading-relaxed text-white/90">{error}</p>
            {!voiceFallback && <Button type="button" onClick={() => { sessionRef.current?.close(); stopTracks(); setSource("off"); setVoiceFallback(true); }} className="mt-3 w-full">
              <Mic className="mr-2 h-4 w-4" /> Continue with Voice Chat
            </Button>}
            <Button type="button" variant="secondary" onClick={onClose} className="mt-3 w-full">
              Continue in chat
            </Button>
          </div>
        ) : (
          <div className="mb-4 min-h-5 break-words text-center text-sm text-white/65 [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]">{status}</div>
        )}

        <div className="mx-auto flex max-w-md items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSource((s) => liveMediaSource(s === "camera" ? "camera-off" : "camera-on"))}
            aria-label={camOn ? "Turn camera off" : "Turn camera on"}
            disabled={voiceFallback || liveState === "error"}
            className={`${btn} ${camOn ? "bg-white text-black" : "bg-white/10"}`}
          >
            {camOn ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
          </button>
          <button
            type="button"
            onClick={startScreenShare}
            aria-label={source === "screen" ? "Stop screen share" : "Share screen"}
            disabled={voiceFallback || liveState === "error"}
            className={`${btn} ${source === "screen" ? "bg-white text-black" : "bg-white/10"}`}
          >
            <MonitorUp className="h-6 w-6" />
          </button>

          {/* AURA glow capsule: brighter and faster while listening/thinking */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Stop AURA talking"
            onClick={() => { sessionRef.current?.resume(); sessionRef.current?.interrupt(); }}
            className="relative h-16 flex-1 cursor-pointer overflow-hidden rounded-full bg-black/80"
          >
            {[
              ["gemA", "oklch(0.62 0.17 255)", "-10%"],
              ["gemB", "oklch(0.68 0.15 50)", "30%"],
              ["gemC", "oklch(0.78 0.1 230)", "60%"],
            ].map(([k, c, left]) => (
              <span
                key={k}
                aria-hidden
                className="absolute bottom-[-60%] h-[120%] w-[70%] rounded-full blur-xl transition-opacity duration-500"
                style={{
                  left,
                  background: `radial-gradient(circle, ${c} 0%, transparent 70%)`,
                  opacity: mode === "off" ? 0.15 : mode === "idle" ? 0.55 : 0.95,
                  animation: `${k} ${speed} ease-in-out infinite`,
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => { setError(null); setMicOn((m) => !m); }}
            aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
            className={`${btn} ${micOn ? "bg-white/10" : "bg-white text-black"}`}
          >
            {micOn ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
          </button>
          <button type="button" onClick={onClose} aria-label="End AURA Live" className={`${btn} bg-[oklch(0.55_0.2_25)]`}>
            <X className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}


/* ============================================================
 * EXPORT / SHARE DIALOG
 * ============================================================ */

export type ExportMsg = { role: "user" | "assistant"; content: string; ts: number };

function exportPdf(messages: ExportMsg[]) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(20, 100, 160);
  doc.text("J.A.R.V.I.S. — Chat Transcript", margin, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text(new Date().toLocaleString(), margin, y);
  y += 20;

  doc.setDrawColor(20, 100, 160);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  for (const m of messages) {
    const label = m.role === "user" ? "You" : "AURA";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(m.role === "user" ? 40 : 20, m.role === "user" ? 120 : 100, m.role === "user" ? 80 : 160);
    doc.text(`${label} · ${new Date(m.ts).toLocaleTimeString()}`, margin, y);
    y += 14;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(30, 30, 30);
    const lines = doc.splitTextToSize(stripConceptAnchor(m.content || ""), maxWidth);
    for (const line of lines) {
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += 14;
    }
    y += 8;
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  }

  const fname = `jarvis-transcript-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.pdf`;
  doc.save(fname);
}

function copyTranscript(messages: ExportMsg[]) {
  const text = messages
    .map(
      (m) =>
        `${m.role === "user" ? "You" : "AURA"} [${new Date(m.ts).toLocaleTimeString()}]: ${stripConceptAnchor(m.content)}`,
    )
    .join("\n\n");
  return navigator.clipboard.writeText(text);
}

export function ExportDialog({
  open,
  onClose,
  messages,
}: {
  open: boolean;
  onClose: () => void;
  messages: ExportMsg[];
}) {
  if (!open) return null;
  const empty = messages.length === 0;
  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[color:var(--aura-lav)]/40 bg-card/95 p-6 backdrop-blur-xl shadow-[0_0_40px_oklch(0.85_0.01_260/0.35)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-[color:var(--aura-lav)]" />
            <span className="font-hud text-[11px] tracking-[0.25em] text-[color:var(--aura-lav)]">
              ◢ SHARE TRANSCRIPT
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--aura-lav)]/40 text-[color:var(--aura-lav)] transition hover:bg-[color:var(--aura-lav)]/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {empty ? (
          <div className="rounded-md border border-border/50 bg-background/40 p-4 text-center text-sm text-muted-foreground">
            No messages in this session yet.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                exportPdf(messages);
                toast.success("PDF downloaded");
                onClose();
              }}
              className="group flex items-center gap-3 rounded-lg border border-[color:var(--aura-lav)]/40 bg-[color:var(--aura-lav)]/5 p-3 text-left transition hover:bg-[color:var(--aura-lav)]/15"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-md border border-[color:var(--aura-lav)]/50 bg-[color:var(--aura-lav)]/10 text-[color:var(--aura-lav)]">
                <FileDown className="h-4 w-4" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-semibold text-foreground">Export as PDF</span>
                <span className="text-[11px] text-muted-foreground">Formatted transcript download</span>
              </span>
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  await copyTranscript(messages);
                  toast.success("Transcript copied to clipboard");
                } catch {
                  toast.error("Clipboard blocked");
                }
                onClose();
              }}
              className="group flex items-center gap-3 rounded-lg border border-[color:var(--jarvis-gold)]/40 bg-[color:var(--jarvis-gold)]/5 p-3 text-left transition hover:bg-[color:var(--jarvis-gold)]/15"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-md border border-[color:var(--jarvis-gold)]/50 bg-[color:var(--jarvis-gold)]/10 text-[color:var(--jarvis-gold)]">
                <Copy className="h-4 w-4" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-semibold text-foreground">Copy Transcript</span>
                <span className="text-[11px] text-muted-foreground">Copy full chat to clipboard</span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* Small ambient waveform overlay used elsewhere if needed */
export function useLiveLevelTicker(active: boolean, level: number) {
  // Utility hook for smoothing/animating in case caller wants extra motion.
  const [smooth, setSmooth] = useState(level);
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    let mounted = true;
    const step = () => {
      if (!mounted) return;
      setSmooth((s) => s + (level - s) * 0.25);
      rafRef.current = requestAnimationFrame(step);
    };
    if (active) rafRef.current = requestAnimationFrame(step);
    return () => {
      mounted = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, level]);
  return smooth;
}
