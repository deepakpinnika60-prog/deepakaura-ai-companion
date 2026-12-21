/**
 * Web Operator "brain": a model ladder for the planner and composer.
 *
 * Long web tasks make 20–30 model calls in a few minutes. Free tiers throttle per MODEL
 * (Groq tokens-per-minute, Gemini "high demand" 503s), so failing over between whole
 * providers wastes the other models on the same key. This ladder tries every fast model
 * the owner's own keys can use, remembers which ones are cooling down (from Retry-After /
 * "try again in Ns"), skips them instantly, and waits briefly only when all are busy.
 * Never uses the Lovable AI Gateway.
 */

import { completionState } from "./auraCompletion";
import { InferenceContractError } from "./auraInference";
import { withAbort } from "./auraAsync";

type Rung = { id: string; url: string; key: () => string | undefined; model: string; extra?: Record<string, unknown> };
type BrainOptions = { maxWaitMs?: number; signal?: { cancelled: boolean }; abortSignal?: AbortSignal; maxTokens?: number; budgetMs?: number };

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GROQ = "https://api.groq.com/openai/v1/chat/completions";
const gem = (model: string, extra?: Record<string, unknown>): Rung => ({ id: `gemini/${model}`, url: GEMINI, key: () => process.env.GEMINI_API_KEY, model, extra });
const grq = (model: string, extra?: Record<string, unknown>): Rung => ({ id: `groq/${model}`, url: GROQ, key: () => process.env.GROQ_API_KEY, model, extra });

/**
 * Planner: each rung has its own rate-limit bucket. High-daily-quota models first — a single big
 * task makes ~25 planner calls, and the strongest free Gemini model allows only ~20 a day.
 */
const PLAN_LADDER: Rung[] = [
  grq("openai/gpt-oss-120b", { reasoning_effort: "medium" }), // main brain: a little thinking avoids flailing
  gem("gemini-flash-lite-latest", { reasoning_effort: "low" }),
  grq("qwen/qwen3.8-27b", { reasoning_format: "hidden" }),
  gem("gemini-3.5-flash-lite", { reasoning_effort: "low" }),
  grq("openai/gpt-oss-20b", { reasoning_effort: "low" }),
  gem("gemini-3.1-flash-lite", { reasoning_effort: "low" }),
  gem("gemini-3.5-flash", { reasoning_effort: "low" }),
];
/** Composer: one call per task, so the strongest (low daily quota) model goes first. */
const COMPOSE_LADDER: Rung[] = [
  gem("gemini-3.5-flash", { reasoning_effort: "medium" }),
  grq("openai/gpt-oss-120b", { reasoning_effort: "medium" }),
  gem("gemini-3-flash-preview", { reasoning_effort: "low" }),
  grq("qwen/qwen3.8-27b", { reasoning_format: "hidden" }),
  gem("gemini-flash-lite-latest"),
  grq("openai/gpt-oss-20b"),
];

/** Coding credential: its own key, its own ladder — never the chat or Groq key. */
const CODER_UNAVAILABLE = "AURA coding agent is unavailable. Please retry; the chatbot key was not used.";
const cod = (model: string, extra?: Record<string, unknown>): Rung => ({ id: `gemini-coder/${model}`, url: GEMINI, key: () => process.env.GEMINI_CODER_API_KEY, model, extra });
const CODER_LADDER: Rung[] = [
  cod("gemini-3-flash-preview", { reasoning_effort: "low" }),
  cod("gemini-3.5-flash", { reasoning_effort: "low" }),
  cod("gemini-flash-lite-latest"),
];

/** model id → time (ms) until which it is cooling down. Per Worker isolate, best effort. */
const coolUntil = new Map<string, number>();
export function resetOperatorCooldowns() { coolUntil.clear(); }

