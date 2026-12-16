/**
 * AURA Deliberation Engine (test-time compute over hosted models):
 *   budget -> N independent candidates (diverse solution strategies, parallel)
 *   -> self-consistency vote -> per-step process verification -> selection
 *   -> backtrack-and-repair from the first failing step (max 1 round).
 * Providers are only token engines; every decision is made by auraDeliberation.ts rules.
 */
import type { FleetMsg, Task } from "@/lib/auraFleet.server";
import { allocateCompute, parseStepVerdicts, scoreSteps, selectCandidate, splitSteps, voteConsensus, type Selection, type Vote } from "./auraDeliberation";
import { withAbort } from "./auraAsync";

const STRATEGIES = [
  "Solve directly with careful step-by-step reasoning.",
  "Solve by a different method than the obvious one (work backwards, use cases, or an equation), then check the result against the question's constraints.",
  "First list every given fact and constraint explicitly, then derive the answer, then sanity-check with an estimate.",
];

export type DeliberationResult = {
  answer: string;
  outcome: Selection["outcome"] | "repaired";
  candidates: number;
  vote: Vote;
  processScore: number;
  stepChecked: boolean;
};

type Stream = (o: { messages: FleetMsg[]; maxTokens: number; signal: AbortSignal; task?: Task; tier?: "lite" | "ultra"; thinking?: boolean; level?: number }) => AsyncGenerator<string>;

const collect = async (gen: AsyncGenerator<string>, signal: AbortSignal) => {
  let s = "";
  await withAbort((async () => { for await (const t of gen) s += t; })(), signal);
  return s.trim();
};

export async function deliberate(opts: {
  question: string;
  messages: FleetMsg[];
  task: Task;
  tier?: "lite" | "ultra";
  maxTokens: number;
  signal: AbortSignal;
  onStatus?: (text: string) => void;
  stream?: Stream;
  /** Started by the turn plan rather than the user's Think switch: two paths, and steps are re-checked only when the paths disagree. */
  auto?: boolean;
  /** Reasoning level of the turn, so every path uses the stronger models. */
  level?: number;
}): Promise<DeliberationResult> {
  const stream: Stream = opts.stream ?? (await import("@/lib/auraFleet.server")).fleetStream;
  const allocated = allocateCompute(opts.question, { thinking: true, task: opts.task === "telugu" ? "general" : opts.task });
  const budget = opts.auto ? { ...allocated, candidates: 2 as const, stepCheck: true } : allocated;
  const level = opts.level ? { level: opts.level } : {};
  const final = "End with the final answer in bold on its own line.";
  opts.onStatus?.(budget.candidates > 1 ? `Exploring ${budget.candidates} independent solution paths…` : "Reasoning…");

  const runs = await Promise.allSettled(STRATEGIES.slice(0, budget.candidates).map(strategy =>
    collect(stream({ messages: [{ role: "system", content: `SOLUTION STRATEGY: ${strategy} ${final}` }, ...opts.messages], maxTokens: opts.maxTokens, signal: opts.signal, task: opts.task, tier: opts.tier, thinking: true, ...level }), opts.signal)));
  opts.signal.throwIfAborted();
  const candidates = runs.flatMap(r => r.status === "fulfilled" && r.value ? [r.value] : []);
  if (!candidates.length) throw new Error("No reasoning path finished. Please retry.");

  const vote = voteConsensus(candidates);
  const needCheck = (i: number) => budget.stepCheck && (opts.auto ? vote.agreement <= 0.5 : candidates.length === 1 || vote.agreement <= 0.5 || vote.winners.includes(i));
  opts.onStatus?.("Verifying each reasoning step…");
  const verdicts = await Promise.all(candidates.map(async (c, i) => {
    if (!needCheck(i)) return { score: 0, checked: false, firstFailure: null };
    const steps = splitSteps(c);
    const text = await collect(stream({
      messages: [
        { role: "system", content: 'You are a process verifier. Check EACH numbered step independently for arithmetic, logic and faithfulness to the question. Reply ONLY JSON: {"steps":[{"index":1,"ok":true,"reason":""}]}' },
        { role: "user", content: `QUESTION:\n${opts.question}\n\nSTEPS:\n${steps.map((s, k) => `${k + 1}. ${s}`).join("\n")}` },
      ], maxTokens: 1200, signal: opts.signal, task: "reasoning", tier: opts.tier,
    }), opts.signal).catch(() => "");
    return scoreSteps(parseStepVerdicts(text));
  }));
  opts.signal.throwIfAborted();

  const pick = selectCandidate(vote, verdicts);
  const chosen = candidates[pick.index] ?? candidates[0] ?? "";
  const v = verdicts[pick.index] ?? { score: 0, checked: false, firstFailure: null };
  const base = { candidates: candidates.length, vote, processScore: v.score, stepChecked: v.checked };
  if (pick.outcome !== "needs-repair") return { answer: chosen, outcome: pick.outcome, ...base };

  opts.onStatus?.("Backtracking from the failed step…");
  const failure = v.firstFailure ? `Step ${v.firstFailure.index} failed verification: ${v.firstFailure.reason}` : "Independent solution paths disagreed on the final answer.";
  const others = candidates.filter((_, i) => i !== pick.index).map((c, i) => `ALTERNATIVE ${i + 1}:\n${c.slice(0, 3000)}`).join("\n\n");
  const repaired = await collect(stream({
    messages: [
      { role: "system", content: `Keep the verified steps before the failure, redo the reasoning from the failed point, and give the complete corrected answer in the user's language. Never mention this review. ${final}` },
      ...opts.messages,
      { role: "assistant", content: chosen },
      { role: "user", content: `${failure}${others ? `\n\n${others}` : ""}\n\nRewrite the full corrected answer.` },
    ], maxTokens: opts.maxTokens, signal: opts.signal, task: opts.task, tier: opts.tier, thinking: true, ...level,
  }), opts.signal).catch(() => "");
  opts.signal.throwIfAborted();
  if (!repaired) return { answer: chosen, outcome: "needs-repair", ...base };
  return { answer: repaired, outcome: "repaired", ...base };
}
