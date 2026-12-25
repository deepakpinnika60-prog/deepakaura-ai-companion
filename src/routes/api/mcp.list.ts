import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authUserId, json, publicConnection, type ConnectionRow } from "@/lib/mcpServer.server";
import { publicApiPlugin } from "@/lib/publicApiPlugins";

export const Route = createFileRoute("/api/mcp/list")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const userId = await authUserId(request);
          const { data, error } = await supabaseAdmin
            .from("mcp_connections")
            .select("*")
            .eq("user_id", userId)
            .order("created_at", { ascending: false });
          if (error)
            return json(
              { error: "Could not load apps. Your account service may be unavailable." },
              503,
            );
          return json({
            connections: ((data ?? []) as ConnectionRow[])
              .filter((row) => !publicApiPlugin(row.url))
              .map(publicConnection),
          });
        } catch (e) {
          if (e instanceof Response) return e;
          return json({ error: "Could not load apps." }, 500);
        }
      },
    },
  },
});
