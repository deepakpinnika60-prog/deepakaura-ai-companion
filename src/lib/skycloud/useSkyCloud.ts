/**
 * Sky Cloud session, run inside the desktop app's floating bar: one Live connection, the whole
 * main screen as its eyes, ink and Sky Cloud's own pointer on the see-through layer, the safety
 * gate and the laptop executor. There are no modes: asked "where", it points; asked "do it", it acts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AuraLiveSession, type LiveState, type LiveToolResult } from "../auraLive";
import { ScreenFeed, pickScreen } from "./skyCapture";
import { inkState, type SkyDesktop, type SkyInkState } from "./skyDesktop";
import { linkCompanion, runStep, sameScreen, SkyLinkLost, type SkyCompanion } from "./skyDrive";
import { judgeAction, SKY_LIMITS, actionKey, type SkyHistory } from "./skyGuard";
import { describeAction, isPointerAction, parseAction, parseMark, parseNote, skyNote, SKY_SPEEDS, type SkyAction, type SkyMark, type SkyNote, type SkySpeed } from "./skyProtocol";

export type SkyConn = "off" | "connecting" | "on";
export type SkyReview = { id: number; text: string; reason: string };
export type SkyProfile = { userName: string; customInstructions?: string; speed: SkySpeed };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const MAX_MARKS = 12, MAX_NOTES = 3;
/** How long the user's mouse must rest before Sky Cloud takes the pointer back. */
const USER_REST_MS = 500;

