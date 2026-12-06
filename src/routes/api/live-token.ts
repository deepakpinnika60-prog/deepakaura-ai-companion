import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { consumeTrial } from "@/lib/usage.server";
import { readJson } from "@/lib/requestGuard.server";
import { resolvePersona } from "@/lib/auraPersonas";
import { LIVE_MODEL, LIVE_TOOLS, LIVE_TRANSCRIPTION_LANGS, liveVoiceFor, buildLiveInstruction } from "@/lib/auraLivePrompt";
import { parseLiveConfig } from "@/lib/auraLiveConfig";
import { LIVE_TIMING } from "@/lib/auraLiveControl";
import { liveCredentials, mintLiveToken, signLiveReceipt, verifyLiveReceipt, type LiveReceipt } from "@/lib/auraLiveKeys.server";
import { LIVE_RECOVERY } from "@/lib/auraLiveRecovery";

/**
 * AURA Live (Gemini Live API).
 *
 * The browser talks to Gemini Live directly over a WebSocket for real-time
 * voice + camera, but must never see the Gemini key. This route mints a
 * single-use ephemeral token with the whole session setup (model, voice,
 * AURA's instructions) locked inside, so the token cannot be reused for
 * anything else. Credential fallback stays server-side and uses no coding keys.
 */
export const Route = createFileRoute("/api/live-token")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const secret = process.env["GEMINI_API_KEY"]?.trim() || process.env["GEMINI_API_KEY_FALLBACK"]?.trim() || process.env["LITE_GEMINI_API_KEY"]?.trim();
        if (!secret) {
          return Response.json({ error: "GEMINI_NOT_CONFIGURED" }, { status: 503 });
        }
        const body = parseLiveConfig(await readJson(request));
        const existing = body.sessionTicket ? await verifyLiveReceipt(body.sessionTicket, secret, user.userId) : null;
        if ((body.sessionTicket && !existing) || (body.handle && !existing) || (body.failover && !existing)) {
          return Response.json({ error: "LIVE_SESSION_EXPIRED", message: "This Live session has expired. Close it and start a new conversation." }, { status: 409 });
        }
        // Entitlements are read through the caller's authenticated client, never client-supplied tier metadata.
        const [role, subscription, plan] = await Promise.all([
          user.sb.rpc("has_role", { _user_id: user.userId, _role: "admin" }),
          user.sb.from("aura_subscriptions").select("id").eq("user_id", user.userId).eq("status", "active").in("plan", ["ultra", "flash"]).gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle(),
          user.sb.from("user_plans").select("plan,expires_at").eq("user_id", user.userId).maybeSingle(),
        ]);
        if (role.error || subscription.error || plan.error) return Response.json({ error: "LIVE_PLAN_CHECK_FAILED", message: "We couldn't check your Live access. Please try again." }, { status: 503 });
        const paid = role.data === true || !!subscription.data || (plan.data && plan.data.plan !== "free" && (!plan.data.expires_at || Date.parse(plan.data.expires_at) > Date.now()));
        const tier = paid ? "ultra" : "lite";
        let receipt: LiveReceipt = existing ?? { id: crypto.randomUUID(), owner: user.userId, expires: Date.now() + LIVE_RECOVERY.sessionMs, tier, slot: "", failed: [], reconnects: 0 };
        if (existing && existing.tier !== tier) return Response.json({ error: "LIVE_SESSION_EXPIRED", message: "Your Live access changed. Start a new conversation." }, { status: 409 });
        if (existing && existing.reconnects >= LIVE_RECOVERY.maxReconnects) return Response.json({ error: "LIVE_RECOVERY_EXHAUSTED", message: "Live couldn't reconnect reliably. Please continue in chat or try again later." }, { status: 503 });
        const failed = [...receipt.failed];
        if (body.failover && receipt.slot && !failed.includes(receipt.slot)) failed.push(receipt.slot);
        receipt = { ...receipt, failed, reconnects: receipt.reconnects + (existing ? 1 : 0) };
        let credentials = liveCredentials(process.env, tier).filter(c => !failed.includes(c.slot));
        if (existing && !body.failover && receipt.slot) credentials.sort((a, b) => Number(b.slot === receipt.slot) - Number(a.slot === receipt.slot));
        if (!credentials.length) return Response.json({ error: "LIVE_PROVIDER_LIMIT", message: "AURA Live is temporarily unavailable. Please continue in chat or try again later." }, { status: 503 });
        const persona = resolvePersona(body.persona);
        const text = buildLiveInstruction({
          personaLabel: persona.label,
          personality: persona.personality,
          userName: body.userName,
          memories: body.memories,
          customInstructions: body.customInstructions,
          history: body.history,
        });
        // A raw client handle cannot bypass the daily allowance. Only an owner-bound receipt authorizes recovery.
        const handle = !body.failover ? body.handle : undefined;
        if (!existing) {
          const trial = await consumeTrial(user.userId, "live");
          if (!trial.ok) return Response.json({ error: trial.status === 429 ? "LIVE_LIMIT_REACHED" : "LIVE_LIMIT_CHECK_FAILED", message: trial.error }, { status: trial.status });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.from("aura_live_sessions").insert({ id: receipt.id, user_id: user.userId, expires_at: new Date(receipt.expires).toISOString() });
          if (error) return Response.json({ error: "LIVE_SESSION_CHECK_FAILED", message: "Live couldn't save your connection. Please try again." }, { status: 503 });
          await supabaseAdmin.from("aura_live_sessions").delete().eq("user_id", user.userId).lt("expires_at", new Date().toISOString());
        } else {
          const claimed = await user.sb.rpc("claim_aura_live_recovery", { _session: existing.id, _revision: existing.reconnects });
          if (claimed.error || !claimed.data) return Response.json({ error: "LIVE_SESSION_EXPIRED", message: "This connection was already resumed or expired. Please start a new conversation." }, { status: 409 });
        }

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
        // Resumption handles belong to the original credential/project. A key switch starts a fresh provider session.
        const result = await mintLiveToken(credentials, (credentialSlot: string) => ({ ...setup, sessionResumption: handle && credentialSlot === receipt.slot ? { handle } : {} }), AbortSignal.any([request.signal, AbortSignal.timeout(LIVE_TIMING.setupMs)]));
        receipt = { ...receipt, failed: [...new Set([...receipt.failed, ...result.failed])], slot: result.slot ?? receipt.slot };
        const sessionTicket = await signLiveReceipt(receipt, secret);
        const headers = { "Cache-Control": "no-store" };
        if (!result.token) return Response.json({ error: result.fatal ? "LIVE_SETUP_FAILED" : "LIVE_PROVIDER_LIMIT", message: "AURA Live couldn't connect right now. Please continue in chat or try again later.", sessionTicket }, { status: 503, headers });
        return Response.json({ token: result.token, sessionTicket, resumed: !!handle && result.slot === existing?.slot }, { headers });
      },
    },
  },
});
