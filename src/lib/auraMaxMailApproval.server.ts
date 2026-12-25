import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RequestUser } from "./requestAuth.server";
import { mailAllowed } from "./maxMail";

const emailSchema = z.object({ to: z.string().trim().email().max(200), subject: z.string().trim().min(1).max(200), body: z.string().min(1).max(8000) });
type Result = { ok: true; text: string } | { ok: false; error: string; status: number; canFallback: boolean };
/** Gmail and MAX's fallback share the same task/address reservation, including ambiguous sends. */
export async function sendApprovedMaxGoogleMail(user: RequestUser, admin: SupabaseClient, taskId: string, args: Record<string, unknown>, send: (args: Record<string, unknown>) => Promise<string>): Promise<Result> {
  const parsed = emailSchema.safeParse(args);
  if (!parsed.success) return { ok: false, status: 400, canFallback: false, error: "Check the email details." };
  const email = { ...parsed.data, to: parsed.data.to.toLowerCase() };
  const { data: task, error: readError } = await user.sb.from("max_tasks").select("id,status,result").eq("user_id", user.userId).eq("id", taskId).maybeSingle();
  if (readError) return { ok: false, status: 503, canFallback: false, error: "MAX couldn't check this task. Nothing was sent." };
  if (!task || task.status !== "done" || !mailAllowed(task.result, email.to)) return { ok: false, status: 403, canFallback: false, error: "Only emails proposed by your finished task can be sent from this card." };
  const { data: row, error } = await admin.from("max_sent_mail").insert({ user_id: user.userId, task_id: taskId, to_addr: email.to, subject: email.subject }).select("id").single();
  if (error || !row) return { ok: false, status: error?.code === "23505" ? 409 : 503, canFallback: false, error: error?.code === "23505" ? "This email is already sent or awaiting confirmation. Check Gmail before trying again." : "MAX couldn't reserve this email. Nothing was sent." };
  try {
    return { ok: true, text: await send(email) };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (message === "not_connected" || message === "reconnect_required") {
      const { error: removeError } = await admin.from("max_sent_mail").delete().eq("user_id", user.userId).eq("id", row.id);
      if (!removeError) return { ok: false, status: 502, canFallback: true, error: "Reconnect Gmail or use MAX's email fallback." };
    }
    return { ok: false, status: 502, canFallback: false, error: "Gmail delivery wasn't confirmed. Check Gmail; MAX won't send another copy automatically." };
  }
}