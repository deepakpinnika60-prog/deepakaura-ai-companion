import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { nextRunAt } from "@/lib/operatorCore";

/** Every 30 min: runs due routines (AURA Ultra owners only) and stores the result for the next app open. */
export const Route = createFileRoute("/api/public/cron/operator-routines")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runRoutine } = await import("@/lib/operatorRoutine.server");
        const now = new Date();
        const { data: rows } = await supabaseAdmin.from("operator_routines")
          .select("id,user_id,goal,hour,days")
          .eq("active", true).lte("next_run", now.toISOString())
          .order("next_run", { ascending: true }).limit(3);
        let ran = 0, skipped = 0;
        await Promise.all((rows ?? []).map(async (r) => {
          const next = nextRunAt(r.hour, r.days ?? [], now).toISOString();
          // Claim first so an overlapping run never repeats the same routine.
          const { data: claimed } = await supabaseAdmin.from("operator_routines").update({ next_run: next })
            .eq("id", r.id).lte("next_run", now.toISOString()).select("id").maybeSingle();
          if (!claimed) return;
          const [{ data: sub }, { data: admin }] = await Promise.all([
            supabaseAdmin.from("aura_subscriptions").select("id").eq("user_id", r.user_id).eq("status", "active").in("plan", ["ultra", "flash"])
              .gt("current_period_end", now.toISOString()).limit(1).maybeSingle(),
            supabaseAdmin.from("user_roles").select("role").eq("user_id", r.user_id).eq("role", "admin").maybeSingle(),
          ]);
          if (!sub && !admin) {
            skipped++;
            await supabaseAdmin.from("operator_routines").update({ last_error: "Routines run on AURA Ultra. Renew to resume." }).eq("id", r.id);
            return;
          }
          try {
            const text = await runRoutine(r.goal);
            await supabaseAdmin.from("operator_routines").update({ last_result: text, last_run: new Date().toISOString(), last_error: null, seen: false }).eq("id", r.id);
            ran++;
          } catch (e) {
            await supabaseAdmin.from("operator_routines").update({ last_error: e instanceof Error ? e.message.slice(0, 200) : "Routine failed", last_run: new Date().toISOString() }).eq("id", r.id);
          }
        }));
        return Response.json({ due: rows?.length ?? 0, ran, skipped });
      },
    },
  },
});
