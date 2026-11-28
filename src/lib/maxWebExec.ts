/** Pure rules for MAX's own website work (kept browser-safe so they can be tested). */
import { needsApproval, isSecretField, type OpAction, type OpPage } from "@/lib/operatorCore";

export type WebVerdict = "ok" | "stop-approval" | "stop-secret" | "bad";

/** Decides if MAX may perform this action by itself. Final submit/pay/book and password/OTP always stop. */
export function judgeAction(a: OpAction, page: Pick<OpPage, "els"> | null): WebVerdict {
  const el = (i?: number) => page?.els.find((e) => e.i === i);
  if (a.action === "click" || a.action === "tap") return a.action === "click" && needsApproval(el(a.index)) ? "stop-approval" : "ok";
  if (a.action === "type" || a.action === "select") return isSecretField(el(a.index)) ? "stop-secret" : (a.enter && needsApproval(el(a.index)) ? "stop-approval" : "ok");
  if (a.action === "fill") return (a.fields ?? []).some((f) => isSecretField(el(f.index))) ? "stop-secret" : "ok";
  if (["open", "scroll", "back", "note", "done", "search"].includes(a.action)) return "ok";
  return "bad";
}

/** Proof the page shows the work landed (confirmation words or a reference number). */
export function proofOf(text: string): string | null {
  const ref = text.match(/(reference|order|ticket|request|confirmation|application)\s*(no\.?|number|id|#)?\s*[:#]?\s*([A-Z0-9-]{4,})/i);
  if (ref) return ref[0].slice(0, 120);
  const m = text.match(/thank you|submitted|confirmed|successfully|received/i);
  return m ? m[0] : null;
}
