import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { spokenDeepgramText, spokenWhisperText } from "@/lib/sttQuality";
import { VOICE_DECODER_CONTEXT, deepgramLanguageHints } from "@/lib/voiceLanguage";

/**
 * Speech-to-text: Groq Whisper Large v3 (primary — best for Telugu/Tenglish) → Deepgram Nova-3 (fallback).
 * Response: JSON with `text` (empty for silence/noise), or `{ error }` with non-2xx status.
 */
export const Route = createFileRoute("/api/stt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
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
        // Daily ceiling for free users, counted atomically; a failed check never spends provider quota.
        const { consumeCeiling, releaseUsage } = await import("@/lib/usage.server");
        const allowance = await consumeCeiling(user.userId, "stt");
        if (!allowance.ok) return json({ error: allowance.error }, allowance.status);
        const refund = async () => { if (allowance.counted) await releaseUsage(user.userId, "stt"); };

        const key = process.env["GROQ_API_KEY"]?.trim();
        if (key) {
          const upstream = new FormData();
          upstream.append("model", "whisper-large-v3");
          upstream.append("response_format", "verbose_json");
          upstream.append("temperature", "0");
          // Same language policy as Live (voiceLanguage.ts).
          upstream.append("prompt", VOICE_DECODER_CONTEXT);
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
              // Whisper scored the audio: silence/noise returns empty instead of falling through
              // to another engine that would also guess words.
              return json({ text: spokenWhisperText(await res.json()), provider: "groq" });
            } else console.warn(`[aura] groq stt failed (${res.status})`);
          } catch (e) {
            console.warn("[aura] groq error", e);
          }
        }

        const dg = process.env["DEEPGRAM_API_KEY"]?.trim();
        if (!dg) { await refund(); return json({ error: "stt_not_configured" }, 503); }
        try {
          const res = await fetch(`https://api.deepgram.com/v1/listen?model=nova-3&language=multi&${deepgramLanguageHints()}&smart_format=true&punctuate=true`, {
            method: "POST",
            headers: { Authorization: `Token ${dg}`, "Content-Type": file.type || "audio/webm" },
            body: await file.arrayBuffer(),
            signal,
            redirect: "manual",
          });
          if (!res.ok) { await refund(); return json({ error: "stt_failed" }, res.status); }
          const d = await res.json();
          return json({ text: spokenDeepgramText(d), provider: "deepgram" });
        } catch {
          await refund();
          return json({ error: "stt_unreachable" }, 502);
        }
      },
    },
  },
});
