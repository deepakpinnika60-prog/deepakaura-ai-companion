CREATE OR REPLACE FUNCTION public.start_aura_research(p_user uuid,p_hash text,p_query text,p_tier text,p_deep boolean) RETURNS SETOF public.aura_research_tasks
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO public.aura_research_tasks(user_id,query_hash,query,tier,deep) VALUES(p_user,p_hash,p_query,p_tier,p_deep)
 ON CONFLICT(user_id,query_hash) DO UPDATE SET
 checkpoint=CASE WHEN aura_research_tasks.status='cancelled' OR (aura_research_tasks.status='completed' AND aura_research_tasks.updated_at<now()-interval '60 seconds') OR aura_research_tasks.updated_at<now()-interval '1 day' THEN NULL ELSE aura_research_tasks.checkpoint END,
 status=CASE WHEN aura_research_tasks.status='cancelled' OR (aura_research_tasks.status='completed' AND aura_research_tasks.updated_at<now()-interval '60 seconds') OR aura_research_tasks.updated_at<now()-interval '1 day' THEN 'pending' ELSE aura_research_tasks.status END,
 lease_token=CASE WHEN aura_research_tasks.status='cancelled' OR (aura_research_tasks.status='completed' AND aura_research_tasks.updated_at<now()-interval '60 seconds') OR aura_research_tasks.updated_at<now()-interval '1 day' THEN NULL ELSE aura_research_tasks.lease_token END,
 lease_until=CASE WHEN aura_research_tasks.status='cancelled' OR (aura_research_tasks.status='completed' AND aura_research_tasks.updated_at<now()-interval '60 seconds') OR aura_research_tasks.updated_at<now()-interval '1 day' THEN NULL ELSE aura_research_tasks.lease_until END,
 updated_at=CASE WHEN aura_research_tasks.status='cancelled' OR (aura_research_tasks.status='completed' AND aura_research_tasks.updated_at<now()-interval '60 seconds') OR aura_research_tasks.updated_at<now()-interval '1 day' THEN now() ELSE aura_research_tasks.updated_at END;
 RETURN QUERY SELECT * FROM public.aura_research_tasks WHERE user_id=p_user AND query_hash=p_hash;
END;
$$;
REVOKE ALL ON FUNCTION public.start_aura_research(uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.start_aura_research(uuid,text,text,text,boolean) TO service_role;