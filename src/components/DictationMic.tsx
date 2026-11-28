import { authHeaders } from "@/lib/authHeaders";
import { useEffect, useRef, useState } from "react";
import { Mic, X, Check } from "lucide-react";
import { toast } from "sonner";

const BARS = 48;

/** Lovable-style dictation: tap mic → waveform bar with ✕ (cancel) and ✓ (keep text). */
export function DictationMic({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [active, setActive] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const recRef = useRef<any>(null);
  const baseRef = useRef("");
  const originalRef = useRef("");
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const cleanupAudio = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevels(Array(BARS).fill(0));
  };

  useEffect(() => () => { try { mediaRef.current?.stop(); } catch { /* ignore */ } cleanupAudio(); }, []);

  const startMeter = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += Math.abs(v - 128);
        const lvl = Math.min(1, (sum / data.length) / 20);
        setLevels((prev) => [...prev.slice(1), lvl]);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* meter optional */
    }
  };

  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    originalRef.current = value;
    baseRef.current = value ? value.replace(/\s*$/, " ") : "";
    await startMeter();
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      cleanupAudio();
      toast.error("Microphone access denied or unsupported.");
      return;
    }
    chunksRef.current = [];
    const mr = new MediaRecorder(stream);
    mr.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
    mr.start(250);
    mediaRef.current = mr;
    setActive(true);
  };

  const finish = async (keep: boolean) => {
    const mr = mediaRef.current;
    mediaRef.current = null;
    if (!mr) { cleanupAudio(); setActive(false); return; }
    const stopped = new Promise<void>((r) => { mr.onstop = () => r(); });
    if (mr.state !== "inactive") mr.stop();
    await stopped;
    cleanupAudio();
    if (!keep) { setActive(false); onChange(originalRef.current); return; }
    setBusy(true);
    try {
      const type = mr.mimeType || "audio/webm";
      const blob = new Blob(chunksRef.current, { type });
      const fd = new FormData();
      fd.append("file", new File([blob], type.includes("mp4") ? "rec.mp4" : "rec.webm", { type }));
      const res = await fetch("/api/stt", { method: "POST", body: fd, headers: await authHeaders() });
      const d = await res.json().catch(() => ({}));
      const t = String(d?.text ?? "").trim();
      if (t) onChange((baseRef.current + t).replace(/\s+/g, " ").trimStart());
      else toast.error("Couldn't hear anything. Try again.");
    } catch {
      toast.error("Voice typing failed. Try again.");
    } finally {
      setBusy(false);
      setActive(false);
    }
  };

  if (!active) {
    return (
      <button
        type="button"
        onClick={start}
        aria-label="Voice typing"
        className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition hover:bg-card"
      >
        <Mic className="h-6 w-6" strokeWidth={1.5} />
      </button>
    );
  }

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between rounded-[26px] bg-card px-3.5 py-3">
      <div className="flex h-10 items-center justify-center gap-[3px] overflow-hidden">
        {busy && <span className="text-sm text-muted-foreground">Transcribing…</span>}
        {levels.map((l, i) => (
          <span
            key={i}
            className="w-[3px] rounded-full bg-muted-foreground transition-[height] duration-75"
            style={{ height: `${Math.max(3, l * 36)}px`, opacity: 0.4 + l * 0.6 }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => finish(false)}
          aria-label="Cancel voice typing"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-foreground transition hover:opacity-80"
        >
          <X className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => finish(true)}
          aria-label="Done voice typing"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-80"
        >
          <Check className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
