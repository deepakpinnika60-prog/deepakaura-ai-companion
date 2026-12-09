// Server-side: every error is logged to aura_error_logs and grouped into one aura_bug_issues row
// (bug detector). Telegram alerts go out for new issues, issues that came back after being
// resolved, and high/critical issues at most every 30 minutes — never one alert per occurrence.
import type { Severity } from "@/lib/appSettings";
import { redactDiagnostic } from "./auraDiagnostics";

export type ErrorReport = {
  message: string;
  stack?: string;
  route?: string;
  email?: string;
  source?: string;
  /** Set by health checks and voice-quality signals, which know their own severity. */
  severity?: Severity;
};

export type RecordResult = { id: string; is_new: boolean; regressed: boolean; alert: boolean; occurrences: number; severity: Severity; status: string };

export async function reportError(d: ErrorReport): Promise<RecordResult | null> {
  try {
    d = { ...d, message: redactDiagnostic(String(d.message || "Unknown error")), ...(d.stack ? { stack: redactDiagnostic(d.stack) } : {}), ...(d.route ? { route: redactDiagnostic(d.route).split("?")[0] ?? "" } : {}) };
    const message = String(d.message || "Unknown error").slice(0, 500);
    const { classifyError } = await import("@/lib/bugDetector");
    const c = classifyError({ message, source: d.source, route: d.route, severity: d.severity });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("aura_error_logs").insert({
      message,
      stack: d.stack?.slice(0, 3000),
      route: d.route?.slice(0, 200),
      user_email: d.email?.slice(0, 200),
      source: (d.source ?? "client").slice(0, 30),
      fingerprint: c.fingerprint,
    });
    if (c.expected) return null;
    const { data, error } = await supabaseAdmin.rpc("record_bug_issue", {
      _fingerprint: c.fingerprint, _title: c.title, _category: c.category, _severity: c.severity,
      _source: (d.source ?? "client").slice(0, 30), _route: d.route?.slice(0, 200) ?? "", _message: message,
      _stack: d.stack?.slice(0, 3000) ?? "", _user: d.email?.slice(0, 200) ?? "", _alert_gap_minutes: 30,
    });
    if (error || !data) return null;
    const r = data as unknown as RecordResult;
    if (r.alert) await alertOwner(r, c.title, d);
    return r;
  } catch {
    /* reporting must never break the app */
    return null;
  }
}

async function alertOwner(r: RecordResult, title: string, d: ErrorReport) {
  const { getAppSettings } = await import("@/lib/appSettings.server");
  const { meetsSeverity } = await import("@/lib/appSettings");
  const s = await getAppSettings();
  if (!s.telegram_alerts || !meetsSeverity(r.severity, s.alert_min_severity)) return;
  const { alertText } = await import("@/lib/errorExplain");
  const { sendTelegram } = await import("@/lib/telegram.server");
  const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const head = r.regressed ? "♻️ Came back after you marked it fixed" : r.is_new ? "🆕 New issue" : `🔁 Still happening (${r.occurrences}×)`;
  const body = d.source === "health" || d.source === "voice-quality"
    ? [`⚠️ ${title}`, `🕒 ${when}`].join("\n")
    : alertText({ message: d.message, route: d.route, email: d.email, when });
  await sendTelegram(`${head} · ${r.severity.toUpperCase()}\n${body}\n\nOpen Admin → Bug Detector for details and AI diagnosis.`);
}
