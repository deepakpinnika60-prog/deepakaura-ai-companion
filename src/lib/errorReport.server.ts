// Server-side: log every error to aura_error_logs and alert the owner's Telegram bot.
// The same message is alerted at most once per 10 minutes so a loop can't flood the bot.
export type ErrorReport = {
  message: string;
  stack?: string;
  route?: string;
  email?: string;
  source?: string;
};

export async function reportError(d: ErrorReport): Promise<void> {
  try {
    const message = String(d.message || "Unknown error").slice(0, 500);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await supabaseAdmin
      .from("aura_error_logs")
      .select("id", { count: "exact", head: true })
      .eq("message", message)
      .gte("created_at", since);
    await supabaseAdmin.from("aura_error_logs").insert({
      message,
      stack: d.stack?.slice(0, 3000),
      route: d.route?.slice(0, 200),
      user_email: d.email?.slice(0, 200),
      source: (d.source ?? "client").slice(0, 30),
    });
    // Signed-out visitors (login page) and platform noise are logged but never alerted.
    const { isNoise, alertText } = await import("@/lib/errorExplain");
    if (count || !d.email || isNoise(message)) return;
    const { sendTelegram } = await import("@/lib/telegram.server");
    const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    await sendTelegram(alertText({ message, route: d.route, email: d.email, when }));
  } catch {
    /* reporting must never break the app */
  }
}
