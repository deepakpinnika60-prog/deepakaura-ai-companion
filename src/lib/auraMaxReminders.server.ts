import type { SupabaseClient } from "@supabase/supabase-js";
import { decodeWorkspace, encodeWorkspace, MAX_WORKSPACE_PREFIX } from "./auraMaxWorkspace";
import { reminderDue } from "./auraMaxReminders";

/** Due time is first in encoded reminders: text ordering selects due records without loading future reminders. */
export async function settleMaxReminders(db: SupabaseClient, owner?: string, now = Date.now()) {
  let query = db
    .from("memories")
    .select("id,user_id,content,created_at")
    .like("content", `${MAX_WORKSPACE_PREFIX}{"dueAt":%`)
    .like("content", '%"kind":"reminder"%')
    .like("content", '%"status":"scheduled"%')
    .lte("content", `${MAX_WORKSPACE_PREFIX}{"dueAt":"${new Date(now).toISOString()}"~`)
    .order("content", { ascending: true })
    .order("id", { ascending: true })
    .limit(50);
  if (owner) query = query.eq("user_id", owner);
  const { data, error } = await query;
  if (error) throw new Error("MAX could not check scheduled reminders.");
  let changed = 0;
  for (const row of data ?? []) {
    const reminder = decodeWorkspace(row);
    if (reminder?.kind !== "reminder" || !reminderDue(reminder, now)) continue;
    const { data: saved, error: writeError } = await db
      .from("memories")
      .update({ content: encodeWorkspace({ ...reminder, status: "due" }) })
      .eq("user_id", row.user_id)
      .eq("id", row.id)
      .eq("content", row.content)
      .select("id")
      .maybeSingle();
    if (writeError) throw new Error("MAX could not update a scheduled reminder.");
    if (saved) changed++;
  }
  return changed;
}
