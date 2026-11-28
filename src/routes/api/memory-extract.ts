import { createFileRoute } from "@tanstack/react-router";
import { fleetStream } from "@/lib/auraFleet.server";

/**
 * Mem0-style memory manager: reads the latest user message (any language,
 * incl. Telugu/Tanglish) plus existing memories and returns ADD / DELETE ops,
 * so facts are deduplicated and outdated ones replaced.
 */
const PROMPT = `You are the long-term memory manager of a personal assistant (like ChatGPT memory / Mem0). Given EXISTING memories, the assistant's PREVIOUS reply, and the user's NEW message (any language: English, Telugu, Tanglish), decide what to remember so future chats feel like talking to someone who truly knows the user.
Categories:
[identity] name, age, class/college, city, role, languages spoken
[preference] how they want answers (tone, length, language, style), tools/tech/stack they prefer, likes/dislikes, rules they set ("never do X")
[project] ongoing work: what they're building/studying, its purpose, tech, current status, blockers
[decision] choices already made (e.g. "chose PostgreSQL over MongoDB", "pricing is ₹400/month")
[goal] exams, deadlines, career aims, what they're working toward
[episode] notable events worth recalling later ("finished the payment integration", "struggled with integration by parts")
Infer implicit facts too (e.g. user keeps asking for short Telugu answers → preference). Do NOT store questions themselves, greetings, passing moods, secrets/passwords, or things already stored.
If new info updates or contradicts an existing memory, DELETE its index and ADD the updated version. Merge near-duplicates.
Format each memory: "[category] short English sentence about the user". Max 5 adds.
Reply ONLY JSON: {"add":["..."],"delete":[indexes]}. If nothing, {"add":[],"delete":[]}.`;

export const Route = createFileRoute("/api/memory-extract")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { message?: string; memories?: string[]; previous?: string };
        try { body = await request.json(); } catch { return Response.json({ add: [], delete: [] }); }
        const message = String(body.message ?? "").trim().slice(0, 1500);
        const previous = String(body.previous ?? "").slice(0, 600);
        const memories = (body.memories ?? []).filter((m) => typeof m === "string").slice(0, 150);
        if (message.length < 3) return Response.json({ add: [], delete: [] });

        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 15000);
        let out = "";
        try {
          for await (const d of fleetStream({
            messages: [
              { role: "system", content: PROMPT + "\nCopy names, spellings and numbers exactly as the user wrote them (e.g. \"Deepak Pinnika\"); never correct or respell them." },
              { role: "user", content: `EXISTING:\n${memories.map((m, i) => `${i}. ${m}`).join("\n") || "(none)"}\n\nPREVIOUS REPLY:\n${previous || "(none)"}\n\nNEW MESSAGE:\n${message}` },
            ],
            maxTokens: 300,
            signal: ctl.signal,
            task: "general",
          })) out += d;
        } catch { /* fall through */ } finally { clearTimeout(timer); }

        const m = out.match(/\{[\s\S]*\}/);
        if (!m) return Response.json({ add: [], delete: [] });
        try {
          const j = JSON.parse(m[0]) as { add?: unknown[]; delete?: unknown[] };
          const add = (j.add ?? []).filter((x): x is string => typeof x === "string" && x.trim().length > 2).map((x) => `${x.trim().slice(0, 200)} (${new Date().toISOString().slice(0, 10)})`).slice(0, 5);
          const del = (j.delete ?? []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < memories.length);
          return Response.json({ add, delete: del });
        } catch {
          return Response.json({ add: [], delete: [] });
        }
      },
    },
  },
});
