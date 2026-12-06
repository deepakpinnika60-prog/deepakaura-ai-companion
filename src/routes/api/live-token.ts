import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { consumeTrial } from "@/lib/usage.server";
import { readJson } from "@/lib/requestGuard.server";
import { resolvePersona } from "@/lib/auraPersonas";
import { LIVE_MODEL, LIVE_TOOLS, LIVE_TRANSCRIPTION_LANGS, liveVoiceFor, buildLiveInstruction } from "@/lib/auraLivePrompt";
import { parseLiveConfig } from "@/lib/auraLiveConfig";
import { LIVE_TIMING } from "@/lib/auraLiveControl";

/**
 * AURA Live (Gemini Live API).
 *
 * The browser talks to Gemini Live directly over a WebSocket for real-time
 * voice + camera, but must never see the Gemini key. This route mints a
 * single-use ephemeral token with the whole session setup (model, voice,
 * AURA's instructions) locked inside, so the token cannot be reused for
 * anything else. Uses Deepak's own GEMINI_API_KEY only.
 */
export const Route = createFileRoute("/api/live-token")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const key = process.env["GEMINI_API_KEY"]?.trim();
        if (!key) {
          return Response.json({ error: "GEMINI_NOT_CONFIGURED" }, { status: 503 });
        }
        const body = parseLiveConfig(await readJson(request));
        const persona = resolvePersona(body.persona);
        const text = buildLiveInstruction({
          personaLabel: persona.label,
          personality: persona.personality,
          userName: body.userName,
          memories: body.memories,
          customInstructions: body.customInstructions,
          history: body.history,
        });
        const handle = body.handle;
        // Count new sessions only; a resumption handle is a reconnect of a session already counted.
        if (!handle) {
          const trial = await consumeTrial(user.userId, "live");
          if (!trial.ok) return Response.json({ error: trial.status === 429 ? "LIVE_LIMIT_REACHED" : "LIVE_LIMIT_CHECK_FAILED", message: trial.error }, { status: trial.status });
        }

        const now = Date.now();
        const setup = {
          model: `models/${LIVE_MODEL}`,
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: liveVoiceFor(persona.id) } } },
          },
          systemInstruction: { parts: [{ text }] },
          tools: LIVE_TOOLS,
          inputAudioTranscription: { languageCodes: LIVE_TRANSCRIPTION_LANGS },
          outputAudioTranscription: {},
          // High start sensitivity so talking over AURA interrupts it right away
          // (the mic's echo cancellation keeps AURA's own voice out). Low end
          // sensitivity + a longer pause so a short breath mid-sentence does not
          // cut the user off and split one sentence into two turns.
          realtimeInputConfig: {
            automaticActivityDetection: {
              startOfSpeechSensitivity: "START_SENSITIVITY_HIGH",
              endOfSpeechSensitivity: "END_SENSITIVITY_LOW",
              silenceDurationMs: 800,
            },
          },
          contextWindowCompression: { slidingWindow: {} },
          sessionResumption: handle ? { handle } : {},
        };
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=${encodeURIComponent(key)}`, {
            method: "POST",
            signal: AbortSignal.timeout(LIVE_TIMING.setupMs),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              uses: 1,
              expireTime: new Date(now + 30 * 60_000).toISOString(),
              newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(),
              bidiGenerateContentSetup: setup,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as { name?: string };
          if (!res.ok || !data.name) {
            console.warn(`[aura-live] token failed (${res.status})`);
            return Response.json({ error: "LIVE_TOKEN_FAILED" }, { status: 502 });
          }
          return Response.json({ token: data.name }, { headers: { "Cache-Control": "no-store" } });
        } catch (e) {
          console.warn("[aura-live] token error", e instanceof Error ? e.name : "unknown");
          return Response.json({ error: "LIVE_UNREACHABLE" }, { status: 502 });
        }
      },
    },
  },
});
