import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Safety net every few minutes: starts due daily/weekly repeats, then moves any MAX task forward that no other runner is holding. */
export const Route = createFileRoute("/api/public/cron/max-tasks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { settleMaxReminders } = await import("@/lib/auraMaxReminders.server");
        let reminders = 0;
        try { reminders = await settleMaxReminders(supabaseAdmin); }
        catch { return Response.json({ error: "Reminder check unavailable." }, { status: 503 }); }
        const { advanceMaxTask, startDueRepeats } = await import("@/lib/maxEngine.server");
        const repeats = await startDueRepeats().catch((e) => { console.error("[max] repeats failed", e); return 0; });
        const now = new Date().toISOString();
        const { data: rows } = await supabaseAdmin.from("max_tasks").select("id")
          .in("status", ["queued", "running"]).or(`lease_until.is.null,lease_until.lt.${now}`)
          .order("updated_at", { ascending: true }).limit(3);
        const results = await Promise.allSettled((rows ?? []).map((r) => advanceMaxTask(r.id)));
        return Response.json({ reminders, repeats, picked: rows?.length ?? 0, advanced: results.filter((r) => r.status === "fulfilled").length });
      },
    },
  },
});
