/**
 * AURA learning-data foundation. Explicit user ratings become *candidate* examples;
 * nothing trains automatically. Approved examples export as SFT records and
 * preference (DPO) pairs for a future, separately evaluated model version.
 * Runtime refinement is not fine-tuning, and no provider weights are changed here.
 */
const SECRETS: Array<[RegExp, string]> = [
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]"],
  [/\b(?:sk|pk|rk|ghp|gho|xox[abp]|AIza)[-_A-Za-z0-9]{12,}\b/g, "[secret]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, "[secret]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[number]"],
  [/\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, "[id]"],
  [/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[id]"],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, "[bank]"],
  [/(?:\+?\d{1,3}[ -]?)?\b[6-9]\d{4}[ -]?\d{5}\b/g, "[phone]"],
  [/\b(otp|pin|password|passcode|cvv)\b(\W{0,3})\S+/gi, "$1$2[hidden]"],
  [/\b[\w.-]+@(okaxis|oksbi|okhdfcbank|okicici|ybl|paytm|upi|ibl|axl)\b/gi, "[upi]"],
  [/([?&](?:token|key|code|sig|signature|auth|access_token)=)[^&\s]+/gi, "$1[hidden]"],
];

export function redactForTraining(text: string): string {
  return SECRETS.reduce((out, [re, rep]) => out.replace(re, rep), text.normalize("NFKC")).trim();
}

export type LearningCandidate = { prompt: string; answer: string };

/** Only real conversational turns qualify; private documents and machine prompts never do. */
export function eligibleExample(c: LearningCandidate): boolean {
  const p = c.prompt.trim(), a = c.answer.trim();
  if (p.length < 2 || a.length < 2 || p.length > 8000 || a.length > 24000) return false;
  if (/DOCUMENT INTELLIGENCE MODE|RETRIEVED KNOWLEDGE|CLIENT-SUPPLIED DOCUMENT|```aura-ui/.test(p + a)) return false;
  return true;
}

/** Only examples collected under a consent that is still active may be exported for training. */
export function consentedRows<T extends { consent_id?: string | null }>(rows: T[], activeConsentIds: Iterable<string>): T[] {
  const active = new Set(activeConsentIds);
  return rows.filter(row => typeof row.consent_id === "string" && active.has(row.consent_id));
}

export type LearningRow = { prompt: string; answer: string; rating: "up" | "down"; status: string; provider?: string | null; model?: string | null };
export type SftRecord = { messages: Array<{ role: "user" | "assistant"; content: string }> };
export type PreferenceRecord = { prompt: string; chosen: string; rejected: string };

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Versioned dataset from approved rows only; held-out split is deterministic by prompt hash. */
export function buildTrainingDataset(rows: LearningRow[], version: string, heldOutPercent = 10) {
  if (!Number.isInteger(heldOutPercent) || heldOutPercent < 0 || heldOutPercent > 100) throw new Error("Invalid held-out percentage.");
  // Defense in depth: reviewed rows may have been edited or inserted outside the collector.
  const approved = rows.filter(r => r.status === "approved").map(r => ({ ...r, prompt: redactForTraining(r.prompt), answer: redactForTraining(r.answer) })).filter(eligibleExample);
  const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
  const heldOut = (p: string) => hash(norm(p)) % 100 < heldOutPercent;
  const sft = (list: LearningRow[]): SftRecord[] => list.filter(r => r.rating === "up").map(r => ({ messages: [{ role: "user", content: r.prompt }, { role: "assistant", content: r.answer }] }));
  const byPrompt = new Map<string, LearningRow[]>();
  for (const r of approved) byPrompt.set(norm(r.prompt), [...(byPrompt.get(norm(r.prompt)) ?? []), r]);
  const pairs: PreferenceRecord[] = [];
  for (const group of byPrompt.values()) {
    const ups = group.filter(r => r.rating === "up"), downs = group.filter(r => r.rating === "down");
    for (const up of ups) for (const down of downs) if (norm(up.answer) !== norm(down.answer)) pairs.push({ prompt: up.prompt, chosen: up.answer, rejected: down.answer });
  }
  const train = approved.filter(r => !heldOut(r.prompt)), test = approved.filter(r => heldOut(r.prompt));
  return { version, counts: { approved: approved.length, sftTrain: sft(train).length, sftHeldOut: sft(test).length, preferencePairs: pairs.filter(p => !heldOut(p.prompt)).length, preferencePairsHeldOut: pairs.filter(p => heldOut(p.prompt)).length }, sftTrain: sft(train), sftHeldOut: sft(test), preferencePairs: pairs.filter(p => !heldOut(p.prompt)), preferencePairsHeldOut: pairs.filter(p => heldOut(p.prompt)) };
}
