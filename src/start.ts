import { setResponseHeader } from "@tanstack/react-start/server";
import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    try {
      const { ensureVaultKeys } = await import("./lib/vault.server");
      await ensureVaultKeys();
    } catch (vaultError) {
      // A vault problem must never take the page down; project secrets still work.
      console.warn("[vault] skipped", vaultError);
    }
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

const accessMiddleware = createMiddleware().server(async ({ next, request }) => {
  const { accessExemptPath, accessStatus } = await import("./lib/auraAccess.server");
  const path = new URL(request.url).pathname;
  if (accessExemptPath(path)) return next();
  const status = await accessStatus();
  if (!status.unlocked) {
    if (path.startsWith("/api/"))
      return Response.json(
        { error: "Unlock the website first." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    return new Response(null, {
      status: 302,
      headers: { Location: "/access", "Cache-Control": "no-store" },
    });
  }
  setResponseHeader("Cache-Control", "private, no-store");
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, accessMiddleware],
}));
