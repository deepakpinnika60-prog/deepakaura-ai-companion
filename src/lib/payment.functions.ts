import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const submitPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ plan: z.string().min(1).max(40), amount: z.number().int().positive(), utr: z.string().regex(/^\d{12}$/) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const email = (context.claims as { email?: string }).email ?? null;
    const { data: row, error } = await context.supabase.from("aura_payment_requests").insert({
      user_id: context.userId, email, plan: data.plan, amount: data.amount, utr_number: data.utr,
    }).select("id").single();
    if (error || !row) return { ok: false, code: error?.code ?? "error", id: null };
    try {
      const { sendTelegram } = await import("./telegram.server");
      const time = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
      await sendTelegram(
        `💰 New AURA Subscription Request!\n━━━━━━━━━━━━━━━━\n👤 User: ${email ?? "unknown"}\n📦 Plan: ${data.plan}\n💳 Amount: ₹${data.amount}\n🔢 UTR: ${data.utr}\n🕒 Time: ${time} IST\n\n👉 Verify & approve: https://auramax.space/admin`,
        [[
          { text: "✅ Approve", callback_data: `pay:approve:${row.id}` },
          { text: "❌ Reject", callback_data: `pay:reject:${row.id}` },
        ]],
      );
    } catch { /* never block the user's request */ }
    return { ok: true, code: "", id: row.id as string };
  });
