import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MAX_MAIL_PER_DAY, mailHtml } from "@/lib/maxMail";

export type MailResult = { ok: true; text: string } | { ok: false; error: string; status: number };

/** Sends one MAX email from AURA's address (replies go to the owner): daily cap, once per task+address, row removed again if delivery fails. */
export async function sendMaxMail(m: { userId: string; replyTo: string; taskId: string; to: string; subject: string; body: string }): Promise<MailResult> {
  const to = m.to.trim().toLowerCase();
  const { count } = await supabaseAdmin.from("max_sent_mail").select("id", { count: "exact", head: true })
    .eq("user_id", m.userId).gt("created_at", new Date(Date.now() - 864e5).toISOString());
  if ((count ?? 0) >= MAX_MAIL_PER_DAY) return { ok: false, status: 429, error: `You've sent ${MAX_MAIL_PER_DAY} emails from MAX today. Try again tomorrow.` };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 503, error: "AURA email isn't set up yet." };
  const { data: row, error: dup } = await supabaseAdmin.from("max_sent_mail").insert({ user_id: m.userId, task_id: m.taskId, to_addr: to, subject: m.subject.slice(0, 200) }).select("id").single();
  if (dup || !row) return { ok: false, status: 409, error: "This email was already sent." };
  const sender = (m.replyTo.split("@")[0] ?? "").replace(/[^\w.\- ]/g, "").slice(0, 40) || "An AURA user";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ from: `${sender} via AURA <max@auramax.space>`, to: [to], subject: m.subject.slice(0, 200), html: mailHtml(m.body, m.replyTo || sender), text: m.body, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  }).catch(() => null);
  if (!res?.ok) {
    console.warn("[max] mail send failed", res?.status, await res?.text().catch(() => ""));
    await supabaseAdmin.from("max_sent_mail").delete().eq("id", row.id);
    return { ok: false, status: 502, error: "The email couldn't be sent right now. Try again in a minute." };
  }
  return { ok: true, text: `Sent to ${to} from AURA — replies come to your inbox.` };
}

/** True while the owner has AURA Ultra (legacy Flash counts) — unattended sends stop the day it lapses. */
export async function ownerIsUltra(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from("aura_subscriptions").select("id").eq("user_id", userId).eq("status", "active").in("plan", ["ultra", "flash"])
    .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
  return !!data;
}
