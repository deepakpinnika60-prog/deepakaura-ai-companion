CREATE TABLE public.sky_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  goal text NOT NULL CHECK (char_length(goal) <= 600),
  status text NOT NULL CHECK (status IN ('running','waiting','paused','done','need_user','stopped','failed','interrupted')),
  steps jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (pg_column_size(steps) < 200000),
  checked text NOT NULL DEFAULT 'none' CHECK (checked IN ('none','self','reviewer')),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 400),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sky_tasks_user_started_idx ON public.sky_tasks (user_id, started_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sky_tasks TO authenticated;
GRANT ALL ON public.sky_tasks TO service_role;
ALTER TABLE public.sky_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their Sky Cloud tasks" ON public.sky_tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners add their Sky Cloud tasks" ON public.sky_tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners change their Sky Cloud tasks" ON public.sky_tasks FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners delete their Sky Cloud tasks" ON public.sky_tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);