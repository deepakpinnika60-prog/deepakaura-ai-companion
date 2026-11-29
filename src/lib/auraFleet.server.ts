/**
 * AURA Lite provider fleet — every free provider the user configured, all
 * spoken through OpenAI-compatible streaming. A task classifier picks the
 * best-suited order; any failure (429, 5xx, timeout, empty) fails over to the
 * next provider. Never uses the Lovable AI gateway.
 */
import { isTeluguOrTanglish } from "@/lib/teluguDetect";

export type FleetMsg = { role: string; content: unknown };
export type Task = "telugu" | "vision" | "code" | "reasoning" | "general" | "document" | "creative" | "data";

type Provider = {
  id: string;
  url: () => string | null;
  key: (task: Task) => string | undefined;
  model: (t: Task) => string;
};

/** Which key set to use: Lite reads LITE_<NAME> first (second account), never the Ultra key — the two tiers stay fully separate. */
let currentTier: "lite" | "ultra" = "ultra";
const env = (k: string) => (currentTier === "lite" ? process.env[`LITE_${k}`] : process.env[k]);

const PROVIDERS: Record<string, Provider> = {
  gemini: {
    id: "gemini",
    url: () => "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: (task) => (task === "code" ? env("GEMINI_CODER_API_KEY") || (currentTier === "lite" ? env("GEMINI_API_KEY") : undefined) : env("GEMINI_API_KEY")),
    model: (t) => (t === "reasoning" || t === "code" || t === "document" || t === "data" ? "gemini-3-flash-preview" : "gemini-flash-lite-latest"),
  },
  groq: {
    id: "groq",
    url: () => "https://api.groq.com/openai/v1/chat/completions",
    key: () => env("GROQ_API_KEY"),
    model: (t) => (t === "general" || t === "telugu" || t === "creative" ? "qwen/qwen3.8-27b" : "openai/gpt-oss-120b"),
  },
  nvidia: {
    id: "nvidia",
    url: () => "https://integrate.api.nvidia.com/v1/chat/completions",
    key: () => env("NVIDIA_API_KEY"),
    model: (t) => "meta/llama-3.3-70b-instruct",
  },
  mistral: {
    id: "mistral",
    url: () => "https://api.mistral.ai/v1/chat/completions",
    key: () => env("MISTRAL_API_KEY"),
    model: (t) => (t === "code" ? "codestral-latest" : "mistral-small-latest"),
  },
  cerebras: {
    id: "cerebras",
    url: () => "https://api.cerebras.ai/v1/chat/completions",
    key: () => env("CEREBRAS_API_KEY"),
    model: () => "llama-3.3-70b",
  },
  sambanova: {
    id: "sambanova",
    url: () => "https://api.sambanova.ai/v1/chat/completions",
    key: () => env("SAMBANOVA_API_KEY"),
    model: () => "Meta-Llama-3.3-70B-Instruct",
  },
  openrouter: {
    id: "openrouter",
    url: () => "https://openrouter.ai/api/v1/chat/completions",
    key: () => env("OPENROUTER_API_KEY"),
    model: (t) => (t === "reasoning" ? "nvidia/nemotron-3-ultra-550b-a55b:free" : "nvidia/nemotron-3.5-lightning:free"),
  },
  cloudflare: {
    id: "cloudflare",
    url: () => {
      const a = env("CLOUDFLARE_ACCOUNT_ID")?.replace(/[^a-fA-F0-9]/g, "");
      return a ? `https://api.cloudflare.com/client/v4/accounts/${a}/ai/v1/chat/completions` : null;
    },
    key: () => env("CLOUDFLARE_API_TOKEN"),
    model: () => "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  },
};

// Same order for Lite and Ultra (strongest -> solid -> fast backup); only the keys differ per tier.
const ORDER: Record<Task, string[]> = {
  code: ["gemini", "groq", "openrouter"],
  reasoning: ["gemini", "groq", "openrouter", "cloudflare", "cerebras", "sambanova", "mistral", "nvidia"],
  telugu: ["gemini", "groq", "cloudflare", "openrouter", "cerebras", "sambanova", "mistral", "nvidia"],
  vision: ["gemini", "openrouter", "mistral"],
  document: ["gemini", "groq", "openrouter", "cloudflare", "cerebras", "mistral"],
  creative: ["gemini", "groq", "cloudflare", "openrouter", "cerebras", "sambanova", "mistral"],
  data: ["gemini", "groq", "openrouter", "cloudflare", "cerebras", "mistral"],
  general: ["gemini", "groq", "cloudflare", "openrouter", "cerebras", "sambanova", "mistral", "nvidia"],
};

const text = (c: unknown): string =>
  typeof c === "string"
    ? c
    : Array.isArray(c)
      ? c.map((b: { text?: string; type?: string }) => (b?.type === "text" || typeof b?.text === "string" ? b.text ?? "" : "")).join("")
      : "";

const hasImage = (msgs: FleetMsg[]) =>
  msgs.some((m) => Array.isArray(m.content) && m.content.some((b: { type?: string }) => b?.type === "image_url" || b?.type === "image"));

export function classifyTask(msgs: FleetMsg[]): Task {
  if (hasImage(msgs)) return "vision";
  const last = text([...msgs].reverse().find((m) => m.role === "user")?.content ?? "");
  // Uploaded documents need a long-context reader, not the small fast model.
  if (msgs.some((m) => m.role === "user" && text(m.content).includes("DOCUMENT INTELLIGENCE MODE"))) return "document";
  if (/\b(website|web ?app|landing ?page|portfolio|dashboard)\b/i.test(last)) return "code";
  if (isTeluguOrTanglish(last)) return "telugu";
  const l = last.toLowerCase();
  if (/```|\b(code|function|bug|error|debug|react|python|javascript|typescript|html|css|sql|api|compile|app|website|component|script)\b/.test(l)) return "code";
  if (/\b(json|csv|extract|table|schema|parse|structured)\b/.test(l)) return "data";
  if (/\b(story|poem|essay|article|blog|caption|email draft|write an? (email|letter|post)|lyrics|script for)\b/.test(l)) return "creative";
  if (/\b(prove|solve|calculate|derive|equation|integral|probability|why|explain step|reason|logic|puzzle|compare|analy[sz]e)\b|\d+\s*[-+*/^]\s*\d+/.test(l)) return "reasoning";
  return "general";
}

/** Streams text deltas from the best available provider, failing over on error. */
export async function* fleetStream(opts: {
  messages: FleetMsg[];
  maxTokens: number;
  signal: AbortSignal;
  task?: Task;
  tier?: "lite" | "ultra";
  onModel?: (info: { provider: string; model: string }) => void;
}): AsyncGenerator<string> {
  const tier = opts.tier ?? "ultra";
  const task = opts.task ?? classifyTask(opts.messages);
  const vision = task === "vision";
  const flat = opts.messages.map((m) => ({ role: m.role, content: vision ? m.content : text(m.content) || " " }));

  // Coding runs on the dedicated coding credential only — no other key is ever spent on code.
  if (task === "code" && !PROVIDERS.gemini.key("code")) {
    throw new Error("AURA coding agent is unavailable. Please retry; the chatbot key was not used.");
  }
  const ladder = task === "code" ? ["gemini"] : ORDER[task];

  for (const id of ladder) {
    const p = PROVIDERS[id];
    currentTier = tier;
    const key = p.key(task);
    const url = p.url();
    currentTier = "ultra";
    if (!key || !url) continue;
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    opts.signal.addEventListener("abort", onAbort);
    const firstByte = setTimeout(() => ctl.abort(), task === "code" ? 15000 : 8000);
    let emitted = false;
    try {
      const res = await fetch(url, {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: p.model(task), messages: flat, stream: true, max_tokens: opts.maxTokens }),
      });
      if (!res.ok || !res.body) {
        console.warn(`[fleet] ${id} ${res.status}`);
        void providerAlert(id, p.model(task), res.status, await res.text().catch(() => ""));
        continue;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let inThink = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith("data:")) continue;
          const data = t.slice(5).trim();
          if (data === "[DONE]") continue;
          try {
            const j = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
            let d = j.choices?.[0]?.delta?.content ?? "";
            if (!d) continue;
            // Strip DeepSeek-R1 style <think> blocks.
            if (inThink || d.includes("<think>")) {
              const end = d.indexOf("</think>");
              if (end === -1) { inThink = true; continue; }
              inThink = false;
              d = d.slice(end + 8);
              if (!d) continue;
            }
            if (!emitted) { emitted = true; clearTimeout(firstByte); opts.onModel?.({ provider: id, model: p.model(task) }); }
            yield d;
          } catch {
            /* partial line */
          }
        }
      }
      if (emitted) return;
    } catch (err) {
      if (opts.signal.aborted) throw err;
      console.warn(`[fleet] ${id} failed`, err instanceof Error ? err.message : err);
      void providerAlert(id, p.model(task), 0, err instanceof Error ? err.message : String(err));
      if (emitted) return; // partial answer already shown; don't duplicate
    } finally {
      clearTimeout(firstByte);
      opts.signal.removeEventListener("abort", onAbort);
    }
  }
  void providerAlert("ALL", task, 0, "All providers failed for this request");
  if (task === "code") throw new Error("AURA coding agent is unavailable. Please retry; the chatbot key was not used.");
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
export async function fleetMashup(query: string, signal: AbortSignal): Promise<{ lens: string; provider: string; text: string }[]> {
  const ids = ORDER.reasoning.filter((id) => PROVIDERS[id].key("reasoning") && PROVIDERS[id].url());
  if (ids.length === 0) return [];
  const jobs = LENSES.map(async (l, i) => {
    const id = ids[i % ids.length];
    const p = PROVIDERS[id];
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    signal.addEventListener("abort", onAbort);
    const t = setTimeout(() => ctl.abort(), 9000);
    try {
      const res = await fetch(p.url()!, {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key("reasoning")}` },
        body: JSON.stringify({
          model: p.model("reasoning"),
          max_tokens: 450,
          messages: [
            { role: "system", content: `You are the ${l.lens} on a research panel. ${l.ask} No preamble, English only.` },
            { role: "user", content: query },
          ],
        }),
      });
      if (!res.ok) return null;
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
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
