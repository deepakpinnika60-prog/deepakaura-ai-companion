import { createFileRoute } from "@tanstack/react-router";

/**
 * Google consent lands here (works from the web and from the phone app's browser, where there is no
 * opener window). The signed state names the AURA user who started; the one-time code is exchanged
 * on the server and only the encrypted connection key is stored.
 */
export const Route = createFileRoute("/api/oauth/google/return/$state")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const page = (ok: boolean, msg: string) => new Response(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>AURA</title></head><body style="font-family:Georgia,serif;background:#1E1C19;color:#F3EEE7;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px"><div><h1 style="font-weight:400">${ok ? "Connected" : "Not connected"}</h1><p style="color:#B8AFA3">${msg}</p></div><script>try{window.opener&&window.opener.postMessage({type:"auraGoogleConnected",ok:${ok}},location.origin)}catch(e){}setTimeout(function(){window.close()},1500)</script></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
        const { readReturnState, saveConnectionKeyForUser, GATEWAY_BASE_URL } = await import("@/lib/appUserConnections.server");
        const st = await readReturnState(params.state);
        if (!st) return page(false, "This link expired. Go back to AURA and tap Connect again.");
        if (url.searchParams.get("success") !== "true") return page(false, "Google sign-in was cancelled. You can try again from AURA.");
        const code = url.searchParams.get("code");
        if (!code) return page(true, "You can go back to AURA now.");
        try {
          const { exchangeAppUserOAuthCode } = await import("@/integrations/lovable/appUserConnector");
          const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY_BASE_URL, code);
          if (connectorId !== st.connector) return page(false, "Something didn't match. Please try again from AURA.");
          await saveConnectionKeyForUser(st.userId, connectorId, connectionAPIKey);
          return page(true, "MAX can now work in this Google app for you. Go back to AURA.");
        } catch (e) {
          console.error("[google] connect failed", e instanceof Error ? e.message : e);
          return page(false, "Google didn't finish the connection. Please try again from AURA.");
        }
      },
    },
  },
});
