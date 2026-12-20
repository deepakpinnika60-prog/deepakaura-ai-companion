import { createFileRoute } from "@tanstack/react-router";
import { getRequestUser, signInRequired } from "@/lib/requestAuth.server";
import { BODY_LIMITS, readJson } from "@/lib/requestGuard.server";
import { SKY_BRAIN, parseBrainRequest } from "@/lib/skycloud/skyBrain";

/**
 * Sky Cloud's second mind: planning, careful answers, web search and code for the live session on
 * the laptop. It spends the owner's model keys, so the caller is verified and must be allowed to
 * act (AURA Ultra or an admin) before anything upstream is called. Nothing here touches the laptop.
 */
export const Route = createFileRoute("/api/sky-brain")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getRequestUser(request);
        if (!user) return signInRequired();
        const body = parseBrainRequest(await readJson(request, BODY_LIMITS.small * 2).catch(() => null));
        if (!body) return Response.json({ ok: false, error: "That is not something to think about: say what is wanted in ask." }, { status: 400 });
        const { skyAccess } = await import("@/lib/skycloud/skyAccess.server");
        const access = await skyAccess(user);
        if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
        const { runSkyBrain } = await import("@/lib/skycloud/skyBrain.server");
        const reply = await runSkyBrain(body, AbortSignal.any([request.signal, AbortSignal.timeout(SKY_BRAIN.budget[body.kind] + 5000)]));
        return Response.json(reply, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
