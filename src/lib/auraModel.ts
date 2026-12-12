/**
 * AURA Model — training-ready core. External providers only generate tokens;
 * AURA owns the behaviour, which is learned from data (examples, preference
 * pairs, evals) instead of growing rule text. Not yet wired into chat: the
 * training method is chosen by the owner, then the trainer fills `policy`.
 */

export type Script = "telugu" | "tanglish" | "english" | "other";

/** One supervised example: how AURA should reply in a real conversation. */
export interface SftExample {
  id: string;
  messages: { role: "user" | "assistant"; content: string }[];
  ideal: string;
  tags: string[]; // e.g. casual, empathy, coding, research
}

/** One preference pair (DPO-style): the same prompt, a better and a worse reply. */
export interface PreferencePair {
  id: string;
  prompt: string;
  chosen: string;
  rejected: string;
  reason: string;
}

/** One eval case: a prompt plus checks a reply must pass. */
export interface EvalCase {
  id: string;
  prompt: string;
  expectScript?: Script;
  mustNot?: string[]; // phrases that must not appear
  maxChars?: number;
}

/** Learned behaviour the trainer produces; starts empty. */
export interface AuraPolicy {
  version: number;
  exemplars: SftExample[]; // retrieved per message, never all at once
  pairs: PreferencePair[];
}

export const EMPTY_POLICY: AuraPolicy = { version: 0, exemplars: [], pairs: [] };

/** Script of the latest user message, measured from characters, not word lists. */
export function detectScript(text: string): Script {
  const letters = [...text].filter(c => /\p{L}/u.test(c));
  if (!letters.length) return "other";
  const telugu = letters.filter(c => /[\u0C00-\u0C7F]/.test(c)).length / letters.length;
  if (telugu > 0.3) return "telugu";
  const latin = letters.filter(c => /[a-z]/i.test(c)).length / letters.length;
  if (latin < 0.7) return "other";
  // Roman Telugu shows Telugu vowel/consonant clusters English rarely uses.
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const romanTelugu = words.filter(w => /(aa|ee|oo|uu|ndi|nnu|chu|ttu|lu|ga|ra|nu|tha|dhi)$/.test(w) && w.length > 2).length;
  return words.length && romanTelugu / words.length >= 0.35 ? "tanglish" : "english";
}

/** Score a reply against an eval case; returns failed checks (empty = pass). */
export function scoreReply(c: EvalCase, reply: string): string[] {
  const fails: string[] = [];
  if (c.expectScript && detectScript(reply) !== c.expectScript) fails.push(`script ${detectScript(reply)} != ${c.expectScript}`);
  for (const p of c.mustNot ?? []) if (reply.toLowerCase().includes(p.toLowerCase())) fails.push(`contains "${p}"`);
  if (c.maxChars && reply.length > c.maxChars) fails.push(`length ${reply.length} > ${c.maxChars}`);
  return fails;
}

/** Pick the k exemplars most similar to the message (token overlap), so context isn't wasted. */
export function selectExemplars(policy: AuraPolicy, message: string, k = 2): SftExample[] {
  const tokens = new Set(message.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  if (!tokens.size) return [];
  return policy.exemplars
    .map(e => {
      const t = new Set((e.messages.at(-1)?.content ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
      let hit = 0; for (const w of t) if (tokens.has(w)) hit++;
      return { e, s: hit / Math.sqrt((t.size || 1) * tokens.size) };
    })
    .filter(x => x.s > 0.15).sort((a, b) => b.s - a.s).slice(0, k).map(x => x.e);
}
