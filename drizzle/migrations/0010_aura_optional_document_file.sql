CREATE OR REPLACE FUNCTION public.replace_aura_knowledge(p_file uuid DEFAULT NULL,p_name text DEFAULT '',p_chunks jsonb DEFAULT '[]'::jsonb) RETURNS int
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public,extensions AS $$
DECLARE u uuid := auth.uid(); n int;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF jsonb_typeof(p_chunks)<>'array' OR jsonb_array_length(p_chunks)>2500 OR length(p_name)>200 OR length(p_name)=0 THEN RAISE EXCEPTION 'Invalid document'; END IF;
 IF p_file IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.user_files WHERE id=p_file AND user_id=u) THEN RAISE EXCEPTION 'File not found'; END IF;
 DELETE FROM public.knowledge_chunks WHERE user_id=u AND ((p_file IS NOT NULL AND file_id=p_file) OR (p_file IS NULL AND file_id IS NULL AND source_name=p_name));
 INSERT INTO public.knowledge_chunks(user_id,file_id,source_name,chunk_index,content,embedding,embedding_version)
 SELECT u,p_file,p_name,(e.ordinality-1)::int,e.value->>'content',
 CASE WHEN e.value->>'embedding' IS NULL THEN NULL ELSE (e.value->>'embedding')::extensions.vector(1536) END,
 CASE WHEN e.value->>'embedding' IS NULL THEN NULL ELSE 'gemini-embedding-001:1536:retrieval-v1' END
 FROM jsonb_array_elements(p_chunks) WITH ORDINALITY AS e(value,ordinality);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_aura_knowledge(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.replace_aura_knowledge(uuid,text,jsonb) TO authenticated;