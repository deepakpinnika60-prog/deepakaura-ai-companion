-- 1. Backend-only tables (RLS on, no policies): remove unused client privileges.
REVOKE ALL ON public.app_user_connections, public.aura_bug_issues, public.aura_google_accounts,
  public.aura_health_checks, public.aura_provider_events, public.aura_settings, public.published_sites,
  public.studio_app_records, public.studio_app_roles, public.studio_app_users, public.studio_site_settings,
  public.studio_site_views FROM anon, authenticated;

-- 2. Every policy is TO authenticated: signed-out visitors never write, and no client role truncates.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 3. Least-privilege EXECUTE on functions signed-out visitors never need.
REVOKE EXECUTE ON FUNCTION public.review_payment(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.search_knowledge_text(uuid, text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.match_knowledge_chunks(extensions.vector, integer, double precision) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_payment(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_knowledge_text(uuid, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(extensions.vector, integer, double precision) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 4. Explicit learning consent, recorded by the server only.
CREATE TABLE public.aura_learning_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  purpose text NOT NULL DEFAULT 'model_improvement',
  policy_version text NOT NULL,
  source text NOT NULL DEFAULT 'settings',
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX aura_learning_consents_active_idx ON public.aura_learning_consents (user_id, purpose) WHERE revoked_at IS NULL;
CREATE INDEX aura_learning_consents_user_idx ON public.aura_learning_consents (user_id, granted_at DESC);
GRANT SELECT ON public.aura_learning_consents TO authenticated;
GRANT ALL ON public.aura_learning_consents TO service_role;
ALTER TABLE public.aura_learning_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_learning_consent_select ON public.aura_learning_consents FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.aura_learning_examples
  ADD COLUMN consent_id uuid REFERENCES public.aura_learning_consents(id) ON DELETE SET NULL,
  ADD COLUMN turn_issued_at timestamptz;
CREATE INDEX aura_learning_examples_consent_idx ON public.aura_learning_examples (consent_id);

-- Candidates are now written only by the server after it verifies consent and the turn receipt.
DROP POLICY IF EXISTS own_learning_insert ON public.aura_learning_examples;
DROP POLICY IF EXISTS own_learning_update ON public.aura_learning_examples;
REVOKE INSERT, UPDATE ON public.aura_learning_examples FROM authenticated;

-- 5. E-mailed codes: stored as one-way hashes, expiring, attempt-limited and single-use.
CREATE TABLE public.aura_otp_challenges (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('signup', 'reset')),
  email_hash text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX aura_otp_challenges_email_idx ON public.aura_otp_challenges (email_hash, created_at DESC);
GRANT ALL ON public.aura_otp_challenges TO service_role;
ALTER TABLE public.aura_otp_challenges ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.aura_otp_start(p_id uuid, p_kind text, p_email_hash text, p_code_hash text, p_ttl_seconds integer,
  p_max_recent integer DEFAULT NULL, p_window_seconds integer DEFAULT 3600)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF p_kind NOT IN ('signup', 'reset') OR p_ttl_seconds < 60 OR p_ttl_seconds > 3600 THEN RAISE EXCEPTION 'invalid challenge'; END IF;
  DELETE FROM public.aura_otp_challenges WHERE expires_at < now() - interval '1 day';
  IF p_max_recent IS NOT NULL AND (
    SELECT count(*) FROM public.aura_otp_challenges
    WHERE email_hash = p_email_hash AND created_at > now() - make_interval(secs => p_window_seconds)
  ) >= p_max_recent THEN RETURN false; END IF;
  -- A new code replaces any older unused code of the same kind.
  UPDATE public.aura_otp_challenges SET consumed_at = now()
    WHERE email_hash = p_email_hash AND kind = p_kind AND consumed_at IS NULL AND verified_at IS NULL;
  INSERT INTO public.aura_otp_challenges (id, kind, email_hash, code_hash, expires_at)
    VALUES (p_id, p_kind, p_email_hash, p_code_hash, now() + make_interval(secs => p_ttl_seconds));
  RETURN true;
END $$;

CREATE FUNCTION public.aura_otp_check(p_id uuid, p_kind text, p_email_hash text, p_code_hash text, p_max_attempts integer DEFAULT 5)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE stored text;
BEGIN
  -- One atomic step counts the attempt, so parallel guesses cannot exceed the limit.
  UPDATE public.aura_otp_challenges SET attempts = attempts + 1
    WHERE id = p_id AND kind = p_kind AND email_hash = p_email_hash AND consumed_at IS NULL AND verified_at IS NULL
      AND expires_at > now() AND attempts < p_max_attempts
    RETURNING code_hash INTO stored;
  IF stored IS NULL THEN RETURN 'expired'; END IF;
  IF stored <> p_code_hash THEN RETURN 'invalid'; END IF;
  UPDATE public.aura_otp_challenges
    SET verified_at = now(), expires_at = now() + interval '10 minutes',
        consumed_at = CASE WHEN p_kind = 'signup' THEN now() ELSE NULL END
    WHERE id = p_id;
  RETURN 'ok';
END $$;

CREATE FUNCTION public.aura_otp_finish(p_id uuid, p_email_hash text)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.aura_otp_challenges SET consumed_at = now()
    WHERE id = p_id AND kind = 'reset' AND email_hash = p_email_hash AND verified_at IS NOT NULL
      AND consumed_at IS NULL AND expires_at > now();
  RETURN FOUND;
END $$;

-- 6. Give back one daily use when every provider failed for a counted request.
CREATE FUNCTION public.release_usage(_user uuid, _kind text)
RETURNS void LANGUAGE sql SET search_path = public AS $$
  UPDATE public.usage_daily SET count = count - 1
  WHERE user_id = _user AND kind = _kind AND day = current_date AND count > 0;
$$;

REVOKE EXECUTE ON FUNCTION public.aura_otp_start(uuid, text, text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.aura_otp_check(uuid, text, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.aura_otp_finish(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_usage(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aura_otp_start(uuid, text, text, text, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.aura_otp_check(uuid, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.aura_otp_finish(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_usage(uuid, text) TO service_role;