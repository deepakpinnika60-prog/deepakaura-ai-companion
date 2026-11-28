import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { AuraLogo } from "@/components/AuraMark";

const GUEST_LIMIT = 10;
const COUNT_KEY = "aura.guest.message_count";
const CHAT_KEY = "aura.guest.chat";

type GMsg = { role: "user" | "assistant"; content: string; ts: number };

/** Separate, minimal guest chat. The real AURA interface only appears after login. */
export function GuestChat({ onLogin }: { onLogin: (mode?: "signin" | "signup") => void }) {
  const [messages, setMessages] = useState<GMsg[]>([]);
  const [count, setCount] = useState(0);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setCount(Number(localStorage.getItem(COUNT_KEY) || 0) || 0);
      const saved = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
      if (Array.isArray(saved)) setMessages(saved);
    } catch { /* noop */ }
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  const left = Math.max(0, GUEST_LIMIT - count);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    if (count >= GUEST_LIMIT) { onLogin("signup"); return; }
    const next = count + 1;
    setCount(next);
    try { localStorage.setItem(COUNT_KEY, String(next)); } catch { /* noop */ }
    const convo: GMsg[] = [...messages, { role: "user", content: text, ts: Date.now() }];
    setMessages(convo);
    setInput("");
    setBusy(true);
    let reply = "";
    try {
      const res = await fetch("/api/jarvis-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "general",
          auraModel: "AURA Lite",
          messages: convo.slice(-12).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string };
      reply = (data.reply ?? "").trim() || "Sorry, I couldn't answer that. Please try again.";
    } catch {
      reply = "Connection problem. Please try again.";
    }
    const done: GMsg[] = [...convo, { role: "assistant", content: reply, ts: Date.now() }];
    setMessages(done);
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(done)); } catch { /* noop */ }
    setBusy(false);
    if (next >= GUEST_LIMIT) setTimeout(() => onLogin("signup"), 800);
  }

  return (
    <div className="aura-sky flex min-h-screen flex-col text-foreground">
      <header className="flex items-center justify-between border-b border-border bg-card/40 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-2 font-semibold">
          <AuraLogo size={24} /> AURA
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">Guest</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onLogin("signin")} className="rounded-full border border-border px-4 py-1.5 text-sm hover:bg-accent">Log in</button>
          <button type="button" onClick={() => onLogin("signup")} className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">Sign up</button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4">
        {messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <AuraLogo size={44} className="mb-5" />
            <h1 className="font-serif text-3xl font-normal tracking-tight">What can I help with?</h1>
            <p className="mt-2 text-sm text-muted-foreground">Try AURA free — {GUEST_LIMIT} messages as a guest. Log in for voice, history and all features.</p>
          </div>
        ) : (
          <div className="flex-1 space-y-4 py-6">
            {messages.map((m) => (
              <div key={m.ts} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{m.content}</div>
              </div>
            ))}
            {busy && <div className="text-sm text-muted-foreground">AURA is thinking…</div>}
            <div ref={endRef} />
          </div>
        )}
      </main>

      <footer className="sticky bottom-0 mx-auto w-full max-w-2xl px-4 pb-4">
        <p className="mb-2 text-center text-xs text-muted-foreground">
          {left > 0 ? `${left} free ${left === 1 ? "message" : "messages"} left` : "Free limit reached — log in to keep chatting"}
        </p>
        <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-end gap-2 rounded-3xl border border-border bg-card p-2 shadow-[var(--shadow-glow)] focus-within:border-foreground/25">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            rows={1}
            placeholder="Message AURA"
            className="max-h-40 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
          />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="rounded-full bg-primary p-2 text-primary-foreground disabled:opacity-40">
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>
      </footer>
    </div>
  );
}
