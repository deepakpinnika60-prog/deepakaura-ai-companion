/**
 * Request size guard for API routes. Oversized or invalid bodies are read as
 * an empty object, so handlers fall into their normal "missing input" path
 * instead of forwarding huge payloads to paid AI providers.
 */
export const BODY_LIMITS = { small: 64 * 1024, media: 8 * 1024 * 1024 } as const;

export function isTooLarge(bytes: number, max: number): boolean {
  return !Number.isFinite(bytes) || bytes > max;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson(request: Request, max: number = BODY_LIMITS.small): Promise<any> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared && isTooLarge(declared, max)) return {};
  try {
    const text = await request.text();
    if (isTooLarge(new TextEncoder().encode(text).length, max)) return {};
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

/** Keep only the latest messages and trim very long ones before they reach a provider. */
export function capHistory<T extends { content?: unknown }>(messages: T[], maxMessages = 40, maxChars = 32000): T[] {
  return messages.slice(-maxMessages).map((m) =>
    typeof m.content === "string" && m.content.length > maxChars ? { ...m, content: m.content.slice(0, maxChars) } : m,
  );
}

const ADMIN_EMAILS = ["justdeepak000@gmail.com"];

/** True only when the bearer token belongs to a signed-in admin (validated with the auth server). */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await sb.auth.getUser(token);
    return ADMIN_EMAILS.includes((data.user?.email ?? "").toLowerCase());
  } catch {
    return false;
  }
}
