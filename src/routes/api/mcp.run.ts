import { createFileRoute } from "@tanstack/react-router";
import { readJson } from "@/lib/requestGuard.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authUserId, err, getConnection, json } from "@/lib/mcpServer.server";

/** Run one tool on a connected app. Used by the Apps page "Run" button and after chat confirmation. */
export const Route = createFileRoute("/api/mcp/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const userId = await authUserId(request);
          const body = (await readJson(request)) as { id?: string; tool?: string; args?: Record<string, unknown> };
          if (!body.id || !body.tool) return err("Missing app or tool.");
          const conn = await getConnection(body.id, userId);
          if (!conn) return err("App not found.", 404);
          if (conn.status !== "connected") return err("This app is not connected yet.", 409);

          const { openSecret, sealSecret, withSession, toolResultText } = await import("@/lib/mcpClient.server");
          const secret = await openSecret(conn.secret_ciphertext);
          const meta = (conn.auth_meta ?? {}) as Parameters<typeof withSession>[1];
          try {
            const { value, secret: next, refreshed } = await withSession(conn.url, meta, secret, async (call) => {
              const result = await call("tools/call", { name: body.tool, arguments: body.args ?? {} });
              return toolResultText(result);
            });
            if (refreshed) {
              await supabaseAdmin
                .from("mcp_connections")
                .update({ secret_ciphertext: await sealSecret(next), updated_at: new Date().toISOString() })
                .eq("id", conn.id);
            }
            return json({ text: value.slice(0, 8000) });
          } catch (e) {
            if (e instanceof Error && e.message === "reconnect_required") {
              await supabaseAdmin.from("mcp_connections").update({ status: "error", updated_at: new Date().toISOString() }).eq("id", conn.id);
              return err("This app needs to be reconnected.", 409);
            }
            return err(e instanceof Error ? e.message : "The app could not run that action.");
          }
        } catch (e) {
          if (e instanceof Response) return e;
          return err("Something went wrong.", 500);
        }
      },
    },
  },
});
