import { splitHandoffs } from "@/lib/maxEmployees";

/** Emails one person may send from MAX approval cards per day through AURA's own address. */
export const MAX_MAIL_PER_DAY = 30;

/** MAX may only email an address the finished task itself proposed — the approval card can't be repurposed to mail anyone. */
export function mailAllowed(result: string | null | undefined, to: string): boolean {
  const want = to.trim().toLowerCase();
  return !!want && splitHandoffs(result ?? "").actions.some((a) => a.kind === "email" && a.to.trim().toLowerCase() === want);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain, AURA-branded HTML for an approved email; the text is escaped so nothing in it can run. */
export function mailHtml(body: string, sender: string): string {
  const paras = body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#1c1c1e;font-size:15px;line-height:1.55">${paras}<p style="margin:28px 0 0;font-size:12px;color:#888">Sent by ${esc(sender)} with AURA MAX · reply to this email to reach them.</p></div>`;
}

/** Autopilot is a line the user switched on in the employee setup: "Autopilot: on". */
export const autopilotOn = (goal: string) => /\bAutopilot:\s*on\b/i.test(goal.split(/\bTask:/i)[0] ?? "");

/** Emails Autopilot may send without a tap: only to addresses the user typed in the task themselves (never ones found on websites). */
export function autopilotTargets(goal: string, result: string | null | undefined): { to: string; subject: string; body: string }[] {
  const typed = new Set((goal.match(/[^\s@|<>(),;:"']+@[^\s@|<>(),;:"']+\.[a-z]{2,}/gi) ?? []).map((a) => a.toLowerCase()));
  const seen = new Set<string>();
  const out: { to: string; subject: string; body: string }[] = [];
  for (const a of splitHandoffs(result ?? "").actions) {
    if (a.kind !== "email") continue;
    const to = a.to.trim().toLowerCase();
    if (!typed.has(to) || seen.has(to) || !a.body.trim()) continue;
    seen.add(to); out.push({ to, subject: a.subject, body: a.body });
  }
  return out;
}
