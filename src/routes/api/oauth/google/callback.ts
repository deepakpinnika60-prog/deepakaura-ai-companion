import { createFileRoute } from "@tanstack/react-router";

/** Google sends users back here after consent (direct sign-in with the project's own Google client). */
export const Route = createFileRoute("/api/oauth/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const page = (ok: boolean, msg: string) => new Response(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>AURA</title></head><body style="font-family:Georgia,serif;background:#1E1C19;color:#F3EEE7;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px"><div><h1 style="font-weight:400">${ok ? "Connected" : "Not connected"}</h1><p style="color:#B8AFA3">${msg}</p></div><script>try{window.opener&&window.opener.postMessage({type:"auraGoogleConnected",ok:${ok}},"*")}catch(e){}setTimeout(function(){window.close()},1500)</script></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
        const g = await import("@/lib/appUserConnections.server");
        const st = await g.readReturnState(url.searchParams.get("state") ?? "");
        if (!st) return page(false, "This link expired. Go back to AURA and tap Connect again.");
        const code = url.searchParams.get("code");
        if (!code) return page(false, "Google sign-in was cancelled. You can try again from AURA.");
        try {
          const refresh = await g.exchangeGoogleCode(code);
          await g.saveConnectionKeyForUser(st.userId, st.connector, g.DIRECT_PREFIX + refresh);
          return page(true, "MAX can now work in this Google app for you. Go back to AURA.");
        } catch (e) {
          console.error("[google] direct connect failed", e instanceof Error ? e.message : e);
          return page(false, "Google didn't finish the connection. Please try again from AURA.");
        }
      },
    },
  },
});
