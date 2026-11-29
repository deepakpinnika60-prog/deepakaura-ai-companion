import { createFileRoute } from "@tanstack/react-router";

const ok = () => Response.json({ ok: true });

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { telegramApi, telegramWebhookSecret } = await import("@/lib/telegram.server");
        const expected = await telegramWebhookSecret();
        const got = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!expected || got.length !== expected.length || got !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const update = await request.json().catch(() => null);
        // Chat messages: MAX alert linking (/start <code>, /stop).
        const msg = update?.message;
        if (msg?.chat?.id && typeof msg.text === "string") {
          const { handleAlertMessage } = await import("@/lib/maxAlerts.server");
          const reply = await handleAlertMessage(String(msg.chat.id), msg.text);
          if (reply) await telegramApi("sendMessage", { chat_id: msg.chat.id, text: reply });
          return ok();
        }
        const cq = update?.callback_query;
        if (!cq) return ok();

        const admin = String(process.env.TELEGRAM_CHAT_ID ?? "");
        if (!admin || String(cq.from?.id) !== admin) {
          await telegramApi("answerCallbackQuery", { callback_query_id: cq.id, text: "⛔ Admin only." });
          return ok();
        }

        const m = /^pay:(approve|reject):([0-9a-f-]{36})$/i.exec(String(cq.data ?? ""));
        if (!m) return ok();
        const [, action, id] = m;

        const approveTap = action === "approve";
        // Start the acknowledgement immediately; read the request while Telegram responds.
        // Await both within this request so Workers never lose unfinished work.
        const acknowledgement = telegramApi("answerCallbackQuery", { callback_query_id: cq.id, text: approveTap ? "✅ Approving…" : "❌ Rejecting…" });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const [, { data: r }] = await Promise.all([
          acknowledgement,
          supabaseAdmin.from("aura_payment_requests").select("*").eq("id", id).maybeSingle(),
        ]);
        if (!r || r.status !== "pending") {
          await telegramApi("sendMessage", { chat_id: cq.message?.chat?.id, text: `Already ${r?.status ?? "missing"}.` });
          return ok();
        }

        const now = new Date();
        const approve = action === "approve";
        const original = String(cq.message?.text ?? "").split("\n\n👉")[0];
        // Show progress now, not after subscription writes. Never claim success early.
        const [, payment, subscription] = await Promise.all([
          telegramApi("editMessageText", {
            chat_id: cq.message?.chat?.id,
            message_id: cq.message?.message_id,
            text: `${original}\n\n⏳ ${approve ? "Approving…" : "Rejecting…"}`.slice(0, 4000),
            reply_markup: { inline_keyboard: [] },
          }),
          supabaseAdmin.from("aura_payment_requests")
            .update({ status: approve ? "approved" : "rejected", reviewed_at: now.toISOString() })
            .eq("id", id).eq("status", "pending"),
          approve
            ? supabaseAdmin.from("aura_subscriptions").select("current_period_end")
              .eq("user_id", r.user_id).eq("plan", r.plan).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);
        if (payment.error || subscription.error) {
          return new Response("Payment processing failed", { status: 500 });
        }

        if (approve) {
          const sub = subscription.data;
          const base = Math.max(Date.now(), sub ? new Date(sub.current_period_end).getTime() : 0);
          const { error } = await supabaseAdmin.from("aura_subscriptions").upsert(
            { user_id: r.user_id, plan: r.plan, status: "active", current_period_end: new Date(base + 30 * 864e5).toISOString() },
            { onConflict: "user_id,plan" },
          );
          if (error) return new Response("Subscription processing failed", { status: 500 });
        }

        const time = now.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
        await telegramApi("editMessageText", {
          chat_id: cq.message?.chat?.id,
          message_id: cq.message?.message_id,
          text: `${original}\n\n${approve ? `✅ Approved by Admin at ${time} IST` : "❌ Rejected by Admin"}`.slice(0, 4000),
          reply_markup: { inline_keyboard: [] },
        });
        return ok();
      },
    },
  },
});
