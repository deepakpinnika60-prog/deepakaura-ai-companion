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
