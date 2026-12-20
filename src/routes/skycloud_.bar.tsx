import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SkyBar, type SkyBarState } from "@/components/skycloud/SkyBar";
import { skyDesktop } from "@/lib/skycloud/skyDesktop";
import { agentLabel } from "@/lib/skycloud/skyAgents";
import { skySpeed } from "@/lib/skycloud/skyProtocol";
import { useSkyCloud } from "@/lib/skycloud/useSkyCloud";

// The page inside the desktop app's floating bar window. In a browser tab it only points to the Sky Cloud page.
export const Route = createFileRoute("/skycloud_/bar")({
  head: () => ({ meta: [{ title: "Sky Cloud" }, { name: "robots", content: "noindex" }] }),
  component: SkyBarWindow,
});

function SkyBarWindow() {
  // The desktop bridge exists only in the app, so the server and the first paint render nothing.
  const [mounted, setMounted] = useState(false);
  const [desk, setDesk] = useState<ReturnType<typeof skyDesktop>>(null);
  useEffect(() => { setDesk(skyDesktop()); setMounted(true); }, []);
  const name = useRef("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [typing, setTyping] = useState(true);
  const wrap = useRef<HTMLDivElement>(null);
  const lastEsc = useRef(0);

  useEffect(() => {
    const read = (user: { email?: string; user_metadata?: Record<string, unknown> } | undefined) => {
      setSignedIn(!!user);
      const meta = user?.user_metadata ?? {};
      const full = meta["full_name"] ?? meta["name"];
      name.current = typeof full === "string" && full ? full : (user?.email ?? "").split("@")[0] ?? "";
    };
    void supabase.auth.getSession().then(({ data }) => read(data.session?.user));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => read(session?.user));
    return () => data.subscription.unsubscribe();
  }, []);

  const sky = useSkyCloud(desk, () => {
    const custom = localStorage.getItem("sky.instructions") || "";
    return { userName: name.current, speed: skySpeed(localStorage.getItem("sky.speed")), ...(custom ? { customInstructions: custom } : {}) };
  });
  const api = useRef(sky);
  api.current = sky;

  // The window is see-through: only the bar itself is painted.
  useLayoutEffect(() => {
    const root = document.documentElement, body = document.body;
    const before = [root.style.background, body.style.background, body.style.overflow];
    root.style.background = "transparent"; body.style.background = "transparent"; body.style.overflow = "hidden";
    return () => { [root.style.background, body.style.background, body.style.overflow] = before as [string, string, string]; };
  }, []);

  // The window is exactly as tall as the bar and whatever hangs under it.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el || !desk) return;
    const report = () => desk.resize(Math.ceil(el.getBoundingClientRect().height) + 16);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [desk]);

  // Nothing connected means nothing to listen with: always offer the text field.
  useEffect(() => { if (sky.conn === "off") setTyping(true); }, [sky.conn]);

  /** Esc twice within a second stops the task. */
  const escape = useCallback(() => {
    const now = Date.now(), s = api.current;
    if (s.review) { s.answerReview(false); lastEsc.current = 0; return; }
    if (now - lastEsc.current < 1000) { lastEsc.current = 0; s.stopTask(); } else lastEsc.current = now;
  }, []);

  const minimize = useCallback(() => { api.current.end(); desk?.hide(); }, [desk]);

  const voice = useCallback(() => {
    // Voice shrinks the bar to the orb; without it (or when the microphone is refused) the text field stays.
    void api.current.toggleVoice().then((on) => setTyping(!on));
  }, []);

  // "Carry on" pressed on the Sky Cloud page: the task's goal and what was done are handed to the bar once.
  const resume = useCallback(() => {
    const text = localStorage.getItem("sky.resume");
    if (!text) return;
    localStorage.removeItem("sky.resume");
    api.current.send(text);
  }, []);
  useEffect(() => {
    resume();
    const onStore = (e: StorageEvent) => { if (e.key === "sky.resume" && e.newValue) resume(); };
    window.addEventListener("storage", onStore);
    return () => window.removeEventListener("storage", onStore);
  }, [resume]);

  useEffect(() => {
    if (!desk) return;
    return desk.onEvent((e) => {
      const s = api.current;
      if (e.type === "hidden") s.end();
      else if (e.type === "shown") { setTyping(!s.voice); resume(); }
      else if (e.type === "escape") escape();
      else if (e.type === "user-input") s.userInput();
      else if (e.type === "removed") s.removeItem(e.id);
      else if (e.type === "review") s.answerReview(e.ok);
    });
  }, [desk, escape, resume]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = api.current;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); voice(); return; }
      if (e.key === "Escape") { escape(); return; }
      if (e.key === "Enter" && s.review) { e.preventDefault(); s.answerReview(true); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [escape, voice]);

  if (!mounted) return <main className="sky-workspace sky-barwin" />;
  if (!desk) {
    return (
      <main className="sky-workspace sky-plain">
        <p>The Sky Cloud bar opens from the AURA app on your computer.</p>
        <Link to="/skycloud" className="sp-btn">About Sky Cloud</Link>
      </main>
    );
  }

  const state: SkyBarState = sky.review ? "review" : sky.paused ? "paused" : sky.held ? "held" : sky.working ? "working"
    : sky.conn === "connecting" ? "connecting" : sky.conn === "off" ? (sky.error ? "error" : "idle")
    : sky.liveState === "hearing" || sky.liveState === "thinking" || sky.liveState === "speaking" ? sky.liveState : "listening";
  const status = state === "review" ? "Waiting for your OK" : state === "paused" ? "Paused. Press play to carry on" : state === "held" ? "Paused while you use the mouse" : state === "working" ? (sky.doing || "Working")
    : state === "connecting" ? "Connecting" : state === "hearing" ? "Listening" : state === "thinking" ? "Thinking" : state === "speaking" ? "Speaking"
    : state === "listening" ? (sky.voice ? "Listening" : "Talk or type") : "Talk or type";
  const error = signedIn === false ? "Sign in to AURA first, then open Sky Cloud again." : sky.error;

  return (
    <main className="sky-workspace sky-barwin">
      <div ref={wrap}>
        <SkyBar
          view={{ state, status, voice: sky.voice, working: sky.busy || sky.paused, steps: sky.steps, reply: sky.reply, error, review: sky.review, paused: sky.paused, ...(sky.agent ? { agent: agentLabel(sky.agent) } : {}) }}
          typing={typing} onTyping={setTyping}
          onSend={sky.send} onVoice={voice} onStop={sky.stopTask} onPause={sky.pauseTask} onResume={sky.resumeTask} onMinimize={minimize} onReview={sky.answerReview}
        />
      </div>
    </main>
  );
}
