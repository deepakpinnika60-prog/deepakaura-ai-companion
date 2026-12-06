CREATE TABLE public.aura_live_sessions (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0 AND revision <= 12)
);
GRANT SELECT ON public.aura_live_sessions TO authenticated;
GRANT ALL ON public.aura_live_sessions TO service_role;
ALTER TABLE public.aura_live_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY aura_live_sessions_owner_read ON public.aura_live_sessions FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE INDEX aura_live_sessions_owner_expiry ON public.aura_live_sessions(user_id, expires_at);
CREATE FUNCTION public.claim_aura_live_recovery(_session uuid, _revision integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.aura_live_sessions SET revision = revision + 1
 WHERE id = _session AND user_id = auth.uid() AND expires_at > now() AND revision = _revision AND revision < 12;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_aura_live_recovery(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_aura_live_recovery(uuid, integer) TO authenticated;