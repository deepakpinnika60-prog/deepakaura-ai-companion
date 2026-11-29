/**
 * Token streaming for typed chat. Streams from OpenRouter (OpenAI-compatible
 * SSE) and re-emits NDJSON events to the browser:
 *   {"type":"sources","sources":[...]}  {"type":"delta","text":"..."}
 *   {"type":"done"}  {"type":"error","error":"..."}
 * If streaming is unavailable, `fallback()` produces the full reply once.
 */
import type { ChatMessage } from "@/lib/omniroute/router.server";
import type { SearchResult } from "@/lib/websearch.server";

export function streamChatResponse(opts: {
  messages: ChatMessage[];
  sources: SearchResult[];
  maxTokens: number;
  signal: AbortSignal;
  fallback: () => Promise<string>;
  tier?: "lite" | "ultra";
}): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      if (opts.sources.length) send({ type: "sources", sources: opts.sources });
      let emitted = false;
      try {
        const { shield, SHIELD_NOTE } = await import("@/lib/auraShield.server");
        const { fleetStream, classifyTask } = await import("@/lib/auraFleet.server");
        const { plan, checkCode, verify } = await import("@/lib/auraCognition.server");
        const shielded = opts.messages.map((m) => ({
          role: m.role,
          content: typeof m.content === "string" ? shield(m.content) : m.content,
        }));
        const { instantAnswer, PERSONA, scrub, createScrubber } = await import("@/lib/bujjiCore.server");
        const lastUser = [...shielded].reverse().find((m) => m.role === "user");
        const question = typeof lastUser?.content === "string" ? lastUser.content : "";
        const instant = !opts.sources.length ? instantAnswer(question) : null;
        if (instant) {
          send({ type: "meta", provider: "aura-local", model: "aura-brain" });
          send({ type: "delta", text: instant });
          send({ type: "done" });
          return;
        }
        const task = classifyTask(shielded);
        const safe = [{ role: "system", content: SHIELD_NOTE }, { role: "system", content: PERSONA }, plan(task), ...shielded];
        const stream = fleetStream({ messages: safe, maxTokens: opts.maxTokens, signal: opts.signal, task, tier: opts.tier, onModel: info => send({ type: "meta", ...info }) });

        if (task === "reasoning") {
          // Stage 3: draft silently, verify with an independent pass, then show.
          let draft = "";
          for await (const t of stream) draft += t;
          if (draft.trim()) {
            const { answer } = await verify({ question, draft, issues: [], signal: opts.signal });
            emitted = true;
            send({ type: "delta", text: scrub(answer) });
          }
        } else {
          let full = "";
          const scrubber = createScrubber();
          for await (const text of stream) {
            emitted = true;
            full += text;
            const out = scrubber.push(text);
            if (out) send({ type: "delta", text: out });
          }
          const tail = scrubber.flush();
          if (tail) send({ type: "delta", text: tail });
          // Full websites skip the slow second verifier pass (it stalled the next build).
          if (task === "code" && full && !/<html/i.test(full)) {
            const issues = checkCode(full);
            if (issues.length) {
              const { answer, corrected } = await verify({ question, draft: full, issues, signal: opts.signal, task: "code" });
              if (corrected) send({ type: "delta", text: `\n\n---\n**✅ AURA self-check fixed an issue — corrected version:**\n\n${answer}` });
            }
          }
        }
        if (!emitted) {
          const full = await opts.fallback();
          send({ type: "delta", text: full });
        }
        send({ type: "done" });
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          send({ type: "error", error: err instanceof Error ? err.message : "AI request failed" });
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" },
  });
}
