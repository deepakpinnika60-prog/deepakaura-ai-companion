/**
 * RAG helpers (server-only): text extraction, cleaning, chunking and embeddings.
 *
 * Embeddings use the existing hosted Gemini credential; exact-word retrieval survives outages.
 */

export const EMBEDDING_DIMS = 1536;
import { normalizeEmbedding } from "./auraRetrieval";

/** Mime types / extensions we can safely extract text from in the Worker runtime. */
const TEXT_MIME = /^(text\/|application\/(json|xml|x-yaml|yaml|javascript|typescript|sql|csv))/i;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|ya?ml|xml|html?|log|sql|js|ts|tsx|jsx|py|java|c|cpp|rs|go|rb|php|css|ini|conf|env)$/i;

export function isTextLike(name: string, mime?: string | null): boolean {
  if (mime && TEXT_MIME.test(mime)) return true;
  return TEXT_EXT.test(name);
}

/** Strips markup/control characters and normalises whitespace. */
export function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Splits text into ~1200 char chunks on paragraph/sentence boundaries with overlap. */
export function chunkText(text: string, size = 1200, overlap = 150, cap = 2500): string[] {
  const clean = cleanText(text);
  if (!clean) return [];
  if (clean.length <= size) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(
        window.lastIndexOf("\n\n"),
        window.lastIndexOf(". "),
        window.lastIndexOf("\n"),
      );
      if (cut > size * 0.5) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks.slice(0, cap);
}

export class EmbeddingUnavailableError extends Error {}

/**
 * Embeds a batch of strings directly with the user's own Google Gemini key
 * (never the Lovable gateway). Returns vectors in input order.
 */
export async function embedTexts(inputs: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"): Promise<number[][]> {
  const key = process.env["GEMINI_API_KEY"]?.trim();
  if (!key) throw new EmbeddingUnavailableError("GEMINI_API_KEY missing");
  if (!inputs.length) return [];
  const out: number[][] = [];
  for (let i = 0; i < inputs.length; i += 100) {
    const batch = inputs.slice(i, i + 100);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: batch.map((text) => ({
            model: "models/gemini-embedding-001",
            taskType,
            content: { parts: [{ text }] },
            outputDimensionality: EMBEDDING_DIMS,
          })),
        }),
        signal: AbortSignal.timeout(15_000),
        redirect: "manual",
      },
    );
    if (!res.ok) {
      throw new EmbeddingUnavailableError(`Embedding failed (${res.status})`);
    }
    const json = (await res.json()) as { embeddings?: Array<{ values: number[] }> };
    if (!Array.isArray(json.embeddings) || json.embeddings.length !== batch.length) throw new EmbeddingUnavailableError("Embedding response count mismatch");
    for (const e of json.embeddings) out.push(normalizeEmbedding(e.values, EMBEDDING_DIMS));
  }
  return out;
}

export async function embedQuery(query: string): Promise<number[] | null> {
  const trimmed = query.trim().slice(0, 4000);
  if (!trimmed) return null;
  const [vec] = await embedTexts([trimmed], "RETRIEVAL_QUERY");
  return vec ?? null;
}

/**
 * Like embedTexts, but a busy/failed batch gives null vectors instead of failing the whole
 * document — those pieces are still found by exact-word search, so nothing is lost.
 */
export async function embedTextsLoose(inputs: string[]): Promise<(number[] | null)[]> {
  const out: (number[] | null)[] = [];
  for (let i = 0; i < inputs.length; i += 100) {
    const batch = inputs.slice(i, i + 100);
    try {
      const v = await embedTexts(batch);
      out.push(...batch.map((_, k) => v[k] ?? null));
    } catch {
      out.push(...batch.map(() => null));
    }
  }
  return out;
}

type Sb = import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>;

/**
 * Hybrid deep retrieval over ONE user's documents: exact words + meaning, fused, then each
 * top piece is widened with its neighbours so answers see the full passage.
 * `service` = background worker (admin client) — every query filters by userId explicitly.
 */
export async function deepRetrieve(sb: Sb, userId: string, query: string, k = 6, service = false) {
  const { keywordQuery, fuseHits, expandPassage } = await import("@/lib/ragHybrid");
  type Hit = import("@/lib/ragHybrid").Hit;
  const q = query.trim().slice(0, 4000);
  if (!q) return [] as { source: string; content: string; similarity: number }[];
  const { count } = await sb.from("knowledge_chunks").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (!count) return [];

  const words = keywordQuery(q);
  const keyword = (async (): Promise<Hit[]> => {
    if (!words) return [];
    const { data } = await sb.rpc("search_knowledge_text", { p_user: userId, q: words, match_count: 12 });
    return (data ?? []).map((r) => ({ id: r.id, source: r.source_name, index: r.chunk_index, content: r.content }));
  })().catch(() => [] as Hit[]);
  const meaning = (async (): Promise<Hit[]> => {
    const vector = await embedQuery(q);
    if (!vector) return [];
    if (service) {
      const { data } = await sb.rpc("match_knowledge_chunks_for", { p_user: userId, query_embedding: JSON.stringify(vector), match_count: 12, similarity_threshold: 0.25 });
      return (data ?? []).map((r) => ({ id: r.id, source: r.source_name, index: r.chunk_index, content: r.content }));
    }
    const { data } = await sb.rpc("match_knowledge_chunks", { query_embedding: JSON.stringify(vector), match_count: 12, similarity_threshold: 0.25 });
    return (data ?? []).map((r) => ({ id: r.id, source: r.source_name, index: -1, content: r.content }));
  })().catch(() => [] as Hit[]);

  const top = fuseHits([await keyword, await meaning], k);
  if (!top.length) return [];
  // Meaning hits from the older search have no position; look it up so neighbours can be found.
  const unknown = top.filter((h) => h.index < 0).map((h) => h.id);
  if (unknown.length) {
    const { data } = await sb.from("knowledge_chunks").select("id,chunk_index").eq("user_id", userId).in("id", unknown);
    for (const r of data ?? []) { const h = top.find((x) => x.id === r.id); if (h) h.index = r.chunk_index; }
  }
  const near = await Promise.all(top.slice(0, 3).map(async (h) => {
    if (h.index < 0) return [] as Hit[];
    const { data } = await sb.from("knowledge_chunks").select("id,source_name,chunk_index,content")
      .eq("user_id", userId).eq("source_name", h.source).in("chunk_index", [h.index - 1, h.index + 1]);
    return (data ?? []).map((r) => ({ id: r.id, source: r.source_name, index: r.chunk_index, content: r.content }));
  }));
  return top.map((h, i) => ({
    source: h.index >= 0 ? `${h.source} §${h.index + 1}` : h.source,
    content: i < 3 ? expandPassage(h, near[i] ?? []) : h.content.slice(0, 1500),
    similarity: 1 - i / (top.length + 1),
  }));
}
