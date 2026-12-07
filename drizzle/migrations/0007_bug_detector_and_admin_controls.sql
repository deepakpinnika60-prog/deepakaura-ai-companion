CREATE TABLE public.aura_bug_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL UNIQUE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'crash',
  severity text NOT NULL DEFAULT 'medium',
  status text NOT NULL DEFAULT 'open',
  source text,
  occurrences integer NOT NULL DEFAULT 1,
  user_count integer NOT NULL DEFAULT 0,
  sample_users text[] NOT NULL DEFAULT '{}',
  last_route text,
  sample_message text,
  sample_stack text,
  ai_diagnosis jsonb,
  diagnosed_at timestamptz,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  last_alerted_at timestamptz
);
CREATE INDEX aura_bug_issues_status_last_seen_idx ON public.aura_bug_issues (status, last_seen DESC);
GRANT ALL ON public.aura_bug_issues TO service_role;
ALTER TABLE public.aura_bug_issues ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.aura_health_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  check_id text NOT NULL,
  label text NOT NULL,
  ok boolean NOT NULL,
  latency_ms integer,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX aura_health_checks_check_created_idx ON public.aura_health_checks (check_id, created_at DESC);
CREATE INDEX aura_health_checks_created_idx ON public.aura_health_checks (created_at DESC);
GRANT ALL ON public.aura_health_checks TO service_role;
ALTER TABLE public.aura_health_checks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.aura_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
GRANT ALL ON public.aura_settings TO service_role;
ALTER TABLE public.aura_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.aura_settings (id, data) VALUES (1, '{}'::jsonb);

ALTER TABLE public.aura_error_logs ADD COLUMN IF NOT EXISTS fingerprint text;
CREATE INDEX IF NOT EXISTS aura_error_logs_fingerprint_idx ON public.aura_error_logs (fingerprint, created_at DESC);

-- Atomic group-and-count. Returns whether the owner should be alerted now.
CREATE OR REPLACE FUNCTION public.record_bug_issue(
  _fingerprint text, _title text, _category text, _severity text, _source text,
  _route text, _message text, _stack text, _user text, _alert_gap_minutes integer DEFAULT 30
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.aura_bug_issues%ROWTYPE;
  was_new boolean := false;
  came_back boolean := false;
  alert boolean := false;
BEGIN
  SELECT * INTO r FROM public.aura_bug_issues WHERE fingerprint = _fingerprint FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.aura_bug_issues (fingerprint, title, category, severity, source, last_route, sample_message, sample_stack, sample_users, user_count)
    VALUES (_fingerprint, left(_title, 300), _category, _severity, _source, left(_route, 200), left(_message, 500), left(_stack, 3000),
      CASE WHEN _user IS NULL OR _user = '' THEN '{}'::text[] ELSE ARRAY[_user] END,
      CASE WHEN _user IS NULL OR _user = '' THEN 0 ELSE 1 END)
    RETURNING * INTO r;
    was_new := true;
  ELSE
    came_back := r.status = 'resolved';
    UPDATE public.aura_bug_issues SET
      occurrences = occurrences + 1,
      last_seen = now(),
      last_route = COALESCE(left(_route, 200), last_route),
      sample_message = left(_message, 500),
      sample_stack = COALESCE(left(_stack, 3000), sample_stack),
      severity = CASE WHEN array_position(ARRAY['low','medium','high','critical'], _severity) > array_position(ARRAY['low','medium','high','critical'], severity) THEN _severity ELSE severity END,
      status = CASE WHEN status = 'resolved' THEN 'regressed' ELSE status END,
      resolved_at = CASE WHEN status = 'resolved' THEN NULL ELSE resolved_at END,
      sample_users = CASE WHEN _user IS NULL OR _user = '' OR _user = ANY(sample_users) OR cardinality(sample_users) >= 50 THEN sample_users ELSE sample_users || _user END,
      user_count = CASE WHEN _user IS NULL OR _user = '' OR _user = ANY(sample_users) THEN user_count ELSE user_count + 1 END
    WHERE id = r.id RETURNING * INTO r;
  END IF;
  IF r.status <> 'muted' AND (was_new OR came_back OR r.last_alerted_at IS NULL OR r.last_alerted_at < now() - make_interval(mins => _alert_gap_minutes)) THEN
    alert := was_new OR came_back OR r.severity IN ('high','critical');
    IF alert THEN UPDATE public.aura_bug_issues SET last_alerted_at = now() WHERE id = r.id; END IF;
  END IF;
  RETURN jsonb_build_object('id', r.id, 'is_new', was_new, 'regressed', came_back, 'alert', alert, 'occurrences', r.occurrences, 'severity', r.severity, 'status', r.status);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_bug_issue(text, text, text, text, text, text, text, text, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_bug_issue(text, text, text, text, text, text, text, text, text, integer) TO service_role;