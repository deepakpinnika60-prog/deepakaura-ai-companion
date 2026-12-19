/**
 * A small computer screen where Sky Cloud is shown doing one task from start to finish, with the real dock,
 * its real pointer and the light it puts round the screen while it works. It plays by itself with a button
 * that stops it; visitors who prefer less motion get the first scene and the same controls. Nothing here
 * touches the real screen or the microphone.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Check, FileText, Folder, Globe, Mail, Music, Pause, Play } from "lucide-react";
import { SkyBar, type SkyBarView } from "./SkyBar";
import { SkyPointer } from "./skyFx";

type Scene = { ms: number; caption: string; view: SkyBarView; typing?: boolean; keys?: boolean; said?: string; pointer?: [number, number]; label?: string; hit?: "app" | "save"; open?: boolean; saved?: boolean; text?: string };
const base = { voice: true, reply: "", error: null, review: null } as const;
const NOTE = "Meeting notes\n• Launch on Friday\n• Deepak owns the demo";
const SAID = "Notepad lo meeting notes rasi save chey";
// The screen is drawn at this size and scaled to fit, so every pointer stop lands on the same thing at any width.
const W = 760, H = 475;
const SCENES: Scene[] = [
  { ms: 2600, caption: "Press Ctrl + Space in any app. The dock drops in.", view: { ...base, voice: false, state: "idle", status: "Talk or type", working: false }, typing: true, keys: true },
  { ms: 3200, caption: "Say what you want, in your own words.", view: { ...base, state: "hearing", status: "Listening", working: false }, said: SAID },
  { ms: 1700, caption: "It works out the steps by itself.", view: { ...base, state: "thinking", status: "Thinking", working: false }, said: SAID },
  { ms: 2800, caption: "It opens the app itself.", view: { ...base, state: "working", status: "Open Notepad", working: true, steps: 1 }, pointer: [292, 436], label: "Notepad", hit: "app", open: true },
  { ms: 3600, caption: "It types for you.", view: { ...base, state: "working", status: "Type “Meeting notes”", working: true, steps: 2 }, pointer: [430, 262], label: "Typing", open: true, text: NOTE },
  { ms: 2800, caption: "It keeps going until the whole task is done.", view: { ...base, state: "working", status: "Click “Save”", working: true, steps: 3 }, pointer: [152, 176], label: "Save", hit: "save", open: true, text: NOTE },
  { ms: 3600, caption: "Then it tells you, in a few words.", view: { ...base, state: "speaking", status: "Speaking", working: false, reply: "Done. Saved as Meeting notes in Documents." }, open: true, saved: true, text: NOTE },
];
const noop = () => {};

/** Text that appears a few letters at a time, the way it would if someone were typing it. */
function useTyped(text: string, animate: boolean) {
  const [shown, setShown] = useState({ text, n: text.length });
  useEffect(() => {
    if (!animate || !text) { setShown({ text, n: text.length }); return; }
    setShown((cur) => (cur.text === text ? cur : { text, n: 0 }));
    const step = Math.max(1, Math.ceil(text.length / 48));
    const id = window.setInterval(() => setShown((cur) => (cur.text !== text || cur.n >= text.length ? cur : { text, n: cur.n + step })), 40);
    return () => window.clearInterval(id);
  }, [text, animate]);
  return shown.text === text ? text.slice(0, shown.n) : animate ? "" : text;
}

export function SkyStage() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => { setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  const scene = SCENES[index] ?? SCENES[0]!;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % SCENES.length), scene.ms);
    return () => window.clearTimeout(id);
  }, [playing, index, scene.ms]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => { el.style.setProperty("--k", String(el.clientWidth / W)); setReady(true); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const note = useTyped(scene.text ?? "", playing);
  const said = useTyped(scene.said ?? "", playing);
  // The screen leans a little towards the mouse.
  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--ry", `${(((e.clientX - r.left) / r.width) - 0.5) * 7}deg`);
    e.currentTarget.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 5}deg`);
  };
  const level = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.setProperty("--rx", "0deg"); e.currentTarget.style.setProperty("--ry", "0deg"); };
  const [px, py] = scene.pointer ?? [W / 2, 62];
  return (
    <section className="sc-stage" aria-label="Sky Cloud doing a task, step by step">
      <div className="sc-tilt" onPointerMove={lean} onPointerLeave={level}>
        <div ref={frame} className="sc-frame" data-ready={ready} aria-hidden="true">
          <div className="sc-screen" style={{ width: W, height: H }}>
            <i className="sc-wall" />
            <div className="sc-dockslot"><SkyBar preview view={scene.view} typing={scene.typing === true} onTyping={noop} onSend={noop} onVoice={noop} onStop={noop} onMinimize={noop} onReview={noop} /></div>
            {scene.keys && <p className="sc-keys"><kbd>Ctrl</kbd><b>+</b><kbd>Space</kbd></p>}
            {scene.said && <p className="sc-heard">“{said}<i />”</p>}
            <div className="sc-win" data-open={scene.open === true} data-first={scene.hit === "app"}>
              <header><i /><i /><i /><span>{scene.saved ? "Meeting notes.txt" : "Untitled"} · Notepad</span></header>
              <nav><span data-hit={scene.hit === "save"}>Save</span><span>Edit</span><span>View</span></nav>
              <pre>{note}<b /></pre>
            </div>
            {scene.saved && <p className="sc-toast"><Check />Saved to Documents</p>}
            <div className="sc-task"><span data-hit={scene.hit === "app"}><FileText /></span><span><Folder /></span><span><Globe /></span><span><Mail /></span><span><Music /></span></div>
            <p className="sc-busy" data-on={scene.view.working}><i />Sky Cloud is working<kbd>Esc</kbd><kbd>Esc</kbd></p>
            <span className="sc-ptr" data-on={!!scene.pointer} style={{ "--px": `${px}px`, "--py": `${py}px` } as CSSProperties}>
              <SkyPointer />{scene.label && <em key={scene.label}>{scene.label}</em>}{scene.hit && <i key={index} />}
            </span>
            <i className="sc-edge" data-on={scene.view.working} />
          </div>
        </div>
      </div>
      <div className="sc-foot">
        <p className="sc-cap"><b>{index + 1}</b><span key={index}>{scene.caption}</span></p>
        <div className="sc-ctl">
          {SCENES.map((s, i) => (
            <button key={s.caption} type="button" className="sc-seg" style={{ "--ms": `${s.ms}ms` } as CSSProperties} data-done={i < index} data-run={i === index && playing}
              aria-label={`Step ${i + 1} of ${SCENES.length}`} aria-current={i === index ? "step" : undefined} onClick={() => { setPlaying(false); setIndex(i); }}><i /></button>
          ))}
          <button type="button" className="sc-play" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}{playing ? "Pause demo" : "Play demo"}
          </button>
        </div>
      </div>
    </section>
  );
}
