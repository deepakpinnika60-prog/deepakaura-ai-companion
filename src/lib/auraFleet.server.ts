import { providerTokenBudget } from "./chatFoundations";
/**
 * AURA Lite provider fleet — every free provider the user configured, all
 * spoken through OpenAI-compatible streaming. A task classifier picks the
 * best-suited order; any failure (429, 5xx, timeout, empty) fails over to the
 * next provider. Never uses the Lovable AI gateway.
 */
import { isTeluguOrTanglish } from "@/lib/teluguDetect";
import { privateReasoningFilter } from "@/lib/chatArtifacts";
import { taskSampling } from "@/lib/chatFoundations";
import { wantsLivePage } from "@/lib/chatIntent";
import { InferenceContractError, inferenceCooldownKey, readInferenceEvents, validateInferenceInput } from "@/lib/auraInference";
import { isTextComposition } from "@/lib/auraRequestPolicy";
import { completionState } from "./auraCompletion";

export type FleetMsg = { role: string; content: unknown };
export type Task = "telugu" | "vision" | "code" | "reasoning" | "general" | "document" | "creative" | "data";

type Provider = {
  id: string;
  url: (tier: "lite" | "ultra") => string | null;
  key: (task: Task, tier: "lite" | "ultra") => string | undefined;
  model: (t: Task) => string;
};

/** Which key set to use: Lite reads LITE_<NAME> first (second account), never the Ultra key — the two tiers stay fully separate. */
const env = (k: string, tier: "lite" | "ultra") => process.env[tier === "lite" ? `LITE_${k}` : k];

