/**
 * Sky Cloud session, run inside the desktop app's floating bar: one Live connection, the whole
 * main screen as its eyes, ink and Sky Cloud's own pointer on the see-through layer, the safety
 * gate and the laptop executor. There are no modes: asked "where", it points; asked "do it", it acts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AuraLiveSession, type LiveState, type LiveToolResult } from "../auraLive";
import { authHeaders } from "../authHeaders";
import { SKY_BRAIN, type SkyBrainReply } from "./skyBrain";
import { ScreenFeed, pickScreen, zoomArea } from "./skyCapture";
import { inkState, type SkyDesktop, type SkyInkState } from "./skyDesktop";
import { linkCompanion, runStep, sameScreen, SkyLinkLost, type SkyCompanion } from "./skyDrive";
import { judgeAction, SKY_LIMITS, actionKey, type SkyHistory } from "./skyGuard";
import { describeAction, describeThink, isAimed, isSkyTool, onlyLooks, parsePlan, parseMark, parseNote, parseThink, skyContinue, skyNote, skyOutcome, SKY_SPEEDS, type SkyAction, type SkyMark, type SkyNote, type SkySpeed } from "./skyProtocol";
import { runPlan, shorten, SkyDrafts, SkyTask, SKY_TASK } from "./skyTask";

export type SkyConn = "off" | "connecting" | "on";
export type SkyReview = { id: number; text: string; reason: string };
export type SkyProfile = { userName: string; customInstructions?: string; speed: SkySpeed };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const MAX_MARKS = 12, MAX_NOTES = 3;
/** How long the user's mouse must rest before Sky Cloud takes the pointer back. */
const USER_REST_MS = 500;
/** How much of a long result the voice model is shown; the whole of it is kept as a draft. */
const SHOWN = 1500;
const grid = (v: number) => Math.round(v * 1000);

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
  /** Long text being carried: what was thought, read or printed. */
  const drafts = useRef(new SkyDrafts());
  /** What the last step left on the screen, for the stronger mind to plan from. */
  const lastSeen = useRef("");
  const thinks = useRef(0);
  const thinking = useRef<AbortController | null>(null);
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
    thinking.current?.abort();
    thinking.current = null;
  }, []);

  /** Takes Sky Cloud's pointer and the screen glow away, a moment after the last thing it did. */
  const rest = useCallback((ms = 2500) => {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => { if (task.current.active) return; ink.current.cursor = null; ink.current.glow = false; paint(); }, ms);
  }, [paint]);

  /** The task is over: finished, stopped, or replaced by a new instruction. */
  const endTask = useCallback(() => {
    task.current.end();
    thinks.current = 0;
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
      if (next === "nudge") { session.current?.sendNote(skyNote(skyContinue({ ...task.current.brief(), drafts: drafts.current.list() }))); watchRef.current(SKY_TASK.stallMs); }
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

  const act = useCallback(async (asked: SkyAction): Promise<LiveToolResult> => {
    let a = asked;
    // A draft's name stands for its whole text: it is put in before the safety gate reads the action.
    if (a.from) {
      const text = drafts.current.get(a.from);
      if (text === undefined) return { response: { result: "refused", reason: `There is no draft called ${a.from}. Drafts you have: ${drafts.current.list().join("; ") || "none"}.` } };
      a = { ...a, text };
    }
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
    if (a.action === "zoom") {
      // Nothing is touched: a closer picture of one part of the screen goes to the model.
      const area = zoomArea(a.x ?? 0.5, a.y ?? 0.5, a.amount);
      const jpeg = f?.zoom(area);
      if (!jpeg) return { response: { result: "failed", reason: "The screen picture is not available right now." } };
      session.current?.sendFrame(jpeg, true);
      task.current.activity();
      return { response: { result: "done", area: `x ${grid(area.x0)}-${grid(area.x1)}, y ${grid(area.y0)}-${grid(area.y1)}`, note: "The picture just sent is that part of the screen enlarged. Its lines are labelled with real screen coordinates: x on the upright lines, y on the level ones. Read the position of what you want off them and use it in the next action. Ordinary frames follow." } };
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
        // A command is shown whole: the user approves exactly what will run.
        const ok = await askReview(a.action === "run" && a.cmd ? `Run “${a.cmd.slice(0, 400)}”${a.cwd ? ` in ${a.cwd}` : ""}` : text, verdict.reason, a);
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
      // A command that ended with an error is a step that did not go through: the task is not done yet.
      t.outcome(!(a.action === "run" && /^exit code (?!0\b)/.test(step.detail)));
      if (step.seen) lastSeen.current = `${step.detail.slice(0, 300)}\nControls on the screen: ${step.seen}`.slice(0, SKY_BRAIN.screen);
      if (pointer) {
        // The click may have landed on the named control rather than the rough spot: the pointer is drawn where it really was.
        if (step.at && a.action !== "drag") ink.current.cursor = { x: step.at.x, y: step.at.y, ms: 80, label: text };
        ink.current.click++;
        paint();
      }
      // Long enough for the app to react, short enough not to be felt. Current apps wait themselves.
      if (!step.settled && a.action !== "look") await sleep(a.action === "open_app" || a.action === "open_url" ? 420 : 220);
      // Steps that only read, or that work on files and the clipboard, leave the screen as it was.
      const unseen = onlyLooks(a) || a.action === "files" || a.action === "clip";
      const frame = unseen ? null : feed.current?.grab(true);
      if (frame) session.current?.sendFrame(frame.jpeg, true);
      // Long text is kept whole as a draft; the model sees the start and passes the draft's name on.
      const carried = (label: string, always = false) => {
        if (!always && step.detail.length <= SHOWN) return { text: step.detail };
        const draft = drafts.current.put(label, step.detail);
        return { text: shorten(step.detail, SHOWN, draft), draft };
      };
      if (a.action === "read") {
        if (!step.detail) return { response: { result: "done", text: "No words could be read from this window. Go by the newest frame.", note: "Go on with the next action." } };
        return { response: { result: "done", ...carried("words of a window"), note: "These are the words in the window in front, top to bottom. Go on with the next action." } };
      }
      if (isSkyTool(a.action)) {
        const reads = (a.action === "files" && a.op === "read") || (a.action === "clip" && a.op === "read");
        const kept = reads ? carried(a.action === "clip" ? "clipboard" : `file ${a.path?.split(/[\\/]/).pop() ?? ""}`, a.action === "files") : a.action === "run" ? carried("command output") : { text: step.detail };
        return {
          response: {
            result: "done", detail: kept.text, ...("draft" in kept ? { draft: kept.draft } : {}), ...(step.seen ? { controls: step.seen } : {}),
            note: a.action === "run" ? "This is what the command printed, with its exit code first (0 means it ran clean). Read it before the next step." : "Go straight on with the next action; call finish when the whole goal is reached and checked.",
          },
        };
      }
      if (a.action === "look") {
        return { response: { result: "done", controls: step.detail || "No control names could be read from this window. Go by the newest frame.", note: "Each control is \"name\" x,y on the 0-1000 grid. Go on with the next action." } };
      }
      return { response: { result: "done", detail: step.detail, ...(step.seen ? { controls: step.seen } : {}), note: "A fresh frame was just sent. Go straight on with the next action; call finish when the whole goal is visibly reached." } };
    } catch (e) {
      desk?.acting(150);
      // A dropped link is looked up again before the next action.
      if (e instanceof TypeError || e instanceof SkyLinkLost) companion.current = null;
      t.outcome(false);
      return { response: { result: "failed", reason: e instanceof Error ? e.message.slice(0, 200) : "The laptop did not answer." } };
    } finally {
      flying.current = Math.max(0, flying.current - 1);
      setHeld(false);
      // The model normally goes straight on by itself. If its answer got lost, it is reminded.
      watch(t.stepEnded());
    }
  }, [askReview, cancelPending, desk, endTask, ensureCompanion, paint, watch]);

  /**
   * Hands a piece of thinking to the stronger, slower mind on the server: a plan, careful writing,
   * a web search or a whole file of code. What comes back is kept as a draft, so the voice model
   * never has to repeat it.
   */
  const think = useCallback(async (args: Record<string, unknown>): Promise<LiveToolResult> => {
    const req = parseThink(args);
    if (!req) return { response: { result: "refused", reason: "Say what is wanted in ask." } };
    if (!live.current.canAct) return { response: { result: "refused", reason: "This account can guide but not plan, search or write code. That needs AURA Ultra." } };
    if (++thinks.current > SKY_BRAIN.perTask) return { response: { result: "refused", reason: "This task has already asked for a great deal of thinking. Finish with what you have, or tell the user in one sentence where it stands." } };
    const source = req.from ? drafts.current.get(req.from) : undefined;
    if (req.from && source === undefined) return { response: { result: "refused", reason: `There is no draft called ${req.from}. Drafts you have: ${drafts.current.list().join("; ") || "none"}.` } };
    const t = task.current, gen = generation.current, label = describeThink(req);
    const ctl = new AbortController();
    thinking.current = ctl;
    t.hold();
    window.clearTimeout(taskTimer.current);
    window.clearTimeout(idleTimer.current);
    setWorking(true); setDoing(label);
    ink.current.glow = true;
    paint();
    try {
      const res = await fetch("/api/sky-brain", {
        method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(SKY_BRAIN.budget[req.kind] + 10_000)]),
        body: JSON.stringify({
          kind: req.kind, ask: req.ask, ...(req.lang ? { lang: req.lang } : {}), ...(req.note ? { note: req.note } : {}), ...(source ? { source: source.slice(0, SKY_BRAIN.source) } : {}),
          ...(lastSeen.current ? { screen: lastSeen.current } : {}), ...(t.brief().goal || t.brief().latest ? { goal: (t.brief().goal || t.brief().latest).slice(0, SKY_BRAIN.goal) } : {}),
        }),
      });
      const reply = (await res.json().catch(() => null)) as SkyBrainReply | null;
      if (gen !== generation.current) return { response: { result: "cancelled", reason: "Something new came in meanwhile. Follow the newest instruction." } };
      if (!reply?.ok) return { response: { result: "failed", reason: reply?.error ?? "The stronger mind did not answer. Carry on by yourself." } };
      const draft = drafts.current.put(req.kind === "code" ? `code${req.lang ? ` in ${req.lang}` : ""}` : req.kind, reply.text);
      if (req.kind === "plan") t.plan(reply.text);
      t.note(`${label}: kept as ${draft}`);
      const note = req.kind === "plan" ? "Follow these steps in order, checking each against the screen. Start with the first one now."
        : req.kind === "code" ? `The whole file is draft ${draft}. Save it with files write and from ${draft}, then run it and read the output.`
        : `The whole text is draft ${draft}: give from ${draft} to type it, save it or copy it. Go on with the task.`;
      return { response: { result: "done", draft, text: shorten(reply.text, SKY_BRAIN.shown[req.kind], draft), ...(reply.sources?.length ? { sources: reply.sources.slice(0, 5).map((x) => `${x.title} ${x.url}`) } : {}), note } };
    } catch {
      return { response: { result: gen !== generation.current ? "cancelled" : "failed", reason: gen !== generation.current ? "Something new came in meanwhile. Follow the newest instruction." : "The stronger mind could not be reached. Carry on by yourself, or try once more." } };
    } finally {
      if (thinking.current === ctl) thinking.current = null;
      watch(t.release());
      // Thought about without anything being done: the bar goes back to rest.
      if (!t.active) { setWorking(false); setDoing(""); rest(); }
    }
  }, [paint, rest, watch]);

  const onTool = useCallback(async (name: string, args: Record<string, unknown>): Promise<LiveToolResult> => {
    task.current.activity();
    if (name === "think") return think(args);
    if (name === "finish") {
      const outcome = skyOutcome(args["outcome"]);
      // "Done" with nothing to show for it is sent back once to be checked, the way a person checks their work.
      const back = task.current.mayFinish(outcome, typeof args["proof"] === "string" ? args["proof"] : "");
      if (back) { watch(SKY_TASK.stallMs); return { response: { result: "not ended", reason: back } }; }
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
  }, [act, endTask, paint, think, watch]);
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
    drafts.current.clear(); lastSeen.current = ""; thinks.current = 0;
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
      onUserText: (t, fresh) => { task.current.activity(); task.current.heard(t); if (fresh) { setReply(""); if (!task.current.active) { thinks.current = 0; task.current.fresh(); } } setHeard(t); },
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
    thinks.current = 0;
    task.current.fresh();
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
