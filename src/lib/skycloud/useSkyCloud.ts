/** Sky Cloud session: one Live voice connection, one shared screen, ink, the safety gate and the laptop executor. */
import { useCallback, useEffect, useRef, useState } from "react";
import { AuraLiveSession, type LiveState, type LiveToolResult } from "../auraLive";
import { ScreenFeed, pickScreen } from "./skyCapture";
import { findCompanion, pushOverlay, runAction, sameScreen, type SkyCompanion } from "./skyDrive";
import { judgeAction, SKY_LIMITS, actionKey, type SkyAutonomy, type SkyHistory } from "./skyGuard";
import { liveMarks } from "./skyInk";
import { describeAction, parseAction, parseMark, skyModeNote, type SkyAction, type SkyMark, type SkyMode } from "./skyProtocol";

export type SkyLogStatus = "ok" | "asked" | "skipped" | "refused" | "dry" | "failed";
export type SkyLog = { id: number; at: number; kind: "you" | "sky" | "mark" | "act" | "note"; text: string; status?: SkyLogStatus; ms?: number };
export type SkyApproval = { id: number; text: string; reason: string; risky: boolean };
export type SkyPhase = "idle" | "starting" | "live";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const MAX_MARKS = 12, MAX_LOG = 80;

export function useSkyCloud(profile: () => { userName: string; persona?: string; customInstructions?: string }) {
  const [phase, setPhase] = useState<SkyPhase>("idle");
  const [liveState, setLiveState] = useState<LiveState>("closed");
  const [mode, setModeState] = useState<SkyMode>("guide");
  const [autonomy, setAutonomy] = useState<SkyAutonomy>("ask");
  const [micOn, setMicOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [bubble, setBubble] = useState("");
  const [guide, setGuide] = useState<string | null>(null);
  const [log, setLog] = useState<SkyLog[]>([]);
  const [approval, setApproval] = useState<SkyApproval | null>(null);
  const [companion, setCompanion] = useState<SkyCompanion | null>(null);
  const [driveAllowed, setDriveAllowed] = useState(false);

  const session = useRef<AuraLiveSession | null>(null);
  const feed = useRef<ScreenFeed | null>(null);
  const marks = useRef<SkyMark[]>([]);
  const history = useRef<SkyHistory[]>([]);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const generation = useRef(0);
  const seq = useRef(0);
  const noted = useRef(false);
  const live = useRef({ mode, autonomy, companion, driveAllowed, profile });
  live.current = { mode, autonomy, companion, driveAllowed, profile };

  const addLog = useCallback((entry: Omit<SkyLog, "id" | "at">) => {
    setLog((l) => [...l.slice(-(MAX_LOG - 1)), { ...entry, id: ++seq.current, at: Date.now() }]);
  }, []);

  const syncOverlay = useCallback(() => {
    if (live.current.companion?.overlay) pushOverlay(marks.current);
  }, []);

  const addMark = useCallback((m: SkyMark) => {
    marks.current = [...liveMarks(marks.current, performance.now()).slice(-(MAX_MARKS - 1)), m];
    syncOverlay();
  }, [syncOverlay]);

  /** Drops whatever is waiting (an approval, an action about to run). */
  const cancelPending = useCallback(() => {
    generation.current++;
    resolver.current?.(false);
    resolver.current = null;
    setApproval(null);
  }, []);

  const askApproval = useCallback((text: string, reason: string, risky: boolean) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    const id = ++seq.current;
    const timer = window.setTimeout(() => done(false), SKY_LIMITS.approvalMs);
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      if (resolver.current === done) resolver.current = null;
      setApproval((a) => (a?.id === id ? null : a));
      resolve(ok);
    };
    resolver.current = done;
    setApproval({ id, text, reason, risky });
  }), []);

  const answerApproval = useCallback((ok: boolean) => resolver.current?.(ok), []);

  const act = useCallback(async (a: SkyAction): Promise<LiveToolResult> => {
    const s = live.current, f = feed.current;
    const text = describeAction(a);
    const started = performance.now();
    const gen = generation.current;
    const ready = !!s.companion && !s.companion.paused && s.driveAllowed;
    const matches = !!f && !!s.companion && sameScreen(f.width, f.height, s.companion);
    const verdict = judgeAction(a, {
      mode: s.mode, autonomy: s.autonomy, companion: ready,
      // A shared monitor that is not the laptop's main screen is as untrustworthy as a window.
      surface: f ? (f.surface() === "monitor" && s.mode === "drive" && ready && !matches ? "window" : f.surface()) : "unknown",
      history: history.current, now: Date.now(),
    });
    if (verdict.decision !== "refuse" && a.x !== undefined && a.y !== undefined) {
      addMark({ id: `a${++seq.current}`, kind: "point", tone: "act", x: a.x, y: a.y, label: text, born: performance.now(), ttl: 4500 });
    }
    if (verdict.decision === "refuse") {
      addLog({ kind: "act", text, status: "refused" });
      return { response: { result: "refused", reason: verdict.reason } };
    }
    history.current = [...history.current.slice(-60), { key: actionKey(a), at: Date.now() }];
    if (verdict.decision === "simulate") {
      addLog({ kind: "act", text, status: "dry" });
      await sleep(500);
      return { response: { result: "dry_run", note: "Shown to the user, not executed, so the screen will not change. Describe the remaining steps instead of repeating this one." } };
    }
    if (verdict.decision === "confirm") {
      addLog({ kind: "act", text, status: "asked" });
      const ok = await askApproval(text, verdict.reason, verdict.code === "risk");
      if (!ok || gen !== generation.current) {
        addLog({ kind: "act", text, status: "skipped" });
        return { response: { result: "declined", reason: "The user did not approve this step. Do not retry it or reach the same effect another way; ask what they want." } };
      }
    }
    await sleep(300);
    if (gen !== generation.current || !s.companion) return { response: { result: "cancelled", reason: "The user stopped this." } };
    try {
      const detail = await runAction(a, s.companion);
      await sleep(650);
      const frame = feed.current?.grab(true);
      if (frame) session.current?.sendFrame(frame.jpeg, true);
      addLog({ kind: "act", text, status: "ok", ms: Math.round(performance.now() - started) });
      return { response: { result: "done", detail, note: "A fresh frame was just sent. Check it before the next action." } };
    } catch (e) {
      addLog({ kind: "act", text, status: "failed" });
      return { response: { result: "failed", reason: e instanceof Error ? e.message.slice(0, 200) : "The laptop app did not answer." } };
    }
  }, [addLog, addMark, askApproval]);

  const onTool = useCallback(async (name: string, args: Record<string, unknown>): Promise<LiveToolResult> => {
    if (name === "clear_marks") { marks.current = []; syncOverlay(); return { response: { result: "cleared" }, silent: true }; }
    if (name === "say") {
      const text = typeof args["text"] === "string" ? args["text"].trim().slice(0, 400) : "";
      if (text) { setBubble(text); addLog({ kind: "note", text }); }
      return { response: { result: text ? "shown" : "empty" }, silent: true };
    }
    if (name === "point" || name === "highlight" || name === "draw") {
      const mark = parseMark(name, args, performance.now());
      if (!mark) return { response: { result: "ignored", reason: "No usable position." }, silent: true };
      addMark(mark);
      addLog({ kind: "mark", text: mark.label || (name === "point" ? "Pointed at the screen" : name === "highlight" ? "Highlighted an area" : "Drew on the screen") });
      return { response: { result: "shown" }, silent: true };
    }
    if (name === "act") {
      const action = parseAction(args);
      if (!action) return { response: { result: "refused", reason: "That is not an action Sky Cloud can do." } };
      return act(action);
    }
    return { response: { result: "unknown tool" }, silent: true };
  }, [act, addLog, addMark, syncOverlay]);
  const toolRef = useRef(onTool);
  toolRef.current = onTool;

  const stop = useCallback(() => {
    cancelPending();
    session.current?.close();
    session.current = null;
    feed.current?.stop();
    marks.current = [];
    syncOverlay();
    setPhase("idle");
    setGuide(null);
    setBubble("");
  }, [cancelPending, syncOverlay]);
  const stopRef = useRef(stop);
  stopRef.current = stop;

  const refreshCompanion = useCallback(async () => {
    const c = await findCompanion();
    setCompanion(c);
    return c;
  }, []);

  /** Call directly from a click: the screen picker and the microphone both need the gesture. */
  const start = useCallback(async (first: SkyMode) => {
    if (session.current) return;
    setError(null);
    let stream: MediaStream;
    try { stream = await pickScreen(); } catch (e) {
      const name = (e as { name?: string } | null)?.name;
      setError(name === "NotAllowedError" || name === "AbortError" ? "Screen sharing was cancelled. Pick a screen or window to start." : "This browser can't share a screen. Open Sky Cloud in Chrome or Edge on a computer.");
      return;
    }
    setPhase("starting");
    setLiveState("connecting");
    setLog([]); setHeard(""); setReply(""); setBubble(""); setMicOn(true);
    history.current = []; marks.current = []; noted.current = false;
    setModeState(first);
    const f = feed.current ?? new ScreenFeed(() => { setError("Screen sharing ended."); stopRef.current(); });
    feed.current = f;
    await f.start(stream);
    const s = new AuraLiveSession(() => ({ ...live.current.profile(), surface: "skycloud" }), {
      onState: (st) => {
        setLiveState(st);
        if (st === "connecting") noted.current = false;
        if (st === "listening" && !noted.current) { noted.current = true; setPhase("live"); s.sendNote(skyModeNote(live.current.mode)); }
        if (st === "listening" || st === "speaking") setError(null);
        if (st === "error") { feed.current?.stop(); session.current = null; setPhase("idle"); }
      },
      onUserText: (t, fresh) => { if (fresh) setReply(""); setHeard(t); },
      onAuraText: (t) => setReply(t),
      onTurn: (u, a) => { if (u) addLog({ kind: "you", text: u }); if (a) addLog({ kind: "sky", text: a }); },
      onError: (m) => setError(m.replace(/AURA Live/g, "Sky Cloud")),
      onGuide: (t) => setGuide(t),
      onTool: (name, args) => toolRef.current(name, args),
      onInterrupted: () => cancelPending(),
      onSession: (info) => setDriveAllowed(info.drive),
    });
    session.current = s;
    s.setVideoAvailable(true);
    void s.start();
  }, [addLog, cancelPending]);

  // About one frame a second, only when the screen changed.
  useEffect(() => {
    if (phase === "idle") return;
    const timer = window.setInterval(() => {
      const frame = feed.current?.grab();
      if (frame) session.current?.sendFrame(frame.jpeg, frame.changed);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => { session.current?.setMic(micOn); }, [micOn]);
  useEffect(() => () => stopRef.current(), []);

  const setMode = useCallback((next: SkyMode) => {
    cancelPending();
    setModeState(next);
    if (noted.current) session.current?.sendNote(skyModeNote(next));
  }, [cancelPending]);

  const steer = useCallback((text: string) => {
    const t = text.trim().slice(0, 1000);
    if (!t || !session.current) return;
    cancelPending();
    addLog({ kind: "you", text: t });
    session.current.sendText(t);
  }, [addLog, cancelPending]);

  /** Stop talking and drop queued actions, but stay connected. */
  const hush = useCallback(() => { cancelPending(); session.current?.interrupt(); }, [cancelPending]);

  return {
    phase, liveState, mode, setMode, autonomy, setAutonomy, micOn, setMicOn, error, setError, heard, reply, bubble, setBubble, guide, log,
    approval, answerApproval, companion, refreshCompanion, driveAllowed, start, stop, steer, hush, marks, feed, onTool,
  };
}
export type SkyCloud = ReturnType<typeof useSkyCloud>;
