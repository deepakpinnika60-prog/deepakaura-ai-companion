CREATE TABLE public.aura_app_builds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('new', 'update')),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'issues', 'failed', 'stopped')),
  duration_ms integer NOT NULL DEFAULT 0,
  repaired boolean NOT NULL DEFAULT false,
  issues integer NOT NULL DEFAULT 0,
  prompt_chars integer NOT NULL DEFAULT 0,
  app_chars integer NOT NULL DEFAULT 0,
  error text
);
CREATE INDEX aura_app_builds_created_idx ON public.aura_app_builds (created_at DESC);
GRANT ALL ON public.aura_app_builds TO service_role;
ALTER TABLE public.aura_app_builds ENABLE ROW LEVEL SECURITY;