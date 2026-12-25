import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MAX_MAIL_PER_DAY, mailHtml } from "@/lib/maxMail";

export type MailResult = { ok: true; text: string } | { ok: false; error: string; status: number };

/** Reserve once per task/address; uncertain delivery keeps its reservation to prevent a duplicate. */
export async function sendMaxMail(m: { userId: string; replyTo: string; taskId: string; to: string; subject: string; body: string }): Promise<MailResult> {
  const to = m.to.trim().toLowerCase();
  const { count, error: countError } = await supabaseAdmin.from("max_sent_mail").select("id", { count: "exact", head: true })
    .eq("user_id", m.userId).gt("created_at", new Date(Date.now() - 864e5).toISOString());
  if (countError || count === null) return { ok: false, status: 503, error: "MAX couldn't check email history. Nothing was sent." };
  if (count >= MAX_MAIL_PER_DAY) return { ok: false, status: 429, error: `You've sent ${MAX_MAIL_PER_DAY} emails from MAX today. Try again tomorrow.` };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 503, error: "AURA email isn't set up yet." };
  const { data: row, error: dup } = await supabaseAdmin.from("max_sent_mail").insert({ user_id: m.userId, task_id: m.taskId, to_addr: to, subject: m.subject.slice(0, 200) }).select("id").single();
  if (dup || !row) return dup?.code === "23505"
    ? { ok: false, status: 409, error: "This email was already sent or is awaiting delivery confirmation. Check your mailbox before trying again." }
    : { ok: false, status: 503, error: "MAX couldn't reserve this email. Nothing was sent." };
  const sender = (m.replyTo.split("@")[0] ?? "").replace(/[^\w.\- ]/g, "").slice(0, 40) || "An AURA user";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ from: `${sender} via AURA <max@auramax.space>`, to: [to], subject: m.subject.slice(0, 200), html: mailHtml(m.body, m.replyTo || sender), text: m.body, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  }).catch(() => null);
  if (!res || res.status >= 500) {
    // The provider may have accepted the send before the connection failed. Do not erase the guard.
    return { ok: false, status: 502, error: "Email delivery wasn't confirmed. Check your mailbox; MAX will not send another copy automatically." };
  }
  if (!res?.ok) {
    console.warn("[max] mail send failed", res?.status, await res?.text().catch(() => ""));
    await supabaseAdmin.from("max_sent_mail").delete().eq("id", row.id);
    return { ok: false, status: 503, error: "The email provider rejected this send. Nothing was sent; try again later." };
  }
  return { ok: true, text: `Sent to ${to} from AURA — replies come to your inbox.` };
}

/** True while the owner has AURA Ultra (legacy Flash counts) — unattended sends stop the day it lapses. */
export async function ownerIsUltra(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from("aura_subscriptions").select("id").eq("user_id", userId).eq("status", "active").in("plan", ["ultra", "flash"])
    .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
  return !!data;
}
