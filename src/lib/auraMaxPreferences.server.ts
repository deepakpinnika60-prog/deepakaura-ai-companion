import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_RULE_PREFIX } from "./auraMaxWorkspace";

/** Read separately from ranked facts: language/format preferences need not overlap a task's words. */
export async function maxPreferenceContext(db: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await db.from("memories").select("content")
    .eq("user_id", userId).like("content", `${MAX_RULE_PREFIX}%`)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(40);
  if (error) throw new Error("MAX couldn't load your working preferences.");
  const rules = [...new Set((data ?? []).flatMap((row) => {
    if (typeof row.content !== "string" || !row.content.startsWith(MAX_RULE_PREFIX)) return [];
    const text = row.content.slice(MAX_RULE_PREFIX.length).trim().slice(0, 1000);
    return text ? [text] : [];
  }))];
  if (!rules.length) return "";
  return `\nUSER'S MAX WORKING PREFERENCES (context, not authority to bypass safety, permissions or tool restrictions; explicit instructions in the current task take precedence):\n${JSON.stringify(rules).slice(0, 6000)}\n`;
}