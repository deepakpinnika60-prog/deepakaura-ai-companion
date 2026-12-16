import { keepConversationScript } from "@/lib/scriptDrift";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { readJson } from "@/lib/requestGuard.server";

/**
 * In-app AURA intelligence for prompt-built apps (window.aura in My Apps).
 * Signed-in only; `ask` counts against the normal chat allowance; search and
 * images return public results only. The app's own data never reaches here
 * except the text the app explicitly passes in.
 */
export const Route = createFileRoute("/api/app-ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const body = (await readJson(request).catch(() => ({}))) as { kind?: unknown; input?: unknown };
        const input = typeof body.input === "string" ? body.input.trim().slice(0, 4000) : "";
        if (!input) return Response.json({ error: "Nothing to ask." }, { status: 400 });
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
        try {
          if (body.kind === "search") {
            const { webSearch } = await import("@/lib/websearch.server");
            const results = await webSearch(input.slice(0, 300), 6);
            return Response.json({ result: results.map(({ title, snippet, url }) => ({ title, snippet, url })) });
          }
          if (body.kind === "images") {
            const { wikiPictures } = await import("@/lib/wikiPictures.server");
            return Response.json({ result: await wikiPictures(input.slice(0, 200), 6, signal) });
          }
          if (body.kind !== "ask") return Response.json({ error: "Unknown request." }, { status: 400 });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { usageLimit, limitMessage } = await import("@/lib/usage.server");
          const chatLimit = await usageLimit("chat");
          const { data, error } = await supabaseAdmin.rpc("consume_usage" as never, { _user: user.userId, _kind: "chat", _limit: chatLimit } as never);
          if (error) return Response.json({ error: "Couldn't check your chat allowance." }, { status: 503 });
          if (!(data as { ok?: boolean } | null)?.ok) return Response.json({ error: limitMessage("chat", chatLimit) }, { status: 429 });
          const { fleetStream } = await import("@/lib/auraFleet.server");
          let out = "";
          for await (const t of fleetStream({
            messages: [
              { role: "system", content: "You are AURA answering inside a user's app. Reply with exactly what the app asked for, in the requested format (plain text or JSON when asked), no preface." },
              { role: "user", content: input },
            ],
            maxTokens: 1500,
            signal,
            task: "general",
            tier: "lite",
          })) out += t;
          return Response.json({ result: keepConversationScript(out, [input]).trim() });
        } catch (e) {
          console.warn("[app-ai]", e instanceof Error ? e.message : e);
          return Response.json({ error: "AURA is unavailable right now." }, { status: 502 });
        }
      },
    },
  },
});
