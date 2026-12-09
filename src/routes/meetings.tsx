import { isLiveBotMeeting, JOINING_STATES, pollDelay } from "@/lib/meetingJoin";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bot, CalendarDays, CheckCheck, Copy, Download, FileText, Link2, ListChecks, Loader2, Mail, MessageSquare, Mic, MicOff, Search, Send, Sparkles, Trash2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MeetingSignal } from "@/components/MeetingSignal";
import { GoogleApps } from "@/components/MaxExtras";
import { AuraUpgradeModal } from "@/components/AuraUpgradeModal";
import { toast } from "sonner";
import { authHeaders } from "@/lib/authHeaders";
import { supabase } from "@/integrations/supabase/client";
import { AuraMeetingCapture } from "@/lib/auraMeetingCapture";
import { mergeMeetingLoad } from "@/lib/auraMeetingState";

export const Route = createFileRoute("/meetings")({
  head: () => ({
    meta: [
      { title: "AURA Meetings — notes and action items from every call" },
      { name: "description", content: "Send AURA into your Google Meet or record in the room. Live transcript, ask AURA in the call, honest summary, decisions and action items sent to MAX." },
      { property: "og:title", content: "AURA Meetings" },
      { property: "og:description", content: "Live transcript, answers during the call, and finished notes after it." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MeetingsPage,
});

type Notes = { title: string; summary: string; keyPoints: string[]; topics?: { title: string; points: string[] }[]; decisions: string[]; actions: { task: string; owner: string; due?: string; done?: boolean }[] };
type QA = { q: string; a: string };
type Meeting = { id: string; title: string; ts: number; link?: string; botId?: string; botStatus?: string; transcript: string; qa: QA[]; notes?: Notes };

const store = (uid: string) => `aura:meetings:${uid}`;
const api = async (body: object) => {
  const r = await fetch("/api/meetings", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong"), { data: d, status: r.status });
  return d;
};

// Seconds since AURA was sent, so a slow admit is visible instead of looking frozen.
function JoinClock({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <span className="tabular-nums">· {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

function MeetingsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [list, setList] = useState<Meeting[]>([]);
  const removed = useRef(new Set<string>());
  const [openId, setOpenId] = useState<string | null>(null);
  const [link, setLink] = useState("");
  useEffect(() => { const value = new URL(window.location.href).searchParams.get("meeting"); if (value) setLink(value); }, []);
  const [busy, setBusy] = useState("");
  const [listening, setListening] = useState(false);
  const [question, setQuestion] = useState("");
  const rec = useRef<AuraMeetingCapture | null>(null);
  const roomTranscript = useRef<{ id: string; text: string } | null>(null);
  const roomStarting = useRef(false);
  useEffect(() => () => { rec.current?.close(); rec.current = null; }, []);
  const [upcoming, setUpcoming] = useState<{ title: string; start: string; link: string; people: number }[]>([]);
  const [needCal, setNeedCal] = useState(false);
  const [tab, setTab] = useState<"overview" | "actions" | "ask" | "transcript">("overview");
  const [find, setFind] = useState("");
  // Searches every meeting's title, notes and transcript, not just the open one.
  const [listFind, setListFind] = useState("");
  // Ultra popup reason — opens when today's free meeting joins are used up.
  const [upgrade, setUpgrade] = useState<string | null>(null);

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => {
    const id = data.user?.id ?? null; setUid(id);
    if (!id) return;
    let local: Meeting[] = []; try { local = JSON.parse(localStorage.getItem(store(id)) || "[]"); } catch { /* empty */ }
    setList(local);
    void supabase.from("aura_meetings").select("data").order("updated_at", { ascending: false }).limit(50).then(({ data: rows }) => {
      if (!rows) return; const cloud = rows.map((r) => r.data as unknown as Meeting);
      // Rows just read from the cloud are already saved; mark them so a live bot meeting isn't written back over newer transcript lines.
      for (const m of cloud) synced.current[m.id] = JSON.stringify(m);
      setList(current => { const merged = mergeMeetingLoad(local, current, cloud, removed.current); localStorage.setItem(store(id), JSON.stringify(merged)); return merged; });
    });
    void api({ action: "upcoming" }).then((d) => setUpcoming(d.events ?? [])).catch((e) => { if (e.data?.needsGoogle) setNeedCal(true); });
  }); }, []);
  // Sync every change to the cloud so meetings show on every device. A live bot meeting is
  // saved once; after that the server adds transcript lines, so the page must not overwrite them.
  const synced = useRef<Record<string, string>>({});
  useEffect(() => { if (!uid) return; const t = setTimeout(() => { for (const original of list) { if (rec.current && roomTranscript.current?.id === original.id) continue; const m = roomTranscript.current?.id === original.id ? { ...original, transcript: roomTranscript.current.text } : original; const j = JSON.stringify(m); if (synced.current[m.id] !== j && !(isLiveBotMeeting(m) && synced.current[m.id])) { void supabase.from("aura_meetings").upsert({ id: m.id, user_id: uid, data: m as any, updated_at: new Date().toISOString() }).then(({ error }) => { if (error) toast.error("Meeting saved on this device; cloud sync failed."); else synced.current[m.id] = j; }); } } }, 1500); return () => clearTimeout(t); }, [list, uid]);
  const remove = (id: string) => { removed.current.add(id); if (roomTranscript.current?.id === id) { rec.current?.close(); rec.current = null; setListening(false); roomTranscript.current = null; } save(list.filter((x) => x.id !== id)); void supabase.from("aura_meetings").delete().eq("id", id); };
  const save = (next: Meeting[]) => { setList(next); if (uid) localStorage.setItem(store(uid), JSON.stringify(next.slice(0, 50))); };
  const patch = (id: string, p: Partial<Meeting>) => setList((cur) => { const n = cur.map((m) => m.id === id ? { ...m, ...p } : m); if (uid) localStorage.setItem(store(uid), JSON.stringify(n)); return n; });
  const open = list.find((m) => m.id === openId) ?? null;

  const create = (p: Partial<Meeting>) => {
    const m: Meeting = { id: `${Date.now()}`, title: p.title || `Meeting · ${new Date().toLocaleString()}`, ts: Date.now(), transcript: "", qa: [], ...p };
    save([m, ...list]); setOpenId(m.id); return m;
  };

  const join = async (url = link, title = "Google Meet") => {
    setBusy("join");
    try { const d = await api({ action: "join", url }); create({ link: url, botId: d.botId, title }); setLink(""); toast.success("AURA is joining — admit \"AURA Notetaker\" in Meet"); }
    catch (e: any) { if (e.status === 429 || e.status === 403) setUpgrade(e.message); else toast.error(e.message); if (e.data?.needsBot) startRoom(); }
    finally { setBusy(""); }
  };

  // Poll the bot's transcript while a bot meeting is open.
  useEffect(() => {
    if (!open?.botId || open.notes) return;
    // Check right away, then fast while AURA is getting in, slower once it's in the call.
    let stop = false; let t: ReturnType<typeof setTimeout> | undefined; let last: string | undefined;
    const tick = async () => {
      const d = await api({ action: "status", botId: open.botId }).catch(() => null);
      if (stop) return;
      if (d) { last = d.status; setList((cur) => cur.map((m) => { if (m.id !== open.id) return m; const seen = new Set(m.qa.map((x) => x.q)); const add = (d.qa ?? []).filter((x: QA) => !seen.has(x.q)); return { ...m, botStatus: d.status, ...(d.transcript ? { transcript: d.transcript } : {}), qa: [...m.qa, ...add] }; })); }
      t = setTimeout(() => void tick(), pollDelay(last, Date.now() - open.ts));
    };
    void tick();
    return () => { stop = true; clearTimeout(t); };
  }, [open?.id, open?.botId, open?.notes]);

  const startRoom = async (existing?: Meeting) => {
    if (!uid) { toast.error("Sign in before recording a meeting."); return; }
    if (roomStarting.current || listening || busy === "notes") return;
    roomStarting.current = true; setBusy("room");
    let meeting = existing;
    const capture = new AuraMeetingCapture(text => {
      if (!meeting || rec.current !== capture) return;
      const line = `[${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}] ${text}\n`;
      const current = roomTranscript.current;
      if (!current || current.id !== meeting.id) return;
      current.text += line;
      patch(meeting.id, { transcript: current.text });
    }, error => { setListening(false); toast.error(error.message); });
    rec.current?.close(); rec.current = capture;
    try {
      await capture.start();
      if (rec.current !== capture) return;
      meeting = existing ?? create({ title: "In-room meeting" });
      roomTranscript.current = { id: meeting.id, text: meeting.transcript };
      setTab("transcript"); setListening(true);
    } catch (error) { if (rec.current === capture) rec.current = null; toast.error(error instanceof Error ? error.message : "Microphone access failed"); }
    finally { roomStarting.current = false; setBusy(""); }
  };
  const stopRoom = async () => {
    const capture = rec.current;
    setListening(false);
    try {
      await capture?.stop();
      if (rec.current === capture) rec.current = null;
      const current = roomTranscript.current;
      const meeting = current ? list.find(row => row.id === current.id) : null;
      if (uid && current && meeting) {
        const saved = { ...meeting, transcript: current.text };
        const { error } = await supabase.from("aura_meetings").upsert({ id: saved.id, user_id: uid, data: saved as any, updated_at: new Date().toISOString() });
        if (error) throw new Error("Meeting saved on this device; cloud sync failed. Try again before leaving.");
        synced.current[saved.id] = JSON.stringify(saved);
      }
    } finally { if (rec.current === capture) rec.current = null; }
  };

  const askAura = async () => {
    if (!open || !question.trim()) return;
    const q = question.trim(); setQuestion(""); setBusy("ask");
    try { const d = await api({ action: "ask", question: q, transcript: open.transcript }); patch(open.id, { qa: [...open.qa, { q, a: d.answer }] }); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(""); }
  };

  const finish = async () => {
    if (!open) return;
    setBusy("notes");
    try {
      await stopRoom();
      let transcript = roomTranscript.current?.id === open.id ? roomTranscript.current.text : open.transcript;
      if (open.botId) {
        await api({ action: "leave", botId: open.botId });
        toast("AURA left the call — waiting for the transcript…");
        for (let i = 0; i < 60 && transcript.trim().length < 20; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          const st = await api({ action: "status", botId: open.botId }).catch(() => ({}));
          if (st.transcript) { transcript = st.transcript; patch(open.id, { transcript, botStatus: st.status }); }
          if (["completed", "failed", "transcription_failed", "bot_rejected", "waiting_room_timeout", "invalid_meeting_url"].includes(st.status)) break;
        }
      }
      const d: Notes = await api({ action: "summarize", transcript, title: open.title });
      patch(open.id, { notes: d, title: d.title || open.title }); setTab("overview");
      if (d.keyPoints.length || d.actions.length) {
        const body = `${d.title || open.title}\n\nSummary\n${d.summary}\n\nDecisions\n${d.decisions.map((x) => `- ${x}`).join("\n") || "- None"}\n\nAction items\n${d.actions.map((a) => `- ${a.task} (${a.owner})`).join("\n") || "- None"}`;
        void api({ action: "emailme", id: open.id, title: d.title || open.title, body }).then(() => toast.success("Notes emailed to you")).catch(() => {});
      }
    } catch (e: any) { toast.error(e.message); } finally { setBusy(""); }
  };

  const toMax = async (task: string) => {
    try {
      const r = await fetch("/api/max", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ action: "create", goal: `From my meeting "${open?.title}": ${task}\n\nMeeting summary: ${open?.notes?.summary ?? ""}` }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "MAX couldn't start it");
      toast.success("Sent to MAX");
    } catch (e: any) { toast.error(e.message); }
  };

  const postToMeet = async (message: string) => {
    if (!open?.botId) return;
    try { await api({ action: "chat", botId: open.botId, message: `AURA: ${message}` }); toast.success("Posted in Meet chat"); }
    catch (e: any) { toast.error(e.message); }
  };
  const statusLabel: Record<string, string> = { queued: "Starting…", joining_call: "Joining the call…", in_waiting_room: "In the waiting room — admit AURA Notetaker", in_waiting_for_host: "Waiting for the host", in_call_not_recording: "In the call", in_call_recording: "In the call · recording", recording_paused: "Recording paused", call_ended: "Call ended · preparing transcript", transcribing: "Writing the transcript…", completed: "Transcript ready", failed: "AURA couldn't join", bot_rejected: "AURA was not admitted", waiting_room_timeout: "Nobody admitted AURA", invalid_meeting_url: "Meet link is not valid" };

  const exportDoc = () => {
    if (!open) return;
    const n = open.notes; const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c] ?? c));
    const li = (a: string[]) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const html = `<html><meta charset="utf-8"><body style="font-family:Georgia"><h1>${esc(open.title)}</h1><p>${new Date(open.ts).toLocaleString()}</p>${n ? `<h2>Summary</h2><p>${esc(n.summary)}</p><h2>Key points</h2>${li(n.keyPoints)}<h2>Decisions</h2>${li(n.decisions)}<h2>Action items</h2>${li(n.actions.map((a) => `${a.task} — ${a.owner}`))}` : ""}<h2>Transcript</h2><pre style="white-space:pre-wrap">${esc(open.transcript)}</pre></body></html>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "application/msword" })); a.download = `${open.title.replace(/[^\w-]+/g, "-")}.doc`; a.click();
  };

  const notesText = () => { const n = open?.notes; if (!open || !n) return ""; return `${open.title}\n\nSummary\n${n.summary}\n\nDecisions\n${n.decisions.map((d) => `- ${d}`).join("\n")}\n\nAction items\n${n.actions.map((a) => `- ${a.task} (${a.owner})`).join("\n")}`; };
  const draftMail = async () => {
    setBusy("mail");
    try { await api({ action: "draft", title: `Notes: ${open?.title}`, body: notesText() }); toast.success("Follow-up saved in your Gmail drafts"); }
    catch (e: any) { toast.error(e.data?.needsGoogle ? "Connect Gmail in MAX first" : e.message); } finally { setBusy(""); }
  };
  const toggle = (i: number) => { if (!open?.notes) return; patch(open.id, { notes: { ...open.notes, actions: open.notes.actions.map((a, j) => j === i ? { ...a, done: !a.done } : a) } }); };
  const jump = (point: string) => { const words = point.toLowerCase().match(/[\p{L}\p{N}]{5,}/gu) ?? []; const lines = (open?.transcript ?? "").toLowerCase().split("\n"); let best = "", score = 0; for (const w of words) { const n = lines.filter((l) => l.includes(w)).length; if (n > 0 && (score === 0 || n < score)) { best = w; score = n; } } if (!best) { toast("That point isn't quoted word-for-word in the transcript"); return; } setFind(best); setTab("transcript"); setTimeout(() => document.querySelector("mark")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150); };
  const slack = () => { const n = open?.notes; if (!open || !n) return ""; return `*${open.title}*\n${n.summary}\n\n*Decisions*\n${n.decisions.map((d) => `• ${d}`).join("\n") || "• None"}\n\n*Action items*\n${n.actions.map((a) => `${a.done ? "✅" : "☐"} ${a.task} — ${a.owner}${a.due ? ` (due ${a.due})` : ""}`).join("\n") || "• None"}`; };
  const tasksCsv = () => { const n = open?.notes; if (!n) return; const q = (v: string) => `"${v.replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`; const csv = ["Title,Assignee,Due date,Status,Description", ...n.actions.map((a) => [a.task, a.owner, a.due ?? "", a.done ? "Done" : "Todo", `From meeting: ${open?.title}`].map(q).join(","))].join("\n"); const u = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); const el = document.createElement("a"); el.href = u; el.download = "action-items.csv"; el.click(); URL.revokeObjectURL(u); toast.success("Import this file in Linear, Jira, Asana or Notion"); };
  const markdown = () => { const n = open?.notes; if (!open || !n) return ""; const b = (a: string[]) => a.map((x) => `- ${x}`).join("\n"); return `# ${open.title}\n_${new Date(open.ts).toLocaleString()}_\n\n## Summary\n${n.summary}\n\n## Key points\n${b(n.keyPoints)}\n${(n.topics ?? []).map((t) => `\n### ${t.title}\n${b(t.points)}`).join("\n")}\n\n## Decisions\n${b(n.decisions)}\n\n## Action items\n${n.actions.map((a) => `- [${a.done ? "x" : " "}] ${a.task} — ${a.owner}${a.due ? ` (due ${a.due})` : ""}`).join("\n")}\n`; };
  const mark = (t: string) => { if (!find) return t; const i = t.toLowerCase().indexOf(find.toLowerCase()); return i < 0 ? t : <>{t.slice(0, i)}<mark className="rounded bg-primary/30 text-foreground">{t.slice(i, i + find.length)}</mark>{t.slice(i + find.length)}</>; };
  const chips = ["Summarize so far", "What are the next steps?", "Any open questions?", "What did I miss in the last 5 minutes?"];
  const lines = (open?.transcript ?? "").split("\n").filter((l) => l.trim() && (!find || l.toLowerCase().includes(find.toLowerCase())));
  const card = "meeting-section border-b border-border py-6";
  const h = "font-serif text-2xl text-foreground";
  const live = !!open && !open.notes && (!!open.botId || listening);
  const pill = "flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm";

  const startPanel = (
    <div className="meet-start space-y-5">
      <section className="meet-join rounded-2xl border border-border bg-card/70 p-5">
        <p className="meeting-label flex items-center gap-2"><Video className="h-3.5 w-3.5 text-aura" />Join a call</p>
        <h2 className="mt-2 font-serif text-[26px] leading-tight">Send AURA into your meeting</h2>
        <p className="mt-1 text-xs text-muted-foreground">Google Meet, Zoom or Teams. AURA joins as “AURA Notetaker”.</p>
        <div className="meeting-link-entry mt-4 flex items-center gap-2 rounded-xl border border-border bg-background/70 p-1.5 pl-3">
          <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input aria-label="Meeting link" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && link.trim() && busy !== "join") void join(); }} placeholder="Paste meeting link" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" />
          <Button type="button" disabled={!link.trim() || busy === "join"} onClick={() => void join()} className="h-10 shrink-0 rounded-lg px-4 text-sm">
            {busy === "join" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}{busy === "join" ? "Sending" : "Send"}
          </Button>
        </div>
        <Button type="button" variant="ghost" disabled={busy === "room" || listening || busy === "notes"} onClick={() => void startRoom()} className="meet-room mt-3 flex h-auto w-full items-center gap-3 whitespace-normal rounded-lg border border-border px-3 py-3 text-left transition hover:border-meeting-blue/60">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-meeting-blue/10 text-meeting-blue"><Mic className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm">Record in the room</span><span className="block text-xs text-muted-foreground">In person or on speaker — this device listens.</span></span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </section>

      <section>
        <div className="mb-2 flex items-center gap-2 px-1"><CalendarDays className="h-3.5 w-3.5 text-meeting-mint" /><span className="meeting-label">Coming up · 7 days</span></div>
        {needCal ? (<div className="rounded-2xl border border-dashed border-border p-4"><p className="text-sm text-muted-foreground">Connect Google Calendar to see your Meet calls here and send AURA in one tap.</p><GoogleApps only={["google_calendar"]} onConnected={() => { setNeedCal(false); void api({ action: "upcoming" }).then((d) => setUpcoming(d.events ?? [])).catch(() => {}); }} /></div>)
          : upcoming.length === 0 ? <p className="px-1 text-sm text-muted-foreground">No Meet calls on your calendar.</p>
          : <ul className="divide-y divide-border/70 rounded-2xl border border-border">{upcoming.map((e) => (
            <li key={e.link + e.start} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="meet-date flex w-11 shrink-0 flex-col items-center rounded-lg border border-border py-1 leading-none"><span className="text-[9px] uppercase text-muted-foreground">{new Date(e.start).toLocaleDateString([], { weekday: "short" })}</span><span className="mt-1 font-serif text-lg">{new Date(e.start).getDate()}</span></span>
              <span className="min-w-0 flex-1"><span className="block truncate">{e.title}</span><span className="text-xs text-muted-foreground">{new Date(e.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{e.people ? ` · ${e.people} people` : ""}</span></span>
              <Button variant="outline" size="sm" type="button" disabled={busy === "join"} onClick={() => void join(e.link, e.title)} className="rounded-full">Send AURA</Button>
            </li>))}</ul>}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between px-1"><span className="meeting-label">Your meetings</span><span className="text-[11px] text-muted-foreground">{list.length}</span></div>
        {list.length > 1 && <label className="mb-2 flex items-center gap-2 rounded-xl border border-border px-3 py-2"><Search className="h-3.5 w-3.5 text-muted-foreground" /><input aria-label="Search all meetings" value={listFind} onChange={(e) => setListFind(e.target.value)} placeholder="Search all meetings" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>}
        {list.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-8 text-center"><MeetingSignal /><p className="mt-2 text-sm">No meetings yet</p><p className="mt-1 text-xs text-muted-foreground">Notes from every call land here.</p></div>
        ) : (
          <ul className="space-y-1">{list.filter((m) => !listFind.trim() || JSON.stringify([m.title, m.transcript, m.notes ?? ""]).toLowerCase().includes(listFind.trim().toLowerCase())).map((m) => {
            const on = m.id === openId; const isLive = !m.notes && (!!m.botId || (listening && on));
            return (
              <li key={m.id} className={`meeting-history-row group flex items-center rounded-xl ${on ? "bg-muted/70" : ""}`}>
                <button type="button" onClick={() => { setOpenId(m.id); if (listFind.trim()) { setFind(listFind.trim()); setTab("transcript"); } else setTab(m.notes ? "overview" : "transcript"); }} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${m.notes ? "bg-meeting-mint" : isLive ? "animate-pulse bg-aura" : "bg-muted-foreground/50"}`} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm">{m.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{new Date(m.ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}{m.notes ? ` · ${m.notes.actions.length} action${m.notes.actions.length === 1 ? "" : "s"}` : " · in progress"}</span></span>
                </button>
                <Button variant="ghost" size="icon" type="button" aria-label="Delete meeting" onClick={() => { if (confirm("Delete this meeting?")) remove(m.id); }} className="mr-1 h-8 w-8 text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"><Trash2 className="h-4 w-4" /></Button>
              </li>);
          })}</ul>)}
      </section>
    </div>
  );

  const emptyDetail = (
    <div className="meet-empty mx-auto flex h-full max-w-xl flex-col justify-center py-16">
      <p className="meeting-label text-aura">AURA Meetings</p>
      <h1 className="mt-3 font-serif text-5xl leading-[1.05]">Be in the conversation,<br /><span className="text-muted-foreground">not in your notes.</span></h1>
      <ol className="mt-10 space-y-5">
        {[[Link2, "Paste a meeting link", "AURA joins as “AURA Notetaker” — admit it like any guest."], [MessageSquare, "Talk to AURA in the call", "Type “aura, what did we decide?” in Meet chat and it answers there."], [ListChecks, "Get honest notes", "Summary, decisions and action items — only what was actually said."]].map(([Icon, t, d], i) => {
          const I = Icon as typeof Link2;
          return <li key={String(t)} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-aura"><I className="h-4 w-4" /></span><div><p className="text-sm"><span className="mr-2 font-hud text-[11px] text-muted-foreground">0{i + 1}</span>{String(t)}</p><p className="mt-1 text-xs text-muted-foreground">{String(d)}</p></div></li>;
        })}
      </ol>
    </div>
  );

  const detail = open && (
    <div className="meet-detail mx-auto max-w-3xl pb-28 lg:pb-12">
      <div className="meeting-detail-heading">
        <p className="meeting-label flex items-center gap-2"><span className={`h-1.5 w-1.5 rounded-full ${open.notes ? "bg-meeting-mint" : "animate-pulse bg-aura"}`} />{open.notes ? "Meeting notes" : live ? "Live" : "Meeting"}</p>
        <h1 className="mt-2 break-words font-serif text-[34px] leading-tight sm:text-5xl">{open.title}</h1>
        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{new Date(open.ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>
      </div>

      {!open.notes && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {open.botId
            ? <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs text-muted-foreground"><Bot className="h-4 w-4 text-aura" />{statusLabel[open.botStatus ?? "joining_call"] ?? open.botStatus}{JOINING_STATES.includes(open.botStatus ?? "joining_call") && <JoinClock since={open.ts} />}</span>
            : listening
              ? <Button variant="ghost" type="button" onClick={() => void stopRoom().catch(error => toast.error(error.message))} className={`${pill} border-destructive/60 text-destructive`}><MicOff className="h-4 w-4" />Pause</Button>
              : <Button variant="ghost" type="button" disabled={busy === "room" || busy === "notes"} onClick={() => void startRoom(open)} className={`${pill} border-aura/60 text-aura`}><Mic className="h-4 w-4" />Listen</Button>}
          <Button type="button" disabled={busy === "notes" || busy === "room"} onClick={() => void finish()} className="meet-finish ml-auto hidden rounded-full px-5 sm:flex">
            {busy === "notes" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}End & write notes
          </Button>
        </div>)}
      {!open.notes && open.botId && JOINING_STATES.includes(open.botStatus ?? "queued") && <JoinProgress status={open.botStatus ?? "queued"} since={open.ts} />}
      {live && !(open.botId && JOINING_STATES.includes(open.botStatus ?? "queued")) && (
        <div className="meeting-live mt-5 flex items-center gap-3 rounded-2xl border border-aura/25 bg-aura/5 px-4 py-3"><MeetingSignal active />
          <span className="text-sm">{open.botId ? "Taking notes. Anyone can type “aura …” in Meet chat to ask a question." : "Listening and writing the transcript…"}</span></div>)}

      {open.notes && (
        <div className="meeting-stats mt-6 grid grid-cols-3 rounded-2xl border border-border">
          {[[FileText, "Key points", open.notes.keyPoints.length], [CheckCheck, "Decisions", open.notes.decisions.length], [ListChecks, "Actions", open.notes.actions.length]].map(([Icon, label, count]) => { const StatIcon = Icon as typeof FileText; return <div key={String(label)} className="border-r border-border px-4 py-4 last:border-0"><StatIcon className="mb-2 h-4 w-4 text-aura" /><span className="block font-serif text-3xl">{String(count)}</span><span className="meeting-label">{String(label)}</span></div>; })}
        </div>)}

      <div className="meeting-tabs mt-6 flex gap-6 overflow-x-auto border-b border-border text-sm" role="tablist" aria-label="Meeting sections">
        {(open.notes ? ["overview", "actions", "ask", "transcript"] as const : ["transcript", "ask"] as const).map((t) => (
          <Button variant="ghost" key={t} type="button" role="tab" aria-selected={tab === t || (!open.notes && tab !== "ask" && t === "transcript")} onClick={() => setTab(t)} className="meeting-tab shrink-0 whitespace-nowrap rounded-none px-0 py-3 capitalize text-muted-foreground">{t === "overview" ? <FileText /> : t === "actions" ? <ListChecks /> : t === "ask" ? <MessageSquare /> : <Mic />}{t === "ask" ? "Ask AURA" : t === "actions" ? "Action items" : t}</Button>))}
      </div>

      {open.notes && tab === "overview" && (<>
        <section className={card}><h2 className={h}>Summary</h2><p className="mt-2 text-[15px] leading-relaxed">{open.notes.summary}</p></section>
        {open.notes.keyPoints.length > 0 && <section className={card}><h2 className={h}>Key points</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{open.notes.keyPoints.map((k) => <li key={k}><Button variant="ghost" type="button" onClick={() => jump(k)} className="text-left hover:text-aura">{k}</Button></li>)}</ul></section>}
        {(open.notes.topics ?? []).length > 0 && <section className={card}><h2 className={h}>Discussion</h2>{(open.notes.topics ?? []).map((t) => <div key={t.title} className="mt-3"><p className="text-sm font-medium text-aura">{t.title}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{t.points.map((x) => <li key={x}><Button variant="ghost" type="button" onClick={() => jump(x)} className="text-left hover:text-aura">{x}</Button></li>)}</ul></div>)}</section>}
        {open.notes.decisions.length > 0 && <section className={card}><h2 className={h}>Decisions</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{open.notes.decisions.map((k) => <li key={k}>{k}</li>)}</ul></section>}
        <section className="py-6">
          <p className="meeting-label mb-3">Share & export</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" type="button" onClick={() => { void navigator.clipboard.writeText(notesText()); toast.success("Copied"); }} className="rounded-full"><Copy />Copy</Button>
            <Button variant="outline" size="sm" type="button" onClick={() => { void navigator.clipboard.writeText(markdown()); toast.success("Markdown copied"); }} className="rounded-full"><Copy />Notion / Markdown</Button>
            <Button variant="outline" size="sm" type="button" onClick={() => { void navigator.clipboard.writeText(slack()); toast.success("Copied for Slack / Teams"); }} className="rounded-full"><Copy />Slack / Teams</Button>
            <Button variant="outline" size="sm" type="button" onClick={tasksCsv} className="rounded-full"><Download />Linear / Jira</Button>
            <Button variant="outline" size="sm" type="button" onClick={exportDoc} className="rounded-full"><Download />Word</Button>
            <Button variant="outline" size="sm" type="button" disabled={busy === "mail"} onClick={() => void draftMail()} className="rounded-full border-aura/50 text-aura">{busy === "mail" ? <Loader2 className="animate-spin" /> : <Mail />}Follow-up email</Button>
          </div>
        </section>
      </>)}

      {open.notes && tab === "actions" && (
        <section className={card}><h2 className={h}>Action items <span className="text-sm text-muted-foreground">{open.notes.actions.filter((a) => a.done).length}/{open.notes.actions.length} done</span></h2>
          {open.notes.actions.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No action items were said.</p> : (
            <ul className="mt-3 divide-y divide-border/70 rounded-2xl border border-border">{open.notes.actions.map((a, i) => (
              <li key={a.task} className="flex items-start gap-3 px-4 py-3 text-sm"><input type="checkbox" aria-label="Done" checked={!!a.done} onChange={() => toggle(i)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                <span className="min-w-0 flex-1"><span className={a.done ? "text-muted-foreground line-through" : ""}>{a.task}</span><span className="mt-1 flex flex-wrap gap-1.5 text-xs"><span className="rounded-full bg-aura/15 px-2 text-aura">{a.owner}</span>{a.due && <span className="rounded-full border border-border px-2 text-muted-foreground">Due {a.due}</span>}</span></span>
                <span className="flex shrink-0 flex-col gap-1.5 sm:flex-row"><Button variant="outline" size="sm" asChild className="rounded-full"><a aria-label="Add to Google Calendar" target="_blank" rel="noopener noreferrer" href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(a.task)}&details=${encodeURIComponent(`From meeting: ${open.title}\nOwner: ${a.owner}`)}`}><CalendarDays className="h-3.5 w-3.5" />Calendar</a></Button><Button variant="outline" size="sm" type="button" onClick={() => void toMax(a.task)} className="rounded-full">Give to MAX</Button></span>
              </li>))}</ul>)}
        </section>)}

      {tab === "ask" && (
        <section className={card}><h2 className={h}>Ask AURA about this meeting</h2>
          <div className="mt-3 space-y-3">{open.qa.map((x, i) => <div key={i} className="text-sm"><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-aura/15 px-3 py-2">{x.q}</p><p className="mt-2 max-w-[90%] rounded-2xl rounded-bl-md border border-border px-3 py-2">{x.a}</p>{open.botId && !open.notes && <Button variant="ghost" size="sm" type="button" onClick={() => void postToMeet(x.a)} className="mt-1 text-xs text-aura">Post in Meet chat</Button>}</div>)}</div>
          <div className="mt-3 flex flex-wrap gap-1.5">{chips.map((c) => <Button variant="outline" size="sm" key={c} type="button" onClick={() => setQuestion(c)} className="rounded-full text-xs">{c}</Button>)}</div>
          <div className="mt-3 flex gap-2">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void askAura()} placeholder="What did we decide about the budget?" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-aura" />
            <Button type="button" aria-label="Ask" disabled={busy === "ask"} onClick={() => void askAura()} className="rounded-xl px-3">{busy === "ask" ? <Loader2 className="animate-spin" /> : <Send />}</Button>
          </div>
        </section>)}

      {(tab === "transcript" || (!open.notes && tab === "overview")) && (
        <section className={card}><div className="flex items-center gap-2"><h2 className={h}>Transcript</h2>
          <label className="ml-auto flex items-center gap-1 rounded-full border border-border px-2.5 py-1"><Search className="h-3.5 w-3.5 text-muted-foreground" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search" className="w-24 bg-transparent text-xs outline-none" /></label></div>
          {open.notes || find ? (
            <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto text-sm">{lines.length === 0 ? <p className="text-muted-foreground">Nothing here yet.</p> : lines.map((l, i) => { const m = /^(\[[^\]]+\]\s*)?([^:]{1,40}):\s(.*)$/.exec(l); return m ? <div key={i} className="flex gap-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-aura/15 text-xs font-medium text-aura">{m[2].trim().slice(0, 1).toUpperCase()}</span><div className="min-w-0"><p className="text-xs"><span className="font-medium text-aura">{m[2]}</span>{m[1] && <span className="ml-2 text-muted-foreground">{m[1].replace(/[[\]]/g, "").trim()}</span>}</p><p className="break-words">{mark(m[3])}</p></div></div> : <p key={i} className="break-words">{mark(l)}</p>; })}</div>
          ) : <textarea aria-label="Meeting transcript" readOnly={listening} value={open.transcript} onChange={(e) => { patch(open.id, { transcript: e.target.value }); if (roomTranscript.current?.id === open.id) roomTranscript.current.text = e.target.value; }} placeholder="The transcript appears here live. You can also paste one." className="mt-3 h-64 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-aura" />}
        </section>)}

      {!open.notes && (
        <div className="meet-dock fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur sm:hidden" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          <Button type="button" disabled={busy === "notes" || busy === "room"} onClick={() => void finish()} className="h-12 w-full rounded-xl text-sm">
            {busy === "notes" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}End & write notes
          </Button>
        </div>)}
    </div>
  );

  return (
    <div className="meetings-workspace flex h-[100dvh] flex-col overflow-hidden bg-background text-foreground">
      <AuraUpgradeModal open={upgrade !== null} initial="AURA Ultra" reason={upgrade || undefined} onOpenChange={(v) => { if (!v) setUpgrade(null); }} />
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border/70 px-3 sm:h-16 sm:px-6">
        {open ? <Button variant="ghost" size="icon" type="button" aria-label="Back" className="lg:hidden" onClick={() => { void stopRoom().catch(error => toast.error(error.message)); setOpenId(null); }}><ArrowLeft className="h-4 w-4" /></Button> : null}
        <Button asChild variant="ghost" size="icon" className={open ? "hidden lg:inline-flex" : ""}><Link to="/" aria-label="Home"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <span className="font-serif text-lg sm:text-xl">AURA <span className="text-aura">/</span> Meetings</span>
        <button type="button" onClick={() => setUpgrade("")} className="ml-auto flex items-center gap-1.5 rounded-full border border-aura/35 px-3 py-1.5 text-[11px] transition hover:border-aura"><Sparkles className="h-3.5 w-3.5 text-aura" />Ultra</button>
      </header>
      <div className="meet-shell flex min-h-0 flex-1">
        <aside className={`meet-side min-h-0 w-full shrink-0 overflow-y-auto px-4 py-5 sm:px-6 lg:w-[380px] lg:border-r lg:border-border lg:px-5 ${open ? "hidden lg:block" : "block"}`}>{startPanel}</aside>
        <main className={`meet-main min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:px-12 ${open ? "block" : "hidden lg:block"}`}>{detail || emptyDetail}</main>
      </div>
    </div>
  );
}