export function useSkyCloud(desk: SkyDesktop | null, profile: () => SkyProfile) {
  const [conn, setConn] = useState<SkyConn>("off");
  const [liveState, setLiveState] = useState<LiveState>("closed");
  const [voice, setVoice] = useState(false);
  const [working, setWorking] = useState(false);
  const [doing, setDoing] = useState("");
  const [held, setHeld] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [heard, setHeard] = useState("");
  const [review, setReview] = useState<SkyReview | null>(null);
  const [canAct, setCanAct] = useState(false);

  const session = useRef<AuraLiveSession | null>(null);
  const feed = useRef<ScreenFeed | null>(null);
  const companion = useRef<SkyCompanion | null>(null);
  const linking = useRef<Promise<string> | null>(null);
  const marks = useRef<SkyMark[]>([]);
  const notes = useRef<SkyNote[]>([]);
  const ink = useRef<Pick<SkyInkState, "cursor" | "click" | "review" | "glow">>({ cursor: null, click: 0, review: null, glow: false });
  const history = useRef<SkyHistory[]>([]);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const generation = useRef(0);
  const seq = useRef(0);
  const userAt = useRef(0);
  const idleTimer = useRef(0);
  const live = useRef({ canAct, profile, voice });
  live.current = { canAct, profile, voice };

  const paint = useCallback(() => {
    desk?.ink(inkState(marks.current, notes.current, performance.now(), ink.current));
  }, [desk]);

  /** Drops whatever is waiting: a review, an action about to run. */
  const cancelPending = useCallback(() => {
    generation.current++;
    resolver.current?.(false);
    resolver.current = null;
  }, []);

  const settle = useCallback(() => {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => { setWorking(false); setDoing(""); ink.current.cursor = null; ink.current.glow = false; paint(); }, 3500);
  }, [paint]);

  const askReview = useCallback((text: string, reason: string, at: { x?: number; y?: number }) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    const id = ++seq.current;
    const timer = window.setTimeout(() => done(false), SKY_LIMITS.reviewMs);
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      if (resolver.current === done) resolver.current = null;
      setReview((r) => (r?.id === id ? null : r));
      if (ink.current.review?.id === id) { ink.current.review = null; paint(); }
      resolve(ok);
    };
    resolver.current = done;
    setReview({ id, text, reason });
    ink.current.review = { id, text, ...(at.x !== undefined && at.y !== undefined ? { x: at.x, y: at.y } : {}) };
    paint();
  }), [paint]);

  /** Links to the laptop's controls, once at a time. Resolves to what is wrong, or "" when linked. */
  const ensureCompanion = useCallback((): Promise<string> => {
    if (companion.current && !companion.current.paused) return Promise.resolve("");
    linking.current ??= linkCompanion().then((link) => {
      linking.current = null;
      companion.current = link.companion;
      return link.companion?.paused ? "Laptop control is paused. Resume it on the Desktop page in AURA." : link.problem;
    });
    return linking.current;
  }, []);

  const answerReview = useCallback((ok: boolean) => resolver.current?.(ok), []);

  const act = useCallback(async (a: SkyAction): Promise<LiveToolResult> => {
    // The link may still be coming up, or have dropped: an action never fails just because it asked early.
    const problem = live.current.canAct ? await ensureCompanion() : "";
    const f = feed.current, c = companion.current;
    const text = describeAction(a);
    const gen = generation.current;
    const verdict = judgeAction(a, {
      canAct: live.current.canAct,
      companion: !!c && !c.paused,
      // A capture that is not the main screen's shape would put every click in the wrong place.
      // The desktop app only ever hands over the main screen, the same one its helper clicks on.
      surface: !f ? "unknown" : c?.direct ? "monitor" : f.surface() === "monitor" && c && !sameScreen(f.width, f.height, c) ? "window" : f.surface(),
      history: history.current, now: Date.now(),
    });
    if (verdict.decision === "refuse") {
      // The user asked for something to be done: they are told why it was not, never left guessing.
      if (verdict.code === "companion" && problem) setError(problem);
      return { response: { result: "refused", reason: verdict.code === "companion" && problem ? `${verdict.reason} What the user is told on the bar: ${problem}` : verdict.reason } };
    }
    history.current = [...history.current.slice(-60), { key: actionKey(a), at: Date.now() }];
    window.clearTimeout(idleTimer.current);
    setWorking(true);
    setDoing(text);
    ink.current.glow = true;
    paint();
    const cancelled = (): LiveToolResult => { settle(); return { response: { result: "cancelled", reason: "The user stopped this. Wait for what they want next." } }; };
    const glide = SKY_SPEEDS[live.current.profile().speed];
    if (isPointerAction(a.action) && a.x !== undefined && a.y !== undefined) {
      ink.current.cursor = { x: a.x, y: a.y, ms: glide, label: text };
      paint();
      await sleep(glide);
    }
    if (verdict.decision === "review") {
      const ok = await askReview(text, verdict.reason, a);
      if (!ok || gen !== generation.current) {
        settle();
        return { response: { result: "declined", reason: "The user did not approve this step. Do not retry it or reach the same effect another way; ask what they want." } };
      }
    }
    // The user's hand on the mouse wins: wait until it rests, give up if it never does.
    for (let waited = 0; Date.now() - userAt.current < USER_REST_MS; waited += 120) {
      if (gen !== generation.current) return cancelled();
      if (waited > 20_000) { setHeld(false); settle(); return { response: { result: "paused", reason: "The user is using the mouse themselves. Stop and ask before continuing." } }; }
      setHeld(true);
      await sleep(120);
    }
    setHeld(false);
    if (gen !== generation.current || !c) return cancelled();
    try {
      // The laptop can take a moment to start moving; none of that movement is the user's.
      desk?.acting(5000);
      const { detail, at } = await runStep(a, c);
      // Our own pointer move is over: from here on, movement is the user's again.
      desk?.acting(150);
      if (isPointerAction(a.action)) {
        // The click may have landed on the named control rather than the rough spot: the pointer is drawn where it really was.
        if (at && a.action !== "drag") ink.current.cursor = { x: at.x, y: at.y, ms: 90, label: text };
        ink.current.click++;
        paint();
      }
      // Long enough for the app to react, short enough not to be felt; opening something takes a little longer to draw.
      await sleep(a.action === "open_app" || a.action === "open_url" ? 420 : 220);
      const frame = feed.current?.grab(true);
      if (frame) session.current?.sendFrame(frame.jpeg, true);
      settle();
      return { response: { result: "done", detail, note: "A fresh frame was just sent. Check it before the next action." } };
    } catch (e) {
      desk?.acting(150);
      // A dropped link is looked up again before the next action.
      if (e instanceof TypeError || e instanceof SkyLinkLost) companion.current = null;
      settle();
      return { response: { result: "failed", reason: e instanceof Error ? e.message.slice(0, 200) : "The laptop did not answer." } };
    }
  }, [askReview, desk, ensureCompanion, paint, settle]);

  const onTool = useCallback(async (name: string, args: Record<string, unknown>): Promise<LiveToolResult> => {
    if (name === "clear_marks") { marks.current = []; notes.current = []; paint(); return { response: { result: "cleared" }, silent: true }; }
    if (name === "say") {
      const note = parseNote(args, performance.now());
      if (!note) return { response: { result: "empty" }, silent: true };
      notes.current = [...notes.current.filter((n) => performance.now() - n.born < n.ttl).slice(-(MAX_NOTES - 1)), note];
      paint();
      return { response: { result: "shown" }, silent: true };
    }
    if (name === "point" || name === "highlight" || name === "draw") {
      const mark = parseMark(name, args, performance.now());
      if (!mark) return { response: { result: "ignored", reason: "No usable position." }, silent: true };
      marks.current = [...marks.current.filter((m) => performance.now() - m.born < m.ttl).slice(-(MAX_MARKS - 1)), mark];
      paint();
      return { response: { result: "shown" }, silent: true };
    }
    if (name === "act") {
      const action = parseAction(args);
      if (!action) return { response: { result: "refused", reason: "That is not an action Sky Cloud can do." } };
      return act(action);
    }
    return { response: { result: "unknown tool" }, silent: true };
  }, [act, paint]);
  const toolRef = useRef(onTool);
  toolRef.current = onTool;

  /** Ends the connection: nothing is seen or heard after this. */
  const end = useCallback(() => {
    cancelPending();
    window.clearTimeout(idleTimer.current);
    session.current?.close();
    session.current = null;
    feed.current?.stop();
    marks.current = []; notes.current = [];
    ink.current = { cursor: null, click: ink.current.click, review: null, glow: false };
    paint();
    setConn("off"); setVoice(false); setWorking(false); setDoing(""); setHeld(false); setReview(null); setReply(""); setHeard("");
  }, [cancelPending, paint]);
  const endRef = useRef(end);
  endRef.current = end;

  /** Opens the connection, with or without the microphone. `first` is sent as soon as it is up. */
  const connect = useCallback(async (withMic: boolean, first?: string) => {
    if (session.current) return;
    setError(null);
    setConn("connecting");
    setLiveState("connecting");
    let stream: MediaStream;
    try { stream = await pickScreen(); } catch {
      setConn("off");
      setError("Sky Cloud can't see the screen. Turn it on again from the Sky Cloud page in AURA.");
      return;
    }
    history.current = []; marks.current = []; notes.current = [];
    const f = feed.current ?? new ScreenFeed(() => { setError("The screen feed ended."); endRef.current(); });
    feed.current = f;
    await f.start(stream);
    companion.current = null;
    void ensureCompanion();
    let greeted = false;
    const s = new AuraLiveSession(() => {
      const p = live.current.profile();
      return { userName: p.userName, surface: "skycloud", ...(p.customInstructions ? { customInstructions: p.customInstructions } : {}) };
    }, {
      onState: (st) => {
        setLiveState(st);
        if (st === "listening" || st === "speaking") { setError(null); setConn("on"); }
        if (st === "listening" && !greeted) { greeted = true; if (first) s.sendText(first); }
        if (st === "error") { feed.current?.stop(); session.current = null; setConn("off"); setVoice(false); setWorking(false); }
      },
      onUserText: (t, fresh) => { if (fresh) setReply(""); setHeard(t); },
      onAuraText: (t) => setReply(t),
      onTurn: () => {},
      onError: (m) => setError(m.replace(/AURA Live/g, "Sky Cloud")),
      onTool: (name, args) => toolRef.current(name, args),
      onInterrupted: () => cancelPending(),
      onSession: (info) => setCanAct(info.drive),
    });
    session.current = s;
    s.setVideoAvailable(true);
    s.setSpeaker(withMic);
    setVoice(withMic);
    void s.start({ mic: withMic });
  }, [cancelPending, ensureCompanion]);

  /** The microphone / waveform button: start talking, or end the voice connection and keep typing. Resolves to whether voice is on. */
  const toggleVoice = useCallback(async (): Promise<boolean> => {
    const s = session.current;
    if (!s) { await connect(true); return !!session.current; }
    if (live.current.voice) { s.setMic(false); s.setSpeaker(false); setVoice(false); return false; }
    const ok = await s.openMic();
    if (!ok) { setError("Sky Cloud can't use the microphone. You can still type."); return false; }
    s.setSpeaker(true);
    setVoice(true);
    return true;
  }, [connect]);

  const send = useCallback((text: string) => {
    const t = text.trim().slice(0, 1000);
    if (!t) return;
    cancelPending();
    setHeard(t); setReply("");
    if (!session.current) { void connect(false, t); return; }
    session.current.sendText(t);
  }, [cancelPending, connect]);

  /** Stop: ends the current task and stays open. */
  const stopTask = useCallback(() => {
    cancelPending();
    window.clearTimeout(idleTimer.current);
    session.current?.interrupt();
    session.current?.sendNote(skyNote("The user pressed Stop. Stop the current task now and wait for a new instruction."));
    ink.current.cursor = null; ink.current.review = null; ink.current.glow = false;
    paint();
    setWorking(false); setDoing(""); setHeld(false);
  }, [cancelPending, paint]);

  const removeItem = useCallback((id: string) => {
    marks.current = marks.current.filter((m) => m.id !== id);
    notes.current = notes.current.filter((n) => n.id !== id);
    paint();
  }, [paint]);

  /** The user's mouse moved while Sky Cloud was working. */
  const userInput = useCallback(() => { userAt.current = Date.now(); }, []);

  // About one frame a second, only when the screen changed.
  useEffect(() => {
    if (conn === "off") return;
    const timer = window.setInterval(() => {
      const frame = feed.current?.grab();
      if (frame) session.current?.sendFrame(frame.jpeg, frame.changed);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [conn]);

  // Esc everywhere and the mouse watch are on only while Sky Cloud is doing something.
  const busy = working || !!review;
  useEffect(() => { desk?.busy(busy); }, [desk, busy]);
  useEffect(() => () => endRef.current(), []);

  return {
    conn, liveState, voice, working, doing, held, error, setError, reply, heard, review, canAct, busy,
    connect, toggleVoice, send, stopTask, end, answerReview, removeItem, userInput, onTool,
  };
}
export type SkyCloud = ReturnType<typeof useSkyCloud>;
