import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/** Safe-everywhere hardening headers (no frame blocking: the editor preview embeds the app). */
function withSecurityHeaders(res: Response): Response {
  try {
    const h = new Headers(res.headers);
    if (!h.has("x-content-type-options")) h.set("x-content-type-options", "nosniff");
    if (!h.has("referrer-policy")) h.set("referrer-policy", "strict-origin-when-cross-origin");
    if (!h.has("strict-transport-security")) h.set("strict-transport-security", "max-age=31536000; includeSubDomains");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch {
    return res;
  }
}

/** Fire-and-forget Telegram alert; waitUntil keeps the worker alive until it is sent. */
function alertOwner(ctx: unknown, report: { message: string; stack?: string; route?: string; source?: string }) {
  const p = import("./lib/errorReport.server").then((m) => m.reportError(report)).catch(() => {});
  const c = ctx as { waitUntil?: (p: Promise<unknown>) => void } | undefined;
  if (typeof c?.waitUntil === "function") c.waitUntil(p);
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const url = new URL(request.url);
      const raw = await handler.fetch(request, env, ctx);
      if (raw.status >= 500) alertOwner(ctx, { message: `Server error ${raw.status}: ${request.method} ${url.pathname}`, route: url.pathname, source: "server" });
      const response = await normalizeCatastrophicSsrResponse(raw);
      return withSecurityHeaders(response);
    } catch (error) {
      console.error(error);
      const e = error as { message?: string; stack?: string };
      alertOwner(ctx, { message: `Server crash: ${e?.message ?? String(error)}`, stack: e?.stack, route: new URL(request.url).pathname, source: "server" });
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
