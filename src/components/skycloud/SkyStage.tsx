/**
 * A small desktop where Sky Cloud is shown doing one task, step by step, with the real dock.
 * It plays by itself, with a button that stops it; visitors who prefer less motion get the first
 * scene and the same controls. Nothing here touches the screen or the microphone.
 */
import { useEffect, useState } from "react";
import { FileText, Folder, Globe, MousePointer2, Pause, Play } from "lucide-react";
import { SkyBar, type SkyBarView } from "./SkyBar";

type Scene = { caption: string; view: SkyBarView; typing: boolean; said?: string; pointer?: [number, number]; app?: "notes" | "saved"; text?: string };
const base = { voice: true, reply: "", error: null, review: null } as const;
const SCENES: Scene[] = [
  { caption: "Press Ctrl + Space in any app. The dock drops in.", view: { ...base, voice: false, state: "idle", status: "Talk or type", working: false }, typing: true },
  { caption: "Say what you want, in your own words.", view: { ...base, state: "hearing", status: "Listening", working: false }, typing: false, said: "Notepad lo meeting notes rasi save chey" },
  { caption: "It opens the app itself.", view: { ...base, state: "working", status: "Open Notepad", working: true, steps: 1 }, typing: false, pointer: [8, 87], app: "notes" },
  { caption: "It types for you.", view: { ...base, state: "working", status: "Type “Meeting notes”", working: true, steps: 2 }, typing: false, pointer: [46, 52], app: "notes", text: "Meeting notes\n• Launch on Friday\n• Deepak owns the demo" },
  { caption: "It keeps going until the whole task is done.", view: { ...base, state: "working", status: "Click “Save”", working: true, steps: 3 }, typing: false, pointer: [23, 37], app: "notes", text: "Meeting notes\n• Launch on Friday\n• Deepak owns the demo" },
  { caption: "Then it tells you, in a few words.", view: { ...base, state: "speaking", status: "Speaking", working: false, reply: "Done. Saved as Meeting notes in Documents." }, typing: false, app: "saved", text: "Meeting notes\n• Launch on Friday\n• Deepak owns the demo" },
];
const noop = () => {};

export function SkyStage() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => { setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % SCENES.length), 2600);
    return () => window.clearInterval(id);
  }, [playing]);
  const scene = SCENES[index] ?? SCENES[0]!;
  return (
    <section className="sk-stage" aria-label="Sky Cloud doing a task, step by step">
      <div className="sk-desk" aria-hidden="true">
        <div className="sk-desk-dock"><SkyBar preview view={scene.view} typing={scene.typing} onTyping={noop} onSend={noop} onVoice={noop} onStop={noop} onMinimize={noop} onReview={noop} /></div>
        {scene.said && <p className="sk-desk-said">“{scene.said}”</p>}
        <div className="sk-win" data-open={!!scene.app}>
          <header><i /><i /><i /><span>{scene.app === "saved" ? "Meeting notes.txt" : "Untitled"} · Notepad</span></header>
          <nav><span data-hit={index === 4}>Save</span><span>Edit</span><span>View</span></nav>
          <pre>{scene.text ?? ""}<b /></pre>
        </div>
        <div className="sk-tray"><span data-hit={index === 2}><FileText /></span><span><Folder /></span><span><Globe /></span></div>
        {scene.pointer && (
          <span className="sk-ptr" style={{ left: `${scene.pointer[0]}%`, top: `${scene.pointer[1]}%` }}>
            <MousePointer2 fill="currentColor" /><i key={index} />
          </span>
        )}
        <i className="sk-desk-glow" data-on={scene.view.working} />
      </div>
      <div className="sk-stage-foot">
        <p><b>{index + 1}</b>{scene.caption}</p>
        <div className="sk-dots">
          {SCENES.map((s, i) => (
            <button key={s.caption} type="button" aria-label={`Step ${i + 1} of ${SCENES.length}`} aria-current={i === index ? "step" : undefined} onClick={() => { setPlaying(false); setIndex(i); }} />
          ))}
          <button type="button" className="sk-play" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}{playing ? "Pause demo" : "Play demo"}
          </button>
        </div>
      </div>
    </section>
  );
}
