CREATE TABLE public.aura_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  tier text NOT NULL,
  task text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  outcome text NOT NULL,
  status integer,
  first_ms integer,
  total_ms integer,
  continuations integer NOT NULL DEFAULT 0
);
GRANT ALL ON public.aura_provider_events TO service_role;
ALTER TABLE public.aura_provider_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX aura_provider_events_created_idx ON public.aura_provider_events (created_at DESC);