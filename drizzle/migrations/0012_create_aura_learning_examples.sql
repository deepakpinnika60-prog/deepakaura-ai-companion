CREATE TABLE public.aura_learning_examples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  message_key text NOT NULL,
  prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 8000),
  answer text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 24000),
  rating text NOT NULL CHECK (rating IN ('up','down')),
  provider text,
  model text,
  brain jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','approved','rejected')),
  dataset_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, message_key)
);
CREATE INDEX aura_learning_examples_owner_time ON public.aura_learning_examples (user_id, created_at DESC);
CREATE INDEX aura_learning_examples_status ON public.aura_learning_examples (status, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aura_learning_examples TO authenticated;
GRANT ALL ON public.aura_learning_examples TO service_role;
ALTER TABLE public.aura_learning_examples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_learning_select" ON public.aura_learning_examples FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own_learning_insert" ON public.aura_learning_examples FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'candidate');
CREATE POLICY "own_learning_update" ON public.aura_learning_examples FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND status = 'candidate');
CREATE POLICY "own_learning_delete" ON public.aura_learning_examples FOR DELETE TO authenticated USING (user_id = auth.uid());