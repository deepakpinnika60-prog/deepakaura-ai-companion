import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ConnectionRow } from "@/lib/mcpServer.server";

function page(title: string, body: string, ok: boolean) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b14;color:#e8e6f5;font-family:system-ui,sans-serif;text-align:center;padding:24px}div{max-width:320px}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#9d97b8;line-height:1.5}</style></head>
<body><div><h1>${ok ? "✅" : "⚠️"} ${title}</h1><p>${body}</p></div>
<script>try{if(window.opener){window.opener.postMessage({type:"aura-mcp",status:${ok ? '"connected"' : '"error"'}},window.location.origin);}setTimeout(function(){window.close();},1200);}catch(e){}</script>
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/mcp/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const code = u.searchParams.get("code");
        const state = u.searchParams.get("state");
        const oauthError = u.searchParams.get("error");
        if (oauthError) return page("Sign-in cancelled", "You can close this tab and try again from AURA.", false);
        if (!code || !state) return page("Invalid callback", "Missing sign-in details. Try connecting again.", false);

        const { data: row } = await supabaseAdmin
          .from("mcp_connections")
          .select("*")
          .eq("oauth_state", state)
          .maybeSingle();
        const conn = row as ConnectionRow | null;
        const created = conn ? Date.parse(conn.created_at) : NaN;
        if (!conn || conn.status !== "pending" || !Number.isFinite(created) || Date.now() - created > 10 * 60 * 1000) return page("Connection not found", "This sign-in link has expired. Try connecting again from AURA.", false);

        // Atomically consume state before exchanging the code to prevent replay.
        const { data: claimed, error: claimError } = await supabaseAdmin
          .from("mcp_connections")
          .update({ oauth_state: null })
          .eq("id", conn.id)
          .eq("oauth_state", state)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();
        if (claimError || !claimed) return page("Sign-in expired", "Try connecting again from AURA.", false);

        try {
          const { exchangeCode, openSecret, sealSecret, withSession, listToolsCall } = await import("@/lib/mcpClient.server");
          const secret = await openSecret(conn.secret_ciphertext);
          const meta = (conn.auth_meta ?? {}) as Parameters<typeof exchangeCode>[0];
          const tokens = await exchangeCode(meta, secret, code);
          const { value: tools } = await withSession(conn.url, meta, tokens, listToolsCall);
          const { error: saveError } = await supabaseAdmin
            .from("mcp_connections")
            .update({
              status: "connected",
              tools: JSON.parse(JSON.stringify(tools)) as never,
              secret_ciphertext: await sealSecret(tokens),
              oauth_state: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", conn.id);
          if (saveError) throw new Error("Could not save the connection. Try connecting again.");
          return page("App connected", `${conn.name} is now connected to AURA. This tab will close itself.`, true);
        } catch (e) {
          await supabaseAdmin
            .from("mcp_connections")
            .update({ status: "error", oauth_state: null, updated_at: new Date().toISOString() })
            .eq("id", conn.id);
          return page(
            "Connection failed",
            e instanceof Error ? e.message : "The app could not be connected. Try again from AURA.",
            false,
          );
        }
      },
    },
  },
});
