import { supabase } from "@/integrations/supabase/client";

/** Bearer header for the signed-in user, or {} when signed out. */
export async function authHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
  } catch {
    return {};
  }
}

/** Require a real account session; the server independently verifies this bearer. */
export async function requireAccountHeaders(): Promise<Record<string, string>> {
  const headers = await authHeaders();
  if (!headers.Authorization) {
    throw new Error("Sign in to continue with your account.");
  }
  return headers;
}
