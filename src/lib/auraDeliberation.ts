/**
 * AURA Deliberation core (pure, provider-free):
 *  - allocateCompute: test-time compute budget from measurable question structure.
 *  - finalAnswerKey / voteConsensus: self-consistency voting over independent candidates.
 *  - parseStepVerdicts / scoreSteps: process-level (per-step) verification results.
 * No model calls here so every rule is unit-testable.
 */
import { z } from "zod";

export type ComputeBudget = { candidates: 1 | 2 | 3; stepCheck: boolean; reason: string };

/** Structural complexity signals (language-neutral: digits, operators, constraints, length). */
export function complexitySignals(question: string) {
  const q = question.normalize("NFKC");
  const numbers = (q.match(/\d+(?:[.,]\d+)?/g) ?? []).length;
  const operators = (q.match(/[-+*/^×÷%=<>]/g) ?? []).length;
  const clauses = q.split(/[.?!;\n,]|\b(?:and|but|if|then|unless|except|given|while)\b/i).filter(s => s.trim().length > 3).length;
  const words = q.trim().split(/\s+/).filter(Boolean).length;
  return { numbers, operators, clauses, words };
}

/**
 * More independent samples only where they can change the outcome (multi-step,
 * quantitative or heavily constrained problems); trivial asks keep one pass.
 */
export function allocateCompute(question: string, opts: { thinking: boolean; task: string }): ComputeBudget {
  if (!opts.thinking || !["reasoning", "general", "data"].includes(opts.task)) return { candidates: 1, stepCheck: false, reason: "single-pass task" };
  const s = complexitySignals(question);
  const score = Math.min(s.numbers, 6) + Math.min(s.operators, 6) + Math.min(s.clauses, 8) / 2 + (s.words > 60 ? 2 : s.words > 25 ? 1 : 0);
  if (score >= 6) return { candidates: 3, stepCheck: true, reason: `high complexity (${score.toFixed(1)})` };
  if (score >= 3) return { candidates: 2, stepCheck: true, reason: `medium complexity (${score.toFixed(1)})` };
  return { candidates: 1, stepCheck: true, reason: `low complexity (${score.toFixed(1)})` };
}

/** Canonical final answer: bold final line, "Answer:" line, else last number. Null when none is stated. */
export function finalAnswerKey(answer: string): string | null {
  const body = answer.replace(/```[\s\S]*?```/g, "");
  const bolds = [...body.matchAll(/\*\*([^*\n]{1,160})\*\*/g)].map(m => m[1] ?? "");
  const tagged = body.match(/(?:final answer|answer|సమాధానం|jawab|उत्तर)\s*[:：]\s*([^\n]{1,160})/i)?.[1];
  const raw = tagged ?? bolds.at(-1) ?? null;
  const num = (s: string) => s.match(/-?\d[\d,]*(?:\.\d+)?/g)?.at(-1)?.replace(/,/g, "");
  if (raw) {
    const n = num(raw);
    if (n !== undefined) return String(Number(n));
    const t = raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return t || null;
  }
  const n = num(body);
  return n !== undefined ? String(Number(n)) : null;
}

export type Vote = { key: string | null; support: number; total: number; agreement: number; winners: number[] };

/** Majority vote; ties and unstated answers produce agreement below a majority. */
export function voteConsensus(candidates: string[]): Vote {
  const keys = candidates.map(finalAnswerKey);
  const counts = new Map<string, number[]>();
  keys.forEach((k, i) => { if (k) counts.set(k, [...(counts.get(k) ?? []), i]); });
  let best: [string, number[]] | null = null;
  for (const entry of counts) if (!best || entry[1].length > best[1].length) best = entry;
  const tied = best ? [...counts.values()].filter(v => v.length === best[1].length).length > 1 : false;
  const total = candidates.length;
  if (!best || tied) return { key: null, support: best?.[1].length ?? 0, total, agreement: 0, winners: [] };
  return { key: best[0], support: best[1].length, total, agreement: best[1].length / total, winners: best[1] };
}

export const StepVerdicts = z.object({
  steps: z.array(z.object({ index: z.number().int().min(1), ok: z.boolean(), reason: z.string().max(400).default("") })).max(40),
});
export type StepVerdict = z.infer<typeof StepVerdicts>["steps"][number];

/** Strict parse of a verifier's JSON; anything malformed is "unavailable", never a pass. */
export function parseStepVerdicts(text: string): StepVerdict[] | null {
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = StepVerdicts.safeParse(JSON.parse(json));
    if (!parsed.success || parsed.data.steps.length === 0) return null;
    return parsed.data.steps;
  } catch { return null; }
}

/** Process score: fraction of verified steps; first failure is where backtracking resumes. */
export function scoreSteps(steps: StepVerdict[] | null): { score: number; firstFailure: StepVerdict | null; checked: boolean } {
  if (!steps) return { score: 0, firstFailure: null, checked: false };
  const sorted = [...steps].sort((a, b) => a.index - b.index);
  const ok = sorted.filter(s => s.ok).length;
  return { score: ok / sorted.length, firstFailure: sorted.find(s => !s.ok) ?? null, checked: true };
}

/** Numbered reasoning steps of a candidate (for process verification and backtracking). */
export function splitSteps(answer: string): string[] {
  const lines = answer.split("\n").map(l => l.trim()).filter(Boolean);
  const steps = lines.filter(l => /^(\d+[.)]|step\s*\d+|[-*•])\s+/i.test(l));
  return (steps.length >= 2 ? steps : answer.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)).slice(0, 30);
}

export type Selection = { index: number; outcome: "consensus" | "process-verified" | "needs-repair" | "single" };

/**
 * Selection rule: consensus winners ranked by process score; without consensus the
 * best fully verified candidate; otherwise the best-scoring one must be repaired.
 */
export function selectCandidate(vote: Vote, scores: { score: number; checked: boolean }[]): Selection {
  if (scores.length === 1) return { index: 0, outcome: (scores[0]?.checked && (scores[0]?.score ?? 0) < 1) ? "needs-repair" : "single" };
  const rank = (ids: number[]) => ids.reduce((b, i) => ((scores[i]?.score ?? -1) > (scores[b]?.score ?? -1) ? i : b), ids[0] ?? 0);
  if (vote.agreement > 0.5) {
    const i = rank(vote.winners);
    return { index: i, outcome: scores[i]?.checked && (scores[i]?.score ?? 0) < 1 ? "needs-repair" : "consensus" };
  }
  const all = scores.map((_, i) => i);
  const i = rank(all);
  return { index: i, outcome: scores[i]?.checked && scores[i]?.score === 1 ? "process-verified" : "needs-repair" };
}