/** Clear joining progress while the bot gets into the call — the wait itself is the meeting service starting a browser for AURA. */
function JoinProgress({ status, since }: { status: string; since: number }) {
  const at = status === "queued" ? 0 : status === "joining_call" ? 1 : 2;
  const steps = ["AURA bot started", "Opening your meeting", status === "in_waiting_for_host" ? "Waiting for the host" : "Waiting for someone to admit AURA Notetaker"];
  return (
    <div className="mt-4 rounded-2xl border border-aura/25 bg-card/60 p-4" aria-live="polite">
      <div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin text-aura" /><span className="font-medium">Getting AURA into your call</span><span className="ml-auto text-xs text-muted-foreground"><JoinClock since={since} /></span></div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
        {steps.map((label, i) => (
          <li key={label} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] ${i < at ? "border-primary/40 text-muted-foreground" : i === at ? "border-aura/60 bg-aura/10 text-foreground" : "border-border text-muted-foreground/70"}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${i < at ? "bg-primary text-primary-foreground" : i === at ? "bg-aura text-primary-foreground" : "border border-border"}`}>{i < at ? "✓" : i + 1}</span>{label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-muted-foreground">{at === 2 ? "Open the meeting and tap Admit when \"AURA Notetaker\" asks to join." : "Joining usually takes 20–60 seconds — the meeting service is starting a fresh browser for AURA."}</p>
    </div>
  );
}
