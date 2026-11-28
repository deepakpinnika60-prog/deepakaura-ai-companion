/**
 * Shared helpers for the AURA Apps (MCP) API routes.
 * Server-only: uses the admin client because mcp_connections is service_role only.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { publicApiPlugin } from "./publicApiPlugins";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const err = (message: string, status = 400) => json({ error: message }, status);

/** Verify the caller's Bearer token and return their user id. Throws a 401 Response. */
export async function authUserId(request: Request): Promise<string> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw err("Sign in to connect apps.", 401);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw err("Sign in to connect apps.", 401);
  return data.user.id;
}

const BRAND_ORIGINS = new Set(["https://auramax.space", "https://www.auramax.space"]);
/** The page's own origin when it is a known AURA domain, so OAuth callbacks match the address bar. */
export function originOf(request: Request): string {
  const page = request.headers.get("origin");
  if (page && BRAND_ORIGINS.has(page)) return page;
  return new URL(request.url).origin;
}

export type ConnectionRow = {
  id: string;
  user_id: string;
  name: string;
  url: string;
  status: "pending" | "connected" | "error";
  auth_meta: Record<string, unknown> | null;
  secret_ciphertext: string | null;
  oauth_state: string | null;
  tools: unknown[] | null;
  created_at: string;
  updated_at: string;
};

export async function getConnection(id: string, userId: string): Promise<ConnectionRow | null> {
  const { data } = await supabaseAdmin
    .from("mcp_connections")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  const row = data as ConnectionRow | null;
  return row && !publicApiPlugin(row.url) ? row : null;
}

/** Public shape — never leaks secrets. */
export function publicConnection(row: ConnectionRow) {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    status: row.status,
    tools: row.tools ?? [],
    created_at: row.created_at,
  };
}
