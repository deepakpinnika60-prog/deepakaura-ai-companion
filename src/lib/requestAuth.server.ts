/**
 * Server-side sign-in check for API routes. Every route that spends paid
 * provider quota must call this before any upstream request.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type RequestUser = { userId: string; email: string; token: string; sb: SupabaseClient };

function publishableFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if ((key.startsWith("sb_publishable_") || key.startsWith("sb_secret_")) && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

/** Returns the verified signed-in user for this request, or null. */
export async function getRequestUser(request: Request): Promise<RequestUser | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token || token.split(".").length !== 3) return null;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const sb = createClient(url, key, {
      global: { fetch: publishableFetch(key), headers: { Authorization: `Bearer ${token}` } },
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data.user) return null;
    return { userId: data.user.id, email: (data.user.email ?? "").toLowerCase(), token, sb };
  } catch {
    return null;
  }
}

export const signInRequired = (msg = "Sign in to use this feature.") =>
  Response.json({ error: msg }, { status: 401 });

/**
 * Server-enforced guest trial for typed chat: a daily allowance per network
 * address (stored only as a one-way hash), so the paid provider can't be
 * drained anonymously. Returns true when the guest may send this message.
 */
export const GUEST_DAILY_LIMIT = 10;
export async function consumeGuestChat(request: Request): Promise<boolean> {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`aura-guest:${ip}`)));
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const h = Array.from(digest.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  const guestId = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("consume_usage" as never, {
      _user: guestId,
      _kind: "guest_chat",
      _limit: (await (await import("@/lib/appSettings.server")).getAppSettings()).limit_guest_chat,
    } as never);
    if (error) return false; // fail closed: anonymous use is never free-for-all
    return !!(data as unknown as { ok?: boolean } | null)?.ok;
  } catch {
    return false;
  }
}
