/**
 * RAG helpers (server-only): text extraction, cleaning, chunking and embeddings.
 *
 * Embeddings use the existing hosted Gemini credential; exact-word retrieval survives outages.
 */

export const EMBEDDING_DIMS = 1536;
export const EMBEDDING_VERSION = "gemini-embedding-001:1536:retrieval-v1";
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
export async function embedTexts(inputs: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT", signal?:AbortSignal): Promise<number[][]> {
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
        signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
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

/** Bounded owner-scoped recovery; compare the original content/version so edits cannot get stale vectors. */
export async function repairKnowledgeEmbeddings(sb:Sb,userId:string,limit=16,signal?:AbortSignal) {
  const {data:rows,error}=await sb.from("knowledge_chunks").select("id,content,embedding_version").eq("user_id",userId)
    .or(`embedding_version.is.null,embedding_version.neq.${EMBEDDING_VERSION}`).order("created_at").order("id").limit(Math.min(32,Math.max(1,limit)));
  if(error) throw new Error("Could not read document index.");
  if(!rows?.length) return {updated:0,remaining:false};
  const vectors=await embedTexts(rows.map(row=>row.content),"RETRIEVAL_DOCUMENT",signal);
  let updated=0;
  await Promise.all(rows.map(async(row,index)=>{
    const vector=vectors[index];if(!vector) throw new Error("Incomplete embedding batch");
    let update=sb.from("knowledge_chunks").update({embedding:JSON.stringify(vector),embedding_version:EMBEDDING_VERSION})
      .eq("user_id",userId).eq("id",row.id).eq("content",row.content);
    update=row.embedding_version===null?update.is("embedding_version",null):update.eq("embedding_version",row.embedding_version);
    const {data,error:writeError}=await update.select("id");if(writeError)throw new Error("Could not update document index.");updated+=data?.length??0;
  }));
  return {updated,remaining:rows.length>=Math.min(32,Math.max(1,limit))};
}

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
    const { data } = await sb.rpc("match_aura_knowledge", { p_user:userId,p_embedding:JSON.stringify(vector),p_version:EMBEDDING_VERSION,p_count:12 });
    return (data ?? []).map((r) => ({ id: r.id, source: r.source_name, index: r.chunk_index, content: r.content }));
  })().catch(() => [] as Hit[]);

  const candidates = fuseHits([await keyword, await meaning], 16);
  const {neuralRerank}=await import("./auraRerank.server");
  // Background work uses Ultra; signed-in library defaults to Lite, never the coding credential.
  const ranked=await neuralRerank({query:q,documents:candidates,text:row=>`${row.source}\n${row.content}`,tier:service?"ultra":"lite",signal:AbortSignal.timeout(4500)});
  const top=ranked.documents.slice(0,k);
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
