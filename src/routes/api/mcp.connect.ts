import { createFileRoute } from "@tanstack/react-router";
import { readJson } from "@/lib/requestGuard.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authUserId, err, json, originOf, publicConnection, type ConnectionRow } from "@/lib/mcpServer.server";

export const Route = createFileRoute("/api/mcp/connect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const userId = await authUserId(request);
          const body = (await readJson(request)) as { name?: string; url?: string; apiKey?: string };
          const name = (body.name ?? "").trim().slice(0, 60);
          const url = (body.url ?? "").trim();
          if (!name) return err("Give the app a name.");
          if (!url) return err("Paste the app's connection link.");

          const { assertSafeUrl, beginConnect, connectWithApiKey, randomToken, sealSecret } = await import("@/lib/mcpClient.server");
          let parsed: URL;
          try {
            parsed = assertSafeUrl(url);
          } catch (e) {
            return err(e instanceof Error ? e.message : "Invalid link.");
          }

          const apiKey = (body.apiKey ?? "").trim();
          if (apiKey) {
            let tools;
            try {
              tools = await connectWithApiKey(parsed.toString(), apiKey);
            } catch (e) {
              return err(e instanceof Error ? e.message : "Could not connect with that key.");
            }
            const { data, error } = await supabaseAdmin
              .from("mcp_connections")
              .insert({
                user_id: userId,
                name,
                url: parsed.toString(),
                status: "connected",
                tools: JSON.parse(JSON.stringify(tools)) as never,
                auth_meta: {} as never,
                secret_ciphertext: await sealSecret({ api_key: apiKey }),
              })
              .select("*")
              .single();
            if (error) return err("Could not save the connection.");
            return json({ status: "connected", connection: publicConnection(data as ConnectionRow) });
          }

          const redirectUri = `${originOf(request)}/api/mcp/callback`;
          const state = randomToken(16);

          let result;
          try {
            result = await beginConnect(parsed.toString(), redirectUri, state);
          } catch (e) {
            if (e instanceof Error && e.message === "api_key_required") {
              return json({ status: "api_key_required", error: "This app needs official sign-in setup before it can connect. No API key is requested." });
            }
            return err(e instanceof Error ? e.message : "Could not reach that app.");
          }

          if (result.kind === "connected") {
            const { data, error } = await supabaseAdmin
              .from("mcp_connections")
              .insert({
                user_id: userId,
                name,
                url: parsed.toString(),
                status: "connected",
                tools: JSON.parse(JSON.stringify(result.tools)) as never,
              })
              .select("*")
              .single();
            if (error) return err("Could not save the connection.");
            return json({ status: "connected", connection: publicConnection(data as ConnectionRow) });
          }

          const { data, error } = await supabaseAdmin
            .from("mcp_connections")
            .insert({
              user_id: userId,
              name,
              url: parsed.toString(),
              status: "pending",
              auth_meta: JSON.parse(JSON.stringify(result.meta)) as never,
              secret_ciphertext: await sealSecret(result.secret),
              oauth_state: state,
            })
            .select("*")
            .single();
          if (error) return err("Could not save the connection.");
          return json({
            status: "oauth",
            id: (data as ConnectionRow).id,
            authorizationUrl: result.authorizationUrl,
          });
        } catch (e) {
          if (e instanceof Response) return e;
          return err("Something went wrong connecting the app.", 500);
        }
      },
    },
  },
});
