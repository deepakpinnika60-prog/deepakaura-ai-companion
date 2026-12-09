import { z } from "zod";
import { withAbort } from "./auraAsync";

const responseSchema = z.object({ results: z.array(z.object({ index: z.number().int().nonnegative(), relevance_score: z.number().finite().min(0).max(1) })) });
export type RerankOutcome = "neural" | "not_needed" | "unconfigured" | "unavailable";
/** Fixed trusted host, one bounded request, tier-specific credentials; scores are relevance, not truth. */
export async function neuralRerank<T>(opts: {
  query: string; documents: T[]; text: (row: T) => string; tier: "lite" | "ultra"; signal: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<{ documents: T[]; outcome: RerankOutcome }> {
  opts.signal.throwIfAborted();
  const fallback = (outcome: RerankOutcome) => ({ documents: opts.documents, outcome });
  if (!opts.query.trim() || opts.documents.length < 2) return fallback("not_needed");
  const key = process.env[opts.tier === "lite" ? "LITE_COHERE_API_KEY" : "COHERE_API_KEY"]?.trim();
  if (!key) return fallback("unconfigured");
  const documents = opts.documents.slice(0, 24);
  const signal = AbortSignal.any([opts.signal, AbortSignal.timeout(4000)]);
  try {
    const res = await withAbort((opts.fetcher ?? fetch)("https://api.cohere.com/v2/rerank", {
      method: "POST", redirect: "manual", signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "rerank-v3.5", query: opts.query.slice(0, 4000), documents: documents.map(row => opts.text(row).slice(0, 3000)), top_n: documents.length, max_tokens_per_doc: 1024 }),
    }), signal);
    if (!res.ok) return fallback("unavailable");
    const parsed = responseSchema.safeParse(await withAbort(res.json(), signal));
    if (!parsed.success || parsed.data.results.length !== documents.length) return fallback("unavailable");
    const seen = new Set<number>();
    for (const row of parsed.data.results) {
      if (row.index >= documents.length || seen.has(row.index)) return fallback("unavailable");
      seen.add(row.index);
    }
    opts.signal.throwIfAborted();
    const ordered:T[]=[];
    for(const row of [...parsed.data.results].sort((a,b)=>b.relevance_score-a.relevance_score||a.index-b.index)) {
      const doc=documents[row.index];if(doc!==undefined)ordered.push(doc);
    }
    return { documents: [...ordered,...opts.documents.slice(24)], outcome: "neural" };
  } catch { opts.signal.throwIfAborted(); return fallback("unavailable"); }
}