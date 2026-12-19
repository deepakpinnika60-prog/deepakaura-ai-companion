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
import { describeAction, isAimed, parsePlan, parseMark, parseNote, skyContinue, skyNote, skyOutcome, SKY_SPEEDS, type SkyAction, type SkyMark, type SkyNote, type SkySpeed } from "./skyProtocol";
import { runPlan, SkyTask, SKY_TASK } from "./skyTask";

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
  const [steps, setSteps] = useState(0);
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
  const task = useRef(new SkyTask());
  const taskTimer = useRef(0);
  const flying = useRef(0);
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

  /** Takes Sky Cloud's pointer and the screen glow away, a moment after the last thing it did. */
  const rest = useCallback((ms = 2500) => {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => { if (task.current.active) return; ink.current.cursor = null; ink.current.glow = false; paint(); }, ms);
  }, [paint]);

  /** The task is over: finished, stopped, or replaced by a new instruction. */
  const endTask = useCallback(() => {
    task.current.end();
    window.clearTimeout(taskTimer.current);
    setWorking(false); setDoing(""); setHeld(false); setSteps(0);
    rest();
  }, [rest]);

  /**
   * The model went quiet in the middle of a task (it ended its turn, or a sound cut it off). If nothing
   * happens in the next moment, it is told to carry on, so one request is carried through to the end.
   */
  const watch = useCallback((ms: number) => {
    const ticket = task.current.quiet();
    if (ticket === null) return;
    window.clearTimeout(taskTimer.current);
    taskTimer.current = window.setTimeout(() => {
      const next = task.current.check(ticket);
      // A reminder can itself get lost (the connection was being renewed): silence after it is watched too.
      if (next === "nudge") { session.current?.sendNote(skyNote(skyContinue(task.current.brief()))); watchRef.current(SKY_TASK.stallMs); }
      else if (next === "give-up") { endTask(); setReply("I stopped part-way. Say or type “continue” and I'll carry on."); }
    }, ms);
  }, [endTask]);
  const watchRef = useRef(watch);
  watchRef.current = watch;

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
    // A new action while an older one is still waiting means the older one was cut off: it is dropped.
    if (flying.current > 0) cancelPending();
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
    if (!c) return { response: { result: "failed", reason: "The laptop did not answer." } };
    history.current = [...history.current.slice(-60), { key: actionKey(a), at: Date.now() }];
    const t = task.current;
    t.stepStarted();
    flying.current++;
    window.clearTimeout(idleTimer.current);
    window.clearTimeout(taskTimer.current);
    setWorking(true); setSteps(t.steps); setDoing(text);
    ink.current.glow = true;
    paint();
    try {
      const glide = SKY_SPEEDS[live.current.profile().speed];
      // Typing into a named box travels there too: the box is clicked before the text goes in.
      const pointer = isAimed(a);
      if (verdict.decision === "review") {
        // The pointer goes to the spot first, so the user sees exactly what is about to be pressed.
        if (pointer) { ink.current.cursor = { x: a.x!, y: a.y!, ms: glide, label: text }; paint(); await sleep(glide); }
        const ok = await askReview(text, verdict.reason, a);
        if (!ok || gen !== generation.current) {
          endTask();
          return { response: { result: "declined", reason: "The user did not approve this step. Do not retry it or reach the same effect another way; ask what they want." } };
        }
      }
      // The user's hand on the mouse wins: wait until it rests, give up if it never does.
      for (let waited = 0; Date.now() - userAt.current < USER_REST_MS; waited += 120) {
        if (gen !== generation.current) return { response: { result: "cancelled", reason: "This step was dropped before it was done. Check the newest frame." } };
        if (waited > 20_000) { endTask(); return { response: { result: "paused", reason: "The user is using the mouse themselves. Stop and ask before continuing." } }; }
        setHeld(true);
        await sleep(120);
      }
      setHeld(false);
      if (gen !== generation.current) return { response: { result: "cancelled", reason: "This step was dropped before it was done. Check the newest frame." } };
      // Sky Cloud's pointer and the real one set off together and arrive together.
      if (pointer && verdict.decision !== "review") { ink.current.cursor = { x: a.x!, y: a.y!, ms: glide, label: text }; paint(); }
      // The laptop can take a moment to start moving; none of that movement is the user's.
      desk?.acting(5000);
      const step = await runStep(a, c, glide);
      // Our own pointer move is over: from here on, movement is the user's again.
      desk?.acting(150);
      t.note(text);
      if (pointer) {
        // The click may have landed on the named control rather than the rough spot: the pointer is drawn where it really was.
        if (step.at && a.action !== "drag") ink.current.cursor = { x: step.at.x, y: step.at.y, ms: 80, label: text };
        ink.current.click++;
        paint();
      }
      // Long enough for the app to react, short enough not to be felt. Current apps wait themselves.
      if (!step.settled && a.action !== "look") await sleep(a.action === "open_app" || a.action === "open_url" ? 420 : 220);
      const frame = feed.current?.grab(true);
      if (frame) session.current?.sendFrame(frame.jpeg, true);
      if (a.action === "read") {
        return { response: { result: "done", text: step.detail || "No words could be read from this window. Go by the newest frame.", note: "These are the words in the window in front, top to bottom. Go on with the next action." } };
      }
      if (a.action === "look") {
        return { response: { result: "done", controls: step.detail || "No control names could be read from this window. Go by the newest frame.", note: "Each control is \"name\" x,y on the 0-1000 grid. Go on with the next action." } };
      }
      return { response: { result: "done", detail: step.detail, ...(step.seen ? { controls: step.seen } : {}), note: "A fresh frame was just sent. Go straight on with the next action; call finish when the whole goal is visibly reached." } };
    } catch (e) {
      desk?.acting(150);
      // A dropped link is looked up again before the next action.
      if (e instanceof TypeError || e instanceof SkyLinkLost) companion.current = null;
      return { response: { result: "failed", reason: e instanceof Error ? e.message.slice(0, 200) : "The laptop did not answer." } };
    } finally {
      flying.current = Math.max(0, flying.current - 1);
      setHeld(false);
      // The model normally goes straight on by itself. If its answer got lost, it is reminded.
      watch(t.stepEnded());
    }
  }, [askReview, cancelPending, desk, endTask, ensureCompanion, paint, watch]);

  const onTool = useCallback(async (name: string, args: Record<string, unknown>): Promise<LiveToolResult> => {
    task.current.activity();
    if (name === "finish") {
      const outcome = skyOutcome(args["outcome"]);
      endTask();
      // Done and stopped need no more words; when the user is needed, the model has just said why.
      return { response: { result: "ended", outcome }, silent: true };
    }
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
      const plan = parsePlan(args);
      if (!plan.length) return { response: { result: "refused", reason: "That is not an action Sky Cloud can do." } };
      // Steps sent together are done one after another here, with no trip back to the model in between.
      const gen = generation.current;
      return runPlan(plan, act, describeAction, () => gen === generation.current);
    }
    return { response: { result: "unknown tool" }, silent: true };
  }, [act, endTask, paint]);
  const toolRef = useRef(onTool);
  toolRef.current = onTool;

  /** Ends the connection: nothing is seen or heard after this. */
  const end = useCallback(() => {
    cancelPending();
    task.current.end();
    window.clearTimeout(idleTimer.current);
    window.clearTimeout(taskTimer.current);
    session.current?.close();
    session.current = null;
    feed.current?.stop();
    marks.current = []; notes.current = [];
    ink.current = { cursor: null, click: ink.current.click, review: null, glow: false };
    paint();
    setConn("off"); setVoice(false); setWorking(false); setDoing(""); setSteps(0); setHeld(false); setReview(null); setReply(""); setHeard("");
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
        if (st === "error") { feed.current?.stop(); session.current = null; task.current.end(); window.clearTimeout(taskTimer.current); setConn("off"); setVoice(false); setWorking(false); setSteps(0); }
      },
      onUserText: (t, fresh) => { task.current.activity(); task.current.heard(t); if (fresh) setReply(""); setHeard(t); },
      onAuraText: (t) => { task.current.activity(); setReply(t); },
      onTurn: () => {},
      onError: (m) => setError(m.replace(/AURA Live/g, "Sky Cloud")),
      onTool: (name, args) => toolRef.current(name, args),
      // A sound in the room cuts the model off as easily as a word does. Neither ends the task by itself:
      // real words reach the model, which follows them; after a mere sound it is told to carry on.
      onInterrupted: () => { task.current.interrupted(); watch(SKY_TASK.afterCutMs); },
      onTurnEnd: () => watch(SKY_TASK.afterTurnMs),
      onSession: (info) => setCanAct(info.drive),
    });
    session.current = s;
    s.setVideoAvailable(true);
    s.setSpeaker(withMic);
    setVoice(withMic);
    void s.start({ mic: withMic });
  }, [ensureCompanion, watch]);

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
    // A typed instruction replaces whatever was running.
    if (task.current.active) endTask();
    task.current.heard(t);
    setHeard(t); setReply("");
    if (!session.current) { void connect(false, t); return; }
    session.current.sendText(t);
  }, [cancelPending, connect, endTask]);

  /** Stop: ends the current task and stays open. */
  const stopTask = useCallback(() => {
    cancelPending();
    endTask();
    window.clearTimeout(idleTimer.current);
    session.current?.interrupt();
    session.current?.sendNote(skyNote("The user pressed Stop. Stop the current task now and wait for a new instruction."));
    ink.current.cursor = null; ink.current.review = null; ink.current.glow = false;
    paint();
  }, [cancelPending, endTask, paint]);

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
    conn, liveState, voice, working, doing, steps, held, error, setError, reply, heard, review, canAct, busy,
    connect, toggleVoice, send, stopTask, end, answerReview, removeItem, userInput, onTool,
  };
}
export type SkyCloud = ReturnType<typeof useSkyCloud>;