/** Reads how long a throttled model asked us to wait. Exported for tests. */
export function cooldownMs(status: number, retryAfter: string | null, body: string): number {
  const DAY = 24 * 3600_000; // daily free-tier quotas ask us to wait hours — honour that
  const ra = Number(retryAfter);
  if (Number.isFinite(ra) && ra > 0) return Math.min(ra * 1000, DAY);
  const delay = body.match(/"retryDelay"\s*:\s*"([\d.]+)s"/);
  if (delay) return Math.min(Number(delay[1]) * 1000 + 500, DAY);
  const inS = body.match(/(?:try again|retry) in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i);
  if (inS) return Math.min(((Number(inS[1] ?? 0) * 60 + Number(inS[2] ?? 0)) * 60 + Number(inS[3])) * 1000 + 500, DAY);
  // A reply that broke JSON mode / tried a tool is a one-off bad answer, not a dead model.
  if (status === 400 && /generate json|json_validate|called a tool|tool_use_failed/i.test(body)) return 3000;
  if (status === 404 || status === 401 || status === 403) return 60 * 60_000; // gone / not allowed
  if (status === 400) return 60_000;
  if (status === 429) return 30_000;
  return 20_000; // 5xx / overloaded / timeout
}

/** Strips reasoning a model might print before its answer. */
export const stripThinking = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*<\/think>/i, "").trim();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callRung(r: Rung, system: string, user: string, json: boolean, timeoutMs: number, maxTokens: number | undefined, external: AbortSignal): Promise<string> {
  external.throwIfAborted();
  const key = r.key();
  if (!key) throw Object.assign(new Error("no key"), { cool: 24 * 3600_000 });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const signal = AbortSignal.any([external, ctl.signal]);
  try {
    const res = await withAbort(fetch(r.url, {
      method: "POST", signal, redirect: "manual",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: r.model, max_tokens: maxTokens ?? (json ? 900 : 1800),
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        ...(json ? { response_format: { type: "json_object" } } : {}), ...r.extra,
      }),
    }), signal);
    if (!res.ok) {
      const body = (await res.text()).slice(0, 600);
      throw Object.assign(new Error(`${res.status} ${body.slice(0, 120)}`), { cool: cooldownMs(res.status, res.headers.get("retry-after"), body) });
    }
    const p = (await withAbort(res.json(), signal)) as { choices?: { message?: { content?: string } }[] };
    if (completionState(p) === "truncated") throw new InferenceContractError("truncated", "The agent's answer was cut off; it is not complete.");
    const out = stripThinking(String(p.choices?.[0]?.message?.content ?? ""));
    if (!out) throw Object.assign(new Error("empty reply"), { cool: 10_000 });
    return out;
  } catch (e) {
    external.throwIfAborted();
    if (ctl.signal.aborted) throw Object.assign(new Error(`timeout ${timeoutMs}ms`), { cool: 30_000 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One completion from the first ready rung. When every rung is cooling down it waits for
 * the soonest one (up to `maxWaitMs`) instead of failing the whole web task.
 */
async function runLadder(
  ladder: Rung[],
  system: string,
  user: string,
  json: boolean,
  timeoutMs: number,
  opts: BrainOptions & { abortSignal: AbortSignal },
): Promise<string | null> {
  let waited = 0;
  const maxWait = opts.maxWaitMs ?? 30_000;
  for (let round = 0; round < 3; round++) {
    for (const r of ladder) {
      if (opts.signal?.cancelled) throw new Error("cancelled");
      opts.abortSignal.throwIfAborted();
      if (!r.key()) continue;
      if ((coolUntil.get(r.id) ?? 0) > Date.now()) continue;
      try {
        const out = await callRung(r, system, user, json, timeoutMs, opts.maxTokens, opts.abortSignal);
        coolUntil.delete(r.id);
        return out;
      } catch (e) {
        opts.abortSignal.throwIfAborted();
        if (opts.signal?.cancelled) throw new Error("cancelled");
        if (e instanceof InferenceContractError && (e.code === "refusal" || e.code === "truncated")) throw e;
        const cool = Number((e as { cool?: number }).cool ?? 20_000);
        coolUntil.set(r.id, Date.now() + cool);
        console.warn(`[operator-brain] ${r.id} busy (${e instanceof Error ? e.message.slice(0, 90) : "error"}); cooling ${Math.round(cool / 1000)}s`);
      }
    }
    const soonest = Math.min(...ladder.map((r) => coolUntil.get(r.id) ?? 0)) - Date.now();
    if (soonest > 0 && soonest < 3600_000 && waited + soonest <= maxWait) { waited += soonest; await withAbort(sleep(soonest), opts.abortSignal); continue; }
    break;
  }
  return null;
}

export async function operatorLLM(kind: "plan" | "compose", system: string, user: string, opts: BrainOptions = {}): Promise<string> {
  if (opts.signal?.cancelled) throw new Error("cancelled");
  const abortSignal = opts.abortSignal ? AbortSignal.any([opts.abortSignal, AbortSignal.timeout(opts.budgetMs ?? 60_000)]) : AbortSignal.timeout(opts.budgetMs ?? 60_000);
  abortSignal.throwIfAborted();
  const ladder = kind === "plan" ? PLAN_LADDER : COMPOSE_LADDER;
  const timeoutMs = kind === "plan" ? 20_000 : 40_000;
  const out = await runLadder(ladder, system, user, kind === "plan", timeoutMs, { ...opts, abortSignal });
  if (out !== null) return out;
  // Last resort: the shared OmniRoute chain (other providers the owner may add later).
  const { routeChatCompletion } = await import("@/lib/omniroute/router.server");
  abortSignal.throwIfAborted();
  if (opts.signal?.cancelled) throw new Error("cancelled");
  const r = await routeChatCompletion({ signal: abortSignal, tier: kind === "plan" ? "utility" : "text", routeKey: `operator-${kind}`, messages: [{ role: "system", content: system }, { role: "user", content: user }], timeoutMs });
  if (r.truncated) throw new InferenceContractError("truncated", "The agent's answer was cut off; it is not complete.");
  return stripThinking(r.content);
}

/**
 * Code writing runs on the dedicated coding credential ONLY. The chat key, the Groq key
 * and the OmniRoute chain are never spent on code — if the coding credential is missing or
 * every coder model is cooling down, the step fails with that reason instead.
 */
export async function coderLLM(system: string, user: string, opts: BrainOptions = {}): Promise<string> {
  if (opts.signal?.cancelled) throw new Error("cancelled");
  const abortSignal = opts.abortSignal ? AbortSignal.any([opts.abortSignal, AbortSignal.timeout(opts.budgetMs ?? 100_000)]) : AbortSignal.timeout(opts.budgetMs ?? 100_000);
  abortSignal.throwIfAborted();
  if (!process.env.GEMINI_CODER_API_KEY) throw new Error(CODER_UNAVAILABLE);
  const out = await runLadder(CODER_LADDER, system, user, false, 60_000, { ...opts, abortSignal });
  if (out === null) throw new Error(CODER_UNAVAILABLE);
  return out;
}

/** Vision models (owner's Gemini key) that read the real screenshot when the element list isn't enough. */
const VISION_MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-flash-lite-latest"];

/**
 * AURA's eyes: one screenshot + question → what is on screen and exactly where to press.
 * Shares the cooldown memory with the text ladder. Throws when every vision model is busy.
 */
export async function visionLook(shot: string, system: string, user: string, opts: BrainOptions = {}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("no vision key");
  const url = shot.startsWith("data:") ? shot : `data:image/jpeg;base64,${shot}`;
  for (const model of VISION_MODELS) {
    if (opts.abortSignal?.aborted) throw new Error("vision cancelled");
    const id = `vision/${model}`;
    if ((coolUntil.get(id) ?? 0) > Date.now()) continue;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25_000);
    try {
      const res = await fetch(GEMINI, {
        method: "POST", signal: opts.abortSignal ? AbortSignal.any([ctl.signal, opts.abortSignal]) : ctl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model, max_tokens: opts.maxTokens ?? 700, reasoning_effort: "low",
          messages: [{ role: "system", content: system }, { role: "user", content: [{ type: "text", text: user }, { type: "image_url", image_url: { url } }] }],
        }),
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 600);
        coolUntil.set(id, Date.now() + cooldownMs(res.status, res.headers.get("retry-after"), body));
        continue;
      }
      const p = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      if (completionState(p) === "truncated") throw new InferenceContractError("truncated", "The vision answer was incomplete.");
      const out = stripThinking(String(p.choices?.[0]?.message?.content ?? ""));
      if (out) { coolUntil.delete(id); return out; }
    } catch (error) {
      if (opts.abortSignal?.aborted) throw new Error("vision cancelled");
      if (error instanceof InferenceContractError && (error.code === "refusal" || error.code === "truncated")) throw error;
      coolUntil.set(id, Date.now() + 20_000);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("vision busy");
}
