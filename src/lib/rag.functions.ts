/**
 * RAG server functions: ingest a stored document into the knowledge base and
 * retrieve the most relevant chunks for a query. Both run as the signed-in
 * user (RLS), so knowledge can never leak between accounts.
 *
 * Retrieval only builds *context*; the answer is still produced by the
 * existing OmniRoute → Gemini flow in /api/jarvis-chat.
 */

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const FILES_BUCKET = "user-files";
const MAX_BYTES = 8 * 1024 * 1024;

export type RagChunk = { source: string; content: string; similarity: number };

/** Ingest a file already uploaded to the user's storage bucket. */
export const ingestKnowledgeFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fileId: string }) => {
    if (!input?.fileId) throw new Error("fileId is required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { isTextLike, chunkText, embedTextsLoose } = await import("@/lib/rag.server");

    const { data: file, error: fileErr } = await supabase
      .from("user_files")
      .select("id, name, path, mime_type, size")
      .eq("id", data.fileId)
      .maybeSingle();
    if (fileErr || !file) return { ok: false, reason: "not_found", chunks: 0 };
    if (!isTextLike(file.name, file.mime_type)) {
      return { ok: false, reason: "unsupported", chunks: 0 };
    }
    if ((file.size ?? 0) > MAX_BYTES) return { ok: false, reason: "too_large", chunks: 0 };

    let text = "";
    try {
      const dl = await supabase.storage.from(FILES_BUCKET).download(file.path);
      if (dl.error || !dl.data) return { ok: false, reason: "download_failed", chunks: 0 };
      text = await dl.data.text();
    } catch {
      return { ok: false, reason: "unreadable", chunks: 0 };
    }

    const chunks = chunkText(text);
    if (!chunks.length) return { ok: false, reason: "empty", chunks: 0 };

    // Pieces whose meaning-vector failed are still stored: exact-word search finds them.
    const vectors = await embedTextsLoose(chunks);

    // Re-ingestion replaces previous chunks for the same file.
    await supabase.from("knowledge_chunks").delete().eq("file_id", file.id);

    const rows = chunks.map((content, i) => ({
      user_id: userId,
      file_id: file.id,
      source_name: file.name,
      chunk_index: i,
      content,
      embedding: vectors[i] ? JSON.stringify(vectors[i]) : null,
    }));

    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await supabase.from("knowledge_chunks").insert(rows.slice(i, i + 100));
      if (error) return { ok: false, reason: "store_failed", chunks: i };
    }
    return { ok: true, reason: "ingested", chunks: rows.length };
  });

/** Save a document's extracted text (from chat upload) into permanent knowledge. */
export const ingestKnowledgeText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string; text: string }) => ({
    name: String(input?.name ?? "document").slice(0, 200),
    text: String(input?.text ?? "").slice(0, 3_000_000),
  }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { chunkText, embedTextsLoose } = await import("@/lib/rag.server");
    const chunks = chunkText(data.text);
    if (!chunks.length) return { ok: false, chunks: 0 };
    const vectors = await embedTextsLoose(chunks);
    // Re-uploading the same document replaces its old chunks.
    await supabase.from("knowledge_chunks").delete().is("file_id", null).eq("source_name", data.name);
    const rows = chunks.map((content, i) => ({
      user_id: userId,
      file_id: null,
      source_name: data.name,
      chunk_index: i,
      content,
      embedding: vectors[i] ? JSON.stringify(vectors[i]) : null,
    }));
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await supabase.from("knowledge_chunks").insert(rows.slice(i, i + 100));
      if (error) return { ok: false, chunks: i };
    }
    return { ok: true, chunks: rows.length };
  });

/** Top-k relevant knowledge for a query, scoped to the signed-in user. */
export const retrieveKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string; topK?: number }) => ({
    query: String(input?.query ?? ""),
    topK: Math.min(Math.max(input?.topK ?? 6, 1), 10),
  }))
  .handler(async ({ data, context }): Promise<{ chunks: RagChunk[] }> => {
    const query = data.query.trim();
    if (!query) return { chunks: [] };
    try {
      const { deepRetrieve } = await import("@/lib/rag.server");
      return { chunks: await deepRetrieve(context.supabase, context.userId, query, data.topK) };
    } catch {
      // Retrieval must never break a normal JARVIS answer.
      return { chunks: [] };
    }
  });

/** Number of indexed chunks for the signed-in user. */
export const knowledgeStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count } = await context.supabase
      .from("knowledge_chunks")
      .select("id", { count: "exact", head: true });
    return { chunks: count ?? 0 };
  });
