import { createFileRoute } from "@tanstack/react-router";
import { readJson } from "@/lib/requestGuard.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authUserId, err, json } from "@/lib/mcpServer.server";

export const Route = createFileRoute("/api/mcp/disconnect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const userId = await authUserId(request);
          const body = (await readJson(request)) as { id?: string };
          if (!body.id) return err("Missing app id.");
          const { error } = await supabaseAdmin
            .from("mcp_connections")
            .delete()
            .eq("id", body.id)
            .eq("user_id", userId);
          if (error) return err("Could not disconnect the app. Please retry.", 503);
          return json({ ok: true });
        } catch (e) {
          if (e instanceof Response) return e;
          return err("Could not disconnect the app.", 500);
        }
      },
    },
  },
});
