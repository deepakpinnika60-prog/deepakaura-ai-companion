CREATE TABLE public.aura_app_data (
 app_id uuid NOT NULL REFERENCES public.aura_canvases(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 key text NOT NULL CHECK (length(key) BETWEEN 1 AND 200),
 value jsonb NOT NULL CHECK (octet_length(value::text) <= 102400),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (app_id, key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aura_app_data TO authenticated;
GRANT ALL ON public.aura_app_data TO service_role;
ALTER TABLE public.aura_app_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "App owners manage private data" ON public.aura_app_data FOR ALL TO authenticated
USING (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.aura_canvases c WHERE c.id = app_id AND c.user_id = (SELECT auth.uid())))
WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.aura_canvases c WHERE c.id = app_id AND c.user_id = (SELECT auth.uid())));
CREATE INDEX aura_app_data_owner ON public.aura_app_data(user_id, app_id);