/**
 * MAX "task finished" alerts on Telegram, so the user hears back even when AURA is fully closed.
 * Linking uses a signed, 30-minute /start code — a chat can only be tied to the account that made the code.
 */
import { SITE_URL as SITE } from "@/lib/siteUrl";
const LINK_MS = 30 * 60_000;

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  return Array.from(sig.slice(0, 10)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** /start code: 32 hex user id + 7 base36 expiry + 20 hex signature (59 chars, Telegram allows 64). */
export async function signLink(userId: string, key: string, now = Date.now()): Promise<string> {
  const id = userId.replace(/-/g, "").toLowerCase();
  const exp = Math.floor((now + LINK_MS) / 1000).toString(36).padStart(7, "0");
  return `${id}${exp}${await hmac(key, `${id}.${exp}`)}`;
}

export async function verifyLink(code: string, key: string, now = Date.now()): Promise<string | null> {
  const m = /^([0-9a-f]{32})([0-9a-z]{7})([0-9a-f]{20})$/.exec(code.trim());
  if (!m) return null;
  const [, id, exp, sig] = m;
  if (parseInt(exp, 36) * 1000 < now) return null;
  if ((await hmac(key, `${id}.${exp}`)) !== sig) return null;
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
}

async function tg() { return import("@/lib/telegram.server"); }
export async function linkKey(): Promise<string | null> {
  const t = (await tg()).telegramToken();
  return t ? `aura-max-link:${t}` : null;
}

/** A t.me link that opens AURA's bot and links this account on Start. */
export async function alertLink(userId: string): Promise<string | null> {
  const { telegramApi, telegramWebhookSecret } = await tg();
  const key = await linkKey(); if (!key) return null;
  const me = await telegramApi("getMe", {});
  const bot = me?.result?.username as string | undefined; if (!bot) return null;
  // The bot must receive chat messages (it used to only receive admin button taps).
  const info = await telegramApi("getWebhookInfo", {});
  const allowed: string[] = info?.result?.allowed_updates ?? [];
  if (allowed.length && !allowed.includes("message")) {
    await telegramApi("setWebhook", { url: `${SITE}/api/public/telegram/webhook`, secret_token: await telegramWebhookSecret(), allowed_updates: ["callback_query", "message"] });
  }
  return `https://t.me/${bot}?start=${await signLink(userId, key)}`;
}

/** Handles /start <code> and /stop from a Telegram chat. Returns the reply text, or null when it isn't ours. */
export async function handleAlertMessage(chatId: string, text: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const start = /^\/start\s+(\S+)/.exec(text.trim());
  if (start) {
    const key = await linkKey();
    const userId = key ? await verifyLink(start[1], key) : null;
    if (!userId) return "This link expired. Open MAX in AURA and tap “Alerts on Telegram” again.";
    await supabaseAdmin.from("max_telegram_links").upsert({ user_id: userId, chat_id: chatId, linked_at: new Date().toISOString() });
    return "✅ MAX alerts are on. I'll message you here whenever a MAX task finishes — even when AURA is closed. Send /stop to turn them off.";
  }
  if (/^\/stop\b/.test(text.trim())) {
    await supabaseAdmin.from("max_telegram_links").delete().eq("chat_id", chatId);
    return "MAX alerts are off.";
  }
  return null;
}

/** Pushes a notification to every phone of the user through Firebase; stale phones are forgotten. */
export async function pushToPhones(userId: string, title: string, body: string, data: Record<string, string>) {
  const lovable = process.env.LOVABLE_API_KEY; const fcm = process.env.FIREBASE_MESSAGING_API_KEY;
  if (!lovable || !fcm) return 0;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: rows } = await supabaseAdmin.from("max_push_tokens").select("token").eq("user_id", userId).limit(10);
  let sent = 0;
  for (const { token } of rows ?? []) {
    const r = await fetch("https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send", {
      method: "POST",
      headers: { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": fcm, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token, notification: { title, body }, data, android: { priority: "HIGH", notification: { channel_id: "max" } } } }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (r?.ok) { sent++; continue; }
    const text = r ? await r.text() : "no response";
    if (r && (r.status === 404 || /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(text))) await supabaseAdmin.from("max_push_tokens").delete().eq("token", token);
    else console.error(`[max] push failed [${r?.status}]: ${text.slice(0, 200)}`);
  }
  return sent;
}

/** Tells the owner the task finished: phone notification (Firebase) and Telegram, whichever they turned on. */
export async function notifyMaxFinished(userId: string, goal: string, status: string, result: string | null, error: string | null, taskId = "") {
  goal = (await import("@/lib/maxEmployees")).employeeLabel(goal);
  try {
    const { headline } = await import("@/lib/maxCore");
    await pushToPhones(userId, status === "done" ? "MAX finished your task" : "MAX couldn't finish",
      status === "done" ? `${goal.slice(0, 80)} — ${headline(result ?? "", 120)}` : goal.slice(0, 140),
      { taskId, path: taskId ? `/max?task=${taskId}` : "/max" }).catch((e) => console.error("[max] push error", e));
  } catch (e) { console.error("[max] push error", e); }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("max_telegram_links").select("chat_id").eq("user_id", userId).maybeSingle();
    if (!data) return;
    const { headline } = await import("@/lib/maxCore");
    const body = status === "done"
      ? `✅ MAX finished: ${goal.slice(0, 160)}\n\n${headline(result ?? "", 600)}`
      : `⚠️ MAX couldn't finish: ${goal.slice(0, 160)}\n${(error ?? "").slice(0, 200)}`;
    await (await tg()).telegramApi("sendMessage", { chat_id: data.chat_id, text: `${body}\n\nOpen it: ${SITE}/max`, disable_web_page_preview: true });
  } catch (e) { console.error("[max] telegram alert failed", e); }
}
