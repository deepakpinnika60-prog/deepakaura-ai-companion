CREATE TABLE public.aura_canvas_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 canvas_id uuid NOT NULL REFERENCES public.aura_canvases(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 title text NOT NULL,
 content text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.aura_canvas_versions TO authenticated;
GRANT ALL ON public.aura_canvas_versions TO service_role;
ALTER TABLE public.aura_canvas_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read canvas revisions" ON public.aura_canvas_versions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX aura_canvas_versions_lookup ON public.aura_canvas_versions(canvas_id,created_at DESC);
CREATE FUNCTION public.capture_canvas_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  INSERT INTO public.aura_canvas_versions(canvas_id,user_id,title,content) VALUES(NEW.id,NEW.user_id,NEW.title,NEW.content);
 ELSIF OLD.content IS DISTINCT FROM NEW.content OR OLD.title IS DISTINCT FROM NEW.title THEN
  IF NOT EXISTS (SELECT 1 FROM public.aura_canvas_versions WHERE canvas_id=OLD.id) THEN
   INSERT INTO public.aura_canvas_versions(canvas_id,user_id,title,content,created_at) VALUES(OLD.id,OLD.user_id,OLD.title,OLD.content,OLD.updated_at);
  END IF;
  INSERT INTO public.aura_canvas_versions(canvas_id,user_id,title,content) VALUES(NEW.id,NEW.user_id,NEW.title,NEW.content);
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.capture_canvas_revision() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER canvas_revision_history AFTER INSERT OR UPDATE OF content,title ON public.aura_canvases FOR EACH ROW EXECUTE FUNCTION public.capture_canvas_revision();