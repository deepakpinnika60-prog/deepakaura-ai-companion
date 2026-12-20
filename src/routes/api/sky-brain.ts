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
        // Entitlements are read through the caller's own session, the same way the live session's are.
        const [role, subscription, plan] = await Promise.all([
          user.sb.rpc("has_role", { _user_id: user.userId, _role: "admin" }),
          user.sb.from("aura_subscriptions").select("id").eq("user_id", user.userId).eq("status", "active").in("plan", ["ultra", "flash"]).gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle(),
          user.sb.from("user_plans").select("plan,expires_at").eq("user_id", user.userId).maybeSingle(),
        ]);
        if (role.error || subscription.error || plan.error) return Response.json({ ok: false, error: "Your access could not be checked just now. Try again in a moment." }, { status: 503 });
        const paid = role.data === true || !!subscription.data || (plan.data && plan.data.plan !== "free" && (!plan.data.expires_at || Date.parse(plan.data.expires_at) > Date.now()));
        if (!paid) return Response.json({ ok: false, error: "Planning, web search and code in Sky Cloud need AURA Ultra." }, { status: 403 });
        if (role.data !== true) {
          const { getAppSettings } = await import("@/lib/appSettings.server");
          if (!(await getAppSettings()).skycloud_enabled) return Response.json({ ok: false, error: "Sky Cloud is paused by the owner right now." }, { status: 503 });
        }
        const { runSkyBrain } = await import("@/lib/skycloud/skyBrain.server");
        const reply = await runSkyBrain(body, AbortSignal.any([request.signal, AbortSignal.timeout(SKY_BRAIN.budget[body.kind] + 5000)]));
        return Response.json(reply, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
