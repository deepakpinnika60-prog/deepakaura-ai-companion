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

/** Screen preview never grants account privileges; the server still verifies this bearer. */
export async function requireAccountHeaders(): Promise<Record<string, string>> {
  const headers = await authHeaders();
  if (!headers.Authorization) {
    throw new Error("Testing preview: account changes are unavailable while sign-in is on hold.");
  }
  return headers;
}
