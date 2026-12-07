import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";

/**
 * Speech-to-text: Groq Whisper Large v3 (primary — best for Telugu/Tenglish) → Deepgram Nova-3 (fallback).
 * Response: JSON with `text`, or `{ error }` with non-2xx status.
 */
export const Route = createFileRoute("/api/stt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await getRequestUser(request))) return signInRequired();
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

        let file: unknown;
        try {
          file = (await request.formData()).get("file");
        } catch {
          return json({ error: "invalid_form_data" }, 400);
        }
        if (!(file instanceof File) || file.size < 512) return json({ error: "empty_audio" }, 400);
        if (file.size > 8 * 1024 * 1024) return json({ error: "audio_too_large" }, 413);
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20000)]);

        const key = process.env["GROQ_API_KEY"]?.trim();
        if (key) {
          const upstream = new FormData();
          upstream.append("model", "whisper-large-v3");
          upstream.append("response_format", "json");
          upstream.append("temperature", "0");
          // Neutral context (no sample phrases) so Indian speech is not decoded as an unrelated language.
          upstream.append("prompt", "Conversational speech from India: Telugu, Tenglish (Telugu mixed with English), Indian English, Hindi, Tamil, Kannada or Malayalam.");
          upstream.append("file", file, file.name || "recording.webm");
          try {
            const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
              method: "POST",
              headers: { Authorization: `Bearer ${key}`, "User-Agent": "AURA/1.0" },
              body: upstream,
              signal,
              redirect: "manual",
            });
            if (res.ok) {
              const d = await res.json();
              const text = String(d?.text ?? "").trim();
              if (text) return json({ text, provider: "groq" });
            } else console.warn(`[aura] groq stt failed (${res.status})`);
          } catch (e) {
            console.warn("[aura] groq error", e);
          }
        }

        const dg = process.env["DEEPGRAM_API_KEY"]?.trim();
        if (!dg) return json({ error: "stt_not_configured" }, 503);
        try {
          const res = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&language=multi&smart_format=true&punctuate=true", {
            method: "POST",
            headers: { Authorization: `Token ${dg}`, "Content-Type": file.type || "audio/webm" },
            body: await file.arrayBuffer(),
            signal,
            redirect: "manual",
          });
          if (!res.ok) return json({ error: "stt_failed" }, res.status);
          const d = await res.json();
          return json({ text: d?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "", provider: "deepgram" });
        } catch {
          return json({ error: "stt_unreachable" }, 502);
        }
      },
    },
  },
});
