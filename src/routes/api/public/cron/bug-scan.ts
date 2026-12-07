import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Bug detector: runs every health check on the managed schedule (owner can switch it off in Controls). */
export const Route = createFileRoute("/api/public/cron/bug-scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { getAppSettings } = await import("@/lib/appSettings.server");
        if (!(await getAppSettings()).bug_scan_enabled) return Response.json({ skipped: true });
        const { runBugScan } = await import("@/lib/bugScan.server");
        const { results } = await runBugScan();
        return Response.json({ checks: results.length, failed: results.filter((r) => !r.ok).map((r) => r.id) });
      },
    },
  },
});