const PROVIDERS: Record<string, Provider> = {
  gemini: {
    id: "gemini",
    url: () => "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: (task, tier) => env(task === "code" ? "GEMINI_CODER_API_KEY" : "GEMINI_API_KEY", tier),
    model: (t) => (t === "reasoning" || t === "code" || t === "document" || t === "data" ? "gemini-3-flash-preview" : "gemini-flash-lite-latest"),
  },
  groq: {
    id: "groq",
    url: () => "https://api.groq.com/openai/v1/chat/completions",
    key: (_, tier) => env("GROQ_API_KEY", tier),
    model: (t) => (t === "general" || t === "telugu" || t === "creative" ? "qwen/qwen3.8-27b" : "openai/gpt-oss-120b"),
  },
  nvidia: {
    id: "nvidia",
    url: () => "https://integrate.api.nvidia.com/v1/chat/completions",
    key: (_, tier) => env("NVIDIA_API_KEY", tier),
    model: (t) => (t === "reasoning" || t === "data" ? "mistralai/mistral-large-4-1t-a52b" : "nvidia/nemotron-3.5-lightning-30b-a3b"),
  },
  mistral: {
    id: "mistral",
    url: () => "https://api.mistral.ai/v1/chat/completions",
    key: (_, tier) => env("MISTRAL_API_KEY", tier),
    model: (t) => (t === "code" ? "codestral-latest" : "mistral-small-latest"),
  },
  cerebras: {
    id: "cerebras",
    url: () => "https://api.cerebras.ai/v1/chat/completions",
    key: (_, tier) => env("CEREBRAS_API_KEY", tier),
    model: () => "llama-3.3-70b",
  },
  sambanova: {
    id: "sambanova",
    url: () => "https://api.sambanova.ai/v1/chat/completions",
    key: (_, tier) => env("SAMBANOVA_API_KEY", tier),
    model: () => "Meta-Llama-3.3-70B-Instruct",
  },
  openrouter: {
    id: "openrouter",
    url: () => "https://openrouter.ai/api/v1/chat/completions",
    key: (_, tier) => env("OPENROUTER_API_KEY", tier),
    model: (t) => (t === "reasoning" ? "nvidia/nemotron-3-ultra-550b-a55b:free" : "nvidia/nemotron-3.5-lightning:free"),
  },
  cloudflare: {
    id: "cloudflare",
    url: (tier) => {
      const a = env("CLOUDFLARE_ACCOUNT_ID", tier)?.replace(/[^a-fA-F0-9]/g, "");
      return a ? `https://api.cloudflare.com/client/v4/accounts/${a}/ai/v1/chat/completions` : null;
    },
    key: (_, tier) => env("CLOUDFLARE_API_TOKEN", tier),
    model: () => "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  },
  crowllm: {
    id: "crowllm",
    url: () => "https://crowllm.com/v1/chat/completions",
    key: (_, tier) => env("CROWLLM_API_KEY", tier),
    model: () => "grok-4.7:free",
  },
};

// Task-wise ladders (same for Lite/Ultra, only keys differ): best-fit first, live-verified backups next, budget-limited providers (mistral) last.
const ORDER: Record<Task, string[]> = {
  code: ["gemini", "openrouter", "groq", "cloudflare", "mistral"],
  reasoning: ["gemini", "nvidia", "groq", "openrouter", "cloudflare", "cerebras", "sambanova", "mistral"],
  telugu: ["gemini", "groq", "cloudflare", "openrouter", "cerebras", "sambanova", "nvidia", "mistral"],
  vision: ["gemini", "openrouter", "mistral"],
  document: ["gemini", "openrouter", "groq", "cloudflare", "cerebras", "mistral"],
  creative: ["gemini", "groq", "openrouter", "cloudflare", "cerebras", "sambanova", "mistral"],
  data: ["gemini", "groq", "nvidia", "openrouter", "cloudflare", "cerebras", "mistral"],
  general: ["groq", "gemini", "cloudflare", "nvidia", "openrouter", "cerebras", "sambanova", "mistral"],
};

const text = (c: unknown): string =>
  typeof c === "string"
    ? c
    : Array.isArray(c)
      ? c.map((b: { text?: string; type?: string }) => (b?.type === "text" || typeof b?.text === "string" ? b.text ?? "" : "")).join("")
      : "";

const hasImage = (msgs: FleetMsg[]) =>
  msgs.some((m) => Array.isArray(m.content) && m.content.some((b: { type?: string }) => b?.type === "image_url" || b?.type === "image"));

/** Untrusted relay: only standalone public-topic asks, never history, memory or files. */
export function crowFallbackMessages(msgs: FleetMsg[], task: Task): FleetMsg[] | null {
  if (!["general", "reasoning", "creative"].includes(task) || hasImage(msgs)) return null;
  const last = msgs.filter((m) => m.role === "user").at(-1);
  if (!last || typeof last.content !== "string") return null;
  const prompt = last.content.trim();
  if (prompt.length > 800 || /@|https?:|\d{6,}|```|\b(my|our|mine|password|otp|token|secret|key|private|personal|client|customer|document|attachment|file|account|payment|medical)\b/i.test(prompt)) return null;
  // Fail closed for personal chat and contextual follow-ups rather than guessing what is private.
  if (!/^(what (is|are)|explain|define|tell me about|write (a |an )?(short )?(poem|story) about)\b/i.test(prompt)) return null;
  return [{ role: "user", content: prompt }];
}

function intentOf(l: string): Task | null {
  if (wantsLivePage(l)) return "code";
  if (/\b(explain|describe|what is|how does|gurinchi|ante enti)\b|అంటే|గురించి|వివరించు/.test(l) && !/```|\b(debug|implement|fix|write code)\b/.test(l)) return "reasoning";
  if (/\b(step by step|in detail|deep ?dive|pros and cons|trade-?offs?|strategy|plan for|roadmap|research|latest|today|news|current|architecture|system design)\b/.test(l)) return "reasoning";
  if (l.length > 600 && (l.match(/\?/g)?.length ?? 0) >= 2) return "reasoning";
  if (/\b(compare|versus|vs|features|release|version)\b/.test(l) && !/\b(write|generate|implement|debug|fix)\b/.test(l)) return "reasoning";
  if (/```|\b(code|function|bug|error|debug|react|python|javascript|typescript|html|css|sql|api|compile|app|component|script|program)\b/.test(l)) return "code";
  if (/\b(json|csv|extract|table|schema|parse|structured)\b/.test(l)) return "data";
  if (isTextComposition(l)) return "creative";
  if (/\b(story|poem|essay|article|blog|caption|email draft|write an? (email|letter|post)|lyrics|script for|kavitha|katha)\b/.test(l)) return "creative";
  if (/\b(prove|solve|calculate|derive|equation|integral|probability|why|explain step|reason|logic|puzzle|analy[sz]e)\b|\d+\s*[-+*/^]\s*\d+/.test(l)) return "reasoning";
  return null;
}

// Short follow-ups ("make it faster", "inkoka option", "idi fix chey") inherit the topic of the conversation.
const FOLLOW_UP = /^(and|also|now|then|make it|change|add|remove|fix|improve|again|more|another|same|it|this|that|idi|adi|deenni|daanni|inka|inkoka|malli|ippudu|ala|ila)\b/;

export function classifyTask(msgs: FleetMsg[]): Task {
  if (hasImage(msgs)) return "vision";
  const users = msgs.filter((m) => m.role === "user").map((m) => text(m.content));
  const last = users[users.length - 1] ?? "";
  // Uploaded documents need a long-context reader, not the small fast model.
  if (last.includes("DOCUMENT INTELLIGENCE MODE")) return "document";
  const l = last.toLowerCase().trim();
  // Router brain: tiny chit-chat stays on the fastest model.
  if (l.length < 40 && /^(hi|hello|hey|hii+|thanks|thank you|ok|okay|good (morning|night|evening)|bye|namaste|namaskaram)\b/.test(l)) return "general";
  // The task wins over the language: Telugu coding still goes to the coder, Telugu math to reasoning.
  const own = intentOf(l);
  if (own) return own;
  if (l.length < 80 && FOLLOW_UP.test(l)) {
    for (let i = users.length - 2; i >= Math.max(0, users.length - 4); i--) {
      const prev = intentOf(users[i].toLowerCase());
      if (prev) return prev;
    }
  }
  if (isTeluguOrTanglish(last)) return "telugu";
  return "general";
}

const cooldowns = new Map<string, number>();
export function cooldownMs(status: number, retryAfter: string | null, now = Date.now()): number {
  if (status === 404 || status === 410) return 6 * 60 * 60_000;
  if (status === 429) {
    const seconds = retryAfter ? Number(retryAfter) : NaN;
    const delay = Number.isFinite(seconds) ? seconds * 1000 : retryAfter ? Date.parse(retryAfter) - now : 60_000;
    return Math.min(86400_000, Math.max(1000, Number.isFinite(delay) ? delay : 60_000));
  }
  return status >= 500 || status === 0 ? 15_000 : 0;
}
export function resetFleetCooldowns() { cooldowns.clear(); }
export function codingAvailable(tier: "lite" | "ultra") { return !!PROVIDERS.gemini?.key("code", tier); }
/** Model quotas differ; every coding attempt still uses the dedicated coding key. */
export function codingModels(tier: "lite" | "ultra"): string[] {
  const configured = env("GEMINI_CODER_MODELS", tier)?.split(",").map(v => v.trim()).filter(v => /^gemini-[a-z0-9.-]+$/.test(v));
  return [...new Set(configured?.length ? configured : ["gemini-3-flash-preview", "gemini-2.5-pro", "gemini-2.5-flash"])];
}

/** Streams text deltas from the best available provider, failing over on error. */
export async function* fleetStream(opts: {
  messages: FleetMsg[];
  maxTokens: number;
  signal: AbortSignal;
  task?: Task;
  tier?: "lite" | "ultra";
  thinking?: boolean;
  /** Overall time budget for one provider attempt (large app builds need longer). */
  deadlineMs?: number;
  onModel?: (info: { provider: string; model: string }) => void;
  jsonOutput?: boolean;
}): AsyncGenerator<string> {
  opts.signal.throwIfAborted();
  validateInferenceInput(opts.messages, opts.maxTokens);
  const tier = opts.tier ?? "ultra";
  const task = opts.task ?? classifyTask(opts.messages);
  const vision = task === "vision";
  const flat = opts.messages.map((m) => ({ role: m.role, content: vision ? m.content : text(m.content) || " " }));

  // Coding runs on the dedicated coding credential only — no other key is ever spent on code.
  if (task === "code" && !PROVIDERS.gemini?.key("code", tier)) {
    throw new Error("AURA coding agent is unavailable. Please retry; the chatbot key was not used.");
  }
  const crowMessages = crowFallbackMessages(opts.messages, task);
  const ladder = task === "code"
    ? codingModels(tier).map(model => ({ id: "gemini", model }))
    : [...ORDER[task], ...(crowMessages ? ["crowllm"] : [])].map(id => ({ id, model: PROVIDERS[id]?.model(task) ?? "" }));

  // Text already shown to the user when a provider died mid-answer; the next provider continues from it.
  let carried = "";
  for (const { id, model } of ladder) {
    const p = PROVIDERS[id];
    if (!p || (carried && id === "crowllm")) continue;
    const key = p.key(task, tier);
    const url = p.url(tier);
    const cooldownKey = inferenceCooldownKey(tier, id, model, task === "code");
    if ((cooldowns.get(cooldownKey) ?? 0) > Date.now()) continue;
    if (!key || !url) continue;
    const ctl = new AbortController();
    opts.signal.throwIfAborted();
    const onAbort = () => ctl.abort(opts.signal.reason);
    opts.signal.addEventListener("abort", onAbort);
    const firstByte = setTimeout(() => ctl.abort(), id === "crowllm" ? 20_000 : task === "code" ? 15000 : 8000);
    const deadline = setTimeout(() => ctl.abort(), opts.deadlineMs ?? (opts.thinking ? 90_000 : 60_000));
    let emitted = false;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let soFar = "";
    const started = Date.now();
    let firstMs: number | null = null;
    let parts = 0;
    try {
      // A reply cut off by max_tokens is continued on the same provider (at most twice) instead of silently ending mid-sentence.
      let rejected = false;
      for (let part = 0; part < 3; part++) {
        const prefix = carried + soFar;
        const msgs = id === "crowllm" ? crowMessages : !prefix ? flat : [...flat, { role: "assistant", content: prefix }, { role: "user", content: "Continue exactly where you stopped. Do not repeat anything or add any preface." }];
        const res = await fetch(url, {
          method: "POST",
          signal: ctl.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, messages: msgs, stream: true, max_tokens: providerTokenBudget(id, model, opts.maxTokens), ...taskSampling(task), ...(opts.jsonOutput ? { response_format: { type: "json_object" } } : {}), ...((id === "gemini" && model.startsWith("gemini-3")) || (id === "groq" && model.includes("gpt-oss")) ? { reasoning_effort: opts.thinking ? "high" : "low" } : {}) }),
        });
        if (!res.ok || !res.body) {
          console.warn(`[fleet] ${id} ${res.status}`);
          const delay = cooldownMs(res.status, res.headers.get("Retry-After"));
          if (delay) cooldowns.set(cooldownKey, Date.now() + delay);
          if (res.status === 401 || res.status === 403) void providerAlert(id, model, res.status, "Credential rejected");
          await res.body?.cancel().catch(() => {});
          rejected = true;
          break;
        }
        reader = res.body.getReader();
        let finish = "";
        const previousLength = soFar.length;
        const filterReasoning = privateReasoningFilter();
        for await (const event of readInferenceEvents(reader)) {
          if (event.finish) finish = event.finish;
          const d = filterReasoning(event.text);
          if (!d) continue;
          if (!emitted) { emitted = true; firstMs = Date.now() - started; clearTimeout(firstByte); opts.onModel?.({ provider: id, model }); }
          soFar += d;
          yield d;
        }
        const tail = filterReasoning("", true);
        if (tail) {
          if (!emitted) { emitted = true; firstMs = Date.now() - started; clearTimeout(firstByte); opts.onModel?.({ provider: id, model }); }
          soFar += tail; yield tail;
        }
        await reader.cancel().catch(() => {});
        reader.releaseLock();
        reader = undefined;
        parts = part;
        if (part > 0 && soFar.length === previousLength) throw new Error("Response continuation was empty.");
        if (finish === "length" && (part === 2 || id === "crowllm")) throw new InferenceContractError("truncated", "Response reached its output limit. The partial answer is incomplete; ask to continue.");
        if (!emitted || finish !== "length" || opts.signal.aborted) break;
      }
      if (rejected && emitted) {
        carried += soFar;
        logAttempt({ tier, task, provider: id, model, outcome: "interrupted", firstMs, totalMs: Date.now() - started, continuations: parts });
        continue;
      }
      if (emitted) { logAttempt({ tier, task, provider: id, model, outcome: carried ? "resumed" : "ok", firstMs, totalMs: Date.now() - started, continuations: parts }); return; }
      logAttempt({ tier, task, provider: id, model, outcome: rejected ? "rejected" : "empty", firstMs: null, totalMs: Date.now() - started, continuations: 0 });
      if (rejected) continue;
      cooldowns.set(cooldownKey, Date.now() + 15_000);
    } catch (err) {
      if (opts.signal.aborted) throw err;
      if (err instanceof InferenceContractError && (err.code === "refusal" || err.code === "truncated")) {
        logAttempt({ tier, task, provider: id, model, outcome: err.code, firstMs, totalMs: Date.now() - started, continuations: parts });
        throw err;
      }
      console.warn(`[fleet] ${id} failed`, err instanceof Error ? err.message : err);
      cooldowns.set(cooldownKey, Date.now() + 15_000);
      logAttempt({ tier, task, provider: id, model, outcome: emitted ? "interrupted" : "failed", firstMs, totalMs: Date.now() - started, continuations: parts });
      if (emitted) { carried += soFar; emitted = false; }
      if (carried && id === "crowllm") throw new Error("Response interrupted. Please retry; the partial answer is incomplete.");
    } finally {
      clearTimeout(deadline);
      await reader?.cancel().catch(() => {});
      reader?.releaseLock();
      clearTimeout(firstByte);
      opts.signal.removeEventListener("abort", onAbort);
    }
  }
  if (carried) throw new Error("Response interrupted. Please retry; the partial answer is incomplete.");
  void providerAlert("ALL", task, 0, "All providers failed for this request");
  throw new Error(task === "code" ? "AURA coding agent is unavailable. Please retry; the chatbot key was not used." : "AURA providers are temporarily unavailable. Please retry.");
}

const lastAlert = new Map<string, number>();
async function providerAlert(provider: string, model: string, status: number, body: string) {
  const k = `${provider}:${status}`;
  const now = Date.now();
  if (now - (lastAlert.get(k) ?? 0) < 15 * 60_000) return;
  lastAlert.set(k, now);
  const why = status === 429 ? "Rate limit / quota over" : status === 401 || status === 403 ? "Invalid or expired API key" : status >= 500 ? "Provider server error" : status === 0 ? "Request failed" : "Error";
  const ist = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  try {
    const { sendTelegram } = await import("@/lib/telegram.server");
    const { providerAlertText } = await import("@/lib/errorExplain");
    await sendTelegram(providerAlertText({ kind: "AI", provider: provider === "ALL" ? "ALL" : `${provider} (${model})`, status, when: ist, detail: `${why} ${body}` }));
  } catch { /* never break chat */ }
}

const LENSES = [
  { lens: "Strategist", ask: "Give the strongest case FOR and the core opportunity. 5 tight bullets with concrete numbers where known." },
  { lens: "Skeptic", ask: "Attack it: risks, hidden costs, failure modes, what people get wrong. 5 tight bullets." },
  { lens: "Operator", ask: "Practical execution: exact next steps, tools, timeline, budget. 5 tight bullets." },
];

/**
 * Fleet Research Mashup — asks up to three DIFFERENT providers in parallel,
 * each through a different lens, so the final answer is a cross-checked
 * synthesis instead of one model's opinion. Never uses the Lovable gateway.
 */
export async function fleetMashup(query: string, signal: AbortSignal, tier: "lite" | "ultra" = "ultra"): Promise<{ lens: string; provider: string; text: string }[]> {
  signal.throwIfAborted();
  const ids = ORDER.reasoning.filter((id) => PROVIDERS[id]?.key("reasoning", tier) && PROVIDERS[id]?.url(tier) && (cooldowns.get(inferenceCooldownKey(tier, id, PROVIDERS[id]?.model("reasoning") ?? "")) ?? 0) <= Date.now());
  if (ids.length === 0) return [];
  const jobs = LENSES.slice(0, Math.min(3, ids.length)).map(async (l, i) => {
    const id = ids[i];
    const p = id ? PROVIDERS[id] : undefined;
    if (!p) return null;
    const url = p.url(tier);
    if (!url) return null;
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    signal.addEventListener("abort", onAbort);
    const t = setTimeout(() => ctl.abort(), 9000);
    try {
      const res = await fetch(url, {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key("reasoning", tier)}` },
        body: JSON.stringify({
          model: p.model("reasoning"),
          max_tokens: 450,
          ...taskSampling("reasoning"),
          messages: [
            { role: "system", content: `You are the ${l.lens} on a research panel. ${l.ask} No preamble, English only.` },
            { role: "user", content: query },
          ],
        }),
      });
      if (!res.ok) {
        const delay = cooldownMs(res.status, res.headers.get("Retry-After"));
        if (delay) cooldowns.set(inferenceCooldownKey(tier, id ?? p.id, p.model("reasoning")), Date.now()+delay);
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      if (completionState(j) === "truncated") return null;
      const out = (j.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      return out ? { lens: l.lens, provider: id, text: out.slice(0, 1800) } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
      signal.removeEventListener("abort", onAbort);
    }
  });
  return (await Promise.all(jobs)).filter((x): x is { lens: string; provider: string; text: string } => !!x);
}

/** Private provider log (no message text, no user id) so failures, speed and continuations are measurable. */
function logAttempt(e: { tier: string; task: string; provider: string; model: string; outcome: string; firstMs: number | null; totalMs: number; continuations: number; status?: number }) {
  if (process.env["VITEST"]) return;
  void import("@/integrations/supabase/client.server")
    .then(({ supabaseAdmin }) => supabaseAdmin.from("aura_provider_events").insert({ tier: e.tier, task: e.task, provider: e.provider, model: e.model.slice(0, 150), outcome: e.outcome, status: e.status ?? null, first_ms: e.firstMs, total_ms: e.totalMs, continuations: e.continuations }))
    .catch(() => {});
}
