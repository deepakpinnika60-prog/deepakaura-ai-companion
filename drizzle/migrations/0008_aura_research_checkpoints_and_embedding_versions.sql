ALTER TABLE public.knowledge_chunks ADD COLUMN embedding_version text;
CREATE TABLE public.aura_research_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, query_hash text NOT NULL, query text NOT NULL,
 tier text NOT NULL CHECK(tier IN ('lite','ultra')), deep boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','interrupted','completed','cancelled')),
 checkpoint jsonb, revision int NOT NULL DEFAULT 0, lease_token uuid, lease_until timestamptz,
 skill_version text NOT NULL DEFAULT 'research@1', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.aura_research_tasks TO authenticated;
GRANT ALL ON public.aura_research_tasks TO service_role;
ALTER TABLE public.aura_research_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY research_read_own ON public.aura_research_tasks FOR SELECT TO authenticated USING(auth.uid() = user_id);
CREATE POLICY research_delete_own ON public.aura_research_tasks FOR DELETE TO authenticated USING(auth.uid() = user_id);
CREATE INDEX ON public.aura_research_tasks(user_id, query_hash, updated_at DESC);
CREATE TABLE public.aura_task_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, task_id uuid NOT NULL REFERENCES public.aura_research_tasks(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, revision int NOT NULL, event jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(task_id,revision)
);
GRANT SELECT ON public.aura_task_events TO authenticated;
GRANT ALL ON public.aura_task_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.aura_task_events_id_seq TO service_role;
ALTER TABLE public.aura_task_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY task_events_read_own ON public.aura_task_events FOR SELECT TO authenticated USING(auth.uid() = user_id);
CREATE OR REPLACE FUNCTION public.claim_aura_research(p_id uuid, p_user uuid, p_token uuid) RETURNS SETOF public.aura_research_tasks
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 UPDATE public.aura_research_tasks SET status='running', lease_token=p_token, lease_until=now()+interval '45 seconds', updated_at=now()
 WHERE id=p_id AND user_id=p_user AND status IN ('pending','running','interrupted') AND (lease_until IS NULL OR lease_until<now()) RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_aura_research(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_aura_research(uuid,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.checkpoint_aura_research(p_id uuid,p_user uuid,p_token uuid,p_revision int,p_checkpoint jsonb,p_status text,p_event jsonb) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
 IF p_status NOT IN ('running','interrupted','completed') THEN RAISE EXCEPTION 'Invalid task state'; END IF;
 UPDATE public.aura_research_tasks SET checkpoint=p_checkpoint,status=p_status,revision=revision+1,updated_at=now(),
 lease_until=CASE WHEN p_status='running' THEN now()+interval '45 seconds' ELSE NULL END,
 lease_token=CASE WHEN p_status='running' THEN p_token ELSE NULL END
 WHERE id=p_id AND user_id=p_user AND lease_token=p_token AND lease_until>now() AND revision=p_revision RETURNING revision INTO n;
 IF n IS NULL THEN RAISE EXCEPTION 'Task lease or revision lost'; END IF;
 INSERT INTO public.aura_task_events(task_id,user_id,revision,event) VALUES(p_id,p_user,n,p_event);
 RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.checkpoint_aura_research(uuid,uuid,uuid,int,jsonb,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.checkpoint_aura_research(uuid,uuid,uuid,int,jsonb,text,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.replace_aura_knowledge(p_file uuid,p_name text,p_chunks jsonb) RETURNS int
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
CREATE OR REPLACE FUNCTION public.match_aura_knowledge(p_user uuid,p_embedding extensions.vector(1536),p_version text,p_count int DEFAULT 12)
RETURNS TABLE(id uuid,source_name text,chunk_index int,content text,similarity float)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,extensions AS $$
 SELECT k.id,k.source_name,k.chunk_index,k.content,1-(k.embedding<=>p_embedding) FROM public.knowledge_chunks k
 WHERE k.user_id=p_user AND k.embedding_version=p_version AND k.embedding IS NOT NULL AND 1-(k.embedding<=>p_embedding)>0.25
 ORDER BY k.embedding<=>p_embedding LIMIT least(greatest(p_count,1),24);
$$;
REVOKE ALL ON FUNCTION public.match_aura_knowledge(uuid,extensions.vector,text,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.match_aura_knowledge(uuid,extensions.vector,text,int) TO authenticated,service_role;