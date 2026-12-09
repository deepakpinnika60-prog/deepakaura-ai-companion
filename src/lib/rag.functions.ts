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
    const { supabase } = context;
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

    const rows = chunks.map((content,i)=>({content,embedding:vectors[i]?JSON.stringify(vectors[i]):null}));
    const {data:stored,error}=await supabase.rpc("replace_aura_knowledge",{p_file:file.id,p_name:file.name.slice(0,200),p_chunks:rows});
    if(error) return {ok:false,reason:"store_failed",chunks:0};
    return {ok:true,reason:"ingested",chunks:stored};
  });

/** Save a document's extracted text (from chat upload) into permanent knowledge. */
export const ingestKnowledgeText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string; text: string }) => ({
    name: String(input?.name ?? "document").slice(0, 200),
    text: String(input?.text ?? "").slice(0, 3_000_000),
  }))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { chunkText, embedTextsLoose } = await import("@/lib/rag.server");
    const chunks = chunkText(data.text);
    if (!chunks.length) return { ok: false, chunks: 0 };
    const vectors = await embedTextsLoose(chunks);
    const rows=chunks.map((content,i)=>({content,embedding:vectors[i]?JSON.stringify(vectors[i]):null}));
    const {data:stored,error}=await supabase.rpc("replace_aura_knowledge",{p_name:data.name,p_chunks:rows});
    if(error) return {ok:false,chunks:0};
    return {ok:true,chunks:stored};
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
    const { count,error } = await context.supabase
      .from("knowledge_chunks")
      .select("id", { count: "exact", head: true });
    if(error)throw new Error("Could not read document index.");
    const {EMBEDDING_VERSION}=await import("./rag.server");
    const {count:pending,error:pendingError}=await context.supabase.from("knowledge_chunks").select("id",{count:"exact",head:true})
      .or(`embedding_version.is.null,embedding_version.neq.${EMBEDDING_VERSION}`);
    if(pendingError)throw new Error("Could not read document index status.");
    return { chunks: count ?? 0,pending:pending??0 };
  });

/** Owners can explicitly recover old/missing vectors without re-uploading or deleting text. */
export const repairKnowledgeIndex = createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
  .handler(async({context})=>{
    const {repairKnowledgeEmbeddings}=await import("./rag.server");
    return repairKnowledgeEmbeddings(context.supabase,context.userId,32);
  });
