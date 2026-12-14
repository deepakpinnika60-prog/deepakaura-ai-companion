import type { FleetMsg, Task } from "./auraFleet.server";

/** Total dynamic-context budget (chars, ~12k tokens) so memories + documents + evidence never crowd out the conversation. */
export const CONTEXT_BUDGET = 48000;

/** Drop duplicate sections and repeated lines, then share the budget fairly: short sections stay whole, long ones are trimmed. */
export function budgetContext(context: string[], budget = CONTEXT_BUDGET): string[] {
  const seen = new Set<string>();
  const sections = [...new Set(context.filter(s => s && s.trim()))].map(section => section.split("\n").filter(line => {
    const key = line.trim().toLowerCase();
    if (key.length < 24) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join("\n").slice(0, 16000));
  let left = budget;
  const caps = new Map<number, number>();
  const order = sections.map((s, i) => [s.length, i] as const).sort((a, b) => a[0] - b[0]);
  order.forEach(([len, i], k) => { const cap = Math.min(len, Math.floor(left / (order.length - k))); caps.set(i, cap); left -= cap; });
  return sections.map((s, i) => s.length <= (caps.get(i) ?? 0) ? s : s.slice(0, caps.get(i)) + "\n[…trimmed to fit context budget]");
}

/** Keep reusable instructions byte-identical; request data is always a suffix. */
export function composeChatPrompt(core: string[], context: string[]) {
  return [...new Set(core.filter(Boolean)), ...budgetContext(context)].join("\n\n");
}

export function taskSampling(task: Task): { temperature: number } {
  return { temperature: task === "code" || task === "data" || task === "reasoning" ? 0.2 : task === "creative" ? 0.7 : 0.5 };
}

const REFERENCES = /\b(it|its|this|that|their|them|those|these|dani|daani|deeni|danni|daan(i|ni)|adi|idi)\b|దాని|దీని|అది|ఇది|వాటి/i;
const PRIVATE = /@|```|https?:|\b(my|our|password|otp|token|secret|private|account|client|customer|file|document|attachment|medical)\b|నా |మా /i;

/** Resolve only a clearly named public topic; never export history or private context. */
export function contextualSearchQuery(query: string, messages: FleetMsg[]): string {
  if (!REFERENCES.test(query) || PRIVATE.test(query)) return query;
  const users = messages.filter(m => m.role === "user" && typeof m.content === "string");
  for (const message of users.slice(0, -1).slice(-3).reverse()) {
    const previous = typeof message.content === "string" ? message.content.trim() : "";
    // Explicit topic requests, not arbitrary text or assistant-generated entities.
    const topic = previous.match(/^(?:tell me about|what is|who is|explain|compare)\s+(.+?)[?.!]*$/i)?.[1]
      ?? previous.match(/^(.+?)\s+(?:gurinchi (?:cheppu|cheppandi)|గురించి (?:చెప్పు|చెప్పండి))[?.!]*$/i)?.[1];
    if (!topic || topic.length > 100 || PRIVATE.test(topic) || REFERENCES.test(topic) || /\b(code|python|html|react|csv|json)\b/i.test(topic)) continue;
    return query.replace(new RegExp(REFERENCES.source, "gi"), topic).slice(0, 380);
  }
  return query;
}
/** Conservative per-attempt output limits; continuation still preserves long answers. */
export function providerTokenBudget(provider: string, model: string, requested: number): number {
  const cap = provider === "crowllm" ? 2048 : provider === "groq" || /(?:3b|7b|8b)/i.test(model) ? 4096 : 32768;
  return Math.max(1, Math.min(cap, Math.floor(Number.isFinite(requested) ? requested : 4096)));
}
