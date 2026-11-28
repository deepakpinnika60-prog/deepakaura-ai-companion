CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE POLICY "own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text, avatar_url text, persona text NOT NULL DEFAULT 'default',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.profiles FOR ALL TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  IF lower(NEW.email) = 'justdeepak000@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE, user_id uuid NOT NULL, role text NOT NULL, content text NOT NULL, image_url text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON public.messages(conversation_id, created_at);
CREATE TABLE public.memories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, content text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.user_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL, path text NOT NULL, kind text NOT NULL DEFAULT 'file', mime_type text, size bigint, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.knowledge_chunks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, file_id uuid REFERENCES public.user_files(id) ON DELETE CASCADE, source_name text NOT NULL, chunk_index int NOT NULL DEFAULT 0, content text NOT NULL, embedding extensions.vector(1536), tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(source_name,'') || ' ' || content)) STORED, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON public.knowledge_chunks USING gin(tsv);
CREATE INDEX ON public.knowledge_chunks(user_id);
CREATE TABLE public.aura_meetings (id text PRIMARY KEY, user_id uuid NOT NULL, data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.aura_scheduled_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, kind text NOT NULL DEFAULT 'email', to_email text NOT NULL, subject text NOT NULL DEFAULT '', body text NOT NULL DEFAULT '', run_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'pending', sent_at timestamptz, error text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.max_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, goal text NOT NULL, status text NOT NULL DEFAULT 'queued', plan jsonb NOT NULL DEFAULT '[]', log jsonb NOT NULL DEFAULT '[]', artifacts jsonb NOT NULL DEFAULT '[]', inputs jsonb NOT NULL DEFAULT '[]', notes jsonb NOT NULL DEFAULT '[]', suggestions jsonb NOT NULL DEFAULT '[]', steps_done int NOT NULL DEFAULT 0, result text, error text, lease_until timestamptz, next_run_at timestamptz, parent_id uuid, repeat text, share_id text UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON public.max_tasks(user_id, created_at DESC);
CREATE INDEX ON public.max_tasks(status);
CREATE TABLE public.max_push_tokens (token text PRIMARY KEY, user_id uuid NOT NULL, platform text NOT NULL DEFAULT 'android', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.max_sent_mail (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, task_id uuid NOT NULL, to_addr text NOT NULL, subject text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.max_telegram_links (user_id uuid PRIMARY KEY, chat_id text NOT NULL, linked_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.mcp_connections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL, url text NOT NULL, status text NOT NULL DEFAULT 'pending', tools jsonb NOT NULL DEFAULT '[]', auth_meta jsonb NOT NULL DEFAULT '{}', oauth_state text, secret_ciphertext text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.operator_routines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, goal text NOT NULL, hour int NOT NULL DEFAULT 9, days int[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}', active boolean NOT NULL DEFAULT true, next_run timestamptz NOT NULL, last_run timestamptz, last_result text, last_error text, seen boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.operator_watches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), url text NOT NULL, what text NOT NULL, condition text NOT NULL DEFAULT 'change', target numeric, active boolean NOT NULL DEFAULT true, last_checked timestamptz, last_value text, last_number numeric, alert text, alert_at timestamptz, seen boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['conversations','messages','memories','user_files','knowledge_chunks','aura_meetings','aura_scheduled_tasks','max_tasks','max_push_tokens','max_sent_mail','max_telegram_links','mcp_connections','operator_routines','operator_watches'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "owner access" ON public.%I FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())', t);
  END LOOP;
END $$;

CREATE TABLE public.user_plans (user_id uuid PRIMARY KEY, plan text NOT NULL DEFAULT 'free', expires_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.aura_subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, plan text NOT NULL, status text NOT NULL DEFAULT 'active', current_period_end timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, plan));
CREATE TABLE public.usage_daily (user_id uuid NOT NULL, kind text NOT NULL, day date NOT NULL DEFAULT current_date, count int NOT NULL DEFAULT 0, PRIMARY KEY (user_id, kind, day));
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['user_plans','aura_subscriptions','usage_daily'] LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "owner read" ON public.%I FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),''admin''))', t);
  END LOOP;
END $$;

CREATE TABLE public.aura_payment_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, email text, plan text NOT NULL, amount numeric NOT NULL, utr_number text NOT NULL, status text NOT NULL DEFAULT 'pending', reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.aura_payment_requests TO authenticated;
GRANT ALL ON public.aura_payment_requests TO service_role;
ALTER TABLE public.aura_payment_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner or admin read" ON public.aura_payment_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "owner create pending" ON public.aura_payment_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'pending');
CREATE POLICY "admin update" ON public.aura_payment_requests FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.aura_error_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message text NOT NULL, stack text, route text, source text NOT NULL DEFAULT 'client', user_email text, resolved boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, UPDATE, DELETE ON public.aura_error_logs TO authenticated;
GRANT ALL ON public.aura_error_logs TO service_role;
ALTER TABLE public.aura_error_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin manage" ON public.aura_error_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.app_user_connections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, connector_id text NOT NULL, connection_key_ciphertext text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, connector_id));
CREATE TABLE public.aura_google_accounts (user_id uuid PRIMARY KEY, email text NOT NULL, refresh_token text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.published_sites (id text PRIMARY KEY, user_id uuid NOT NULL DEFAULT auth.uid(), html text NOT NULL, title text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.studio_site_settings (site_id text PRIMARY KEY REFERENCES public.published_sites(id) ON DELETE CASCADE, user_id uuid NOT NULL DEFAULT auth.uid(), custom_domain text, razorpay_key_id text, razorpay_key_secret text, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.studio_site_views (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id text NOT NULL, device text NOT NULL DEFAULT '', referrer text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.studio_app_records (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id text NOT NULL, collection text NOT NULL, data jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.studio_app_users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id text NOT NULL, email text NOT NULL, name text NOT NULL DEFAULT '', password_hash text NOT NULL, salt text NOT NULL, token_hash text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.studio_app_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id text NOT NULL, app_user_id uuid NOT NULL REFERENCES public.studio_app_users(id) ON DELETE CASCADE, role text NOT NULL);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['app_user_connections','aura_google_accounts','published_sites','studio_site_settings','studio_site_views','studio_app_records','studio_app_users','studio_app_roles'] LOOP
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.consume_usage(_user uuid, _kind text, _limit int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c int; pro boolean;
BEGIN
  pro := EXISTS (SELECT 1 FROM aura_subscriptions WHERE user_id=_user AND status='active' AND current_period_end > now())
      OR EXISTS (SELECT 1 FROM user_plans WHERE user_id=_user AND plan <> 'free' AND (expires_at IS NULL OR expires_at > now()))
      OR has_role(_user,'admin');
  IF pro THEN RETURN jsonb_build_object('ok',true,'plan','pro','remaining',-1); END IF;
  INSERT INTO usage_daily(user_id,kind,day,count) VALUES (_user,_kind,current_date,0) ON CONFLICT DO NOTHING;
  SELECT count INTO c FROM usage_daily WHERE user_id=_user AND kind=_kind AND day=current_date FOR UPDATE;
  IF c >= _limit THEN RETURN jsonb_build_object('ok',false,'plan','free','remaining',0,'limit',_limit); END IF;
  UPDATE usage_daily SET count=count+1 WHERE user_id=_user AND kind=_kind AND day=current_date;
  RETURN jsonb_build_object('ok',true,'plan','free','remaining',_limit-c-1,'limit',_limit);
END $$;
REVOKE EXECUTE ON FUNCTION public.consume_usage(uuid,text,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_usage(uuid,text,int) TO service_role;

CREATE OR REPLACE FUNCTION public.review_payment(_id uuid, _approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r aura_payment_requests;
BEGIN
  IF NOT has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE aura_payment_requests SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END, reviewed_at = now() WHERE id=_id RETURNING * INTO r;
  IF _approve AND r.id IS NOT NULL THEN
    INSERT INTO aura_subscriptions(user_id,plan,status,current_period_end) VALUES (r.user_id,r.plan,'active',now()+interval '30 days')
    ON CONFLICT (user_id,plan) DO UPDATE SET status='active', current_period_end=GREATEST(aura_subscriptions.current_period_end, now())+interval '30 days';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(query_embedding extensions.vector(1536), match_count int DEFAULT 8, similarity_threshold float DEFAULT 0.2)
RETURNS TABLE(id uuid, content text, source_name text, similarity float) LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT k.id, k.content, k.source_name, 1 - (k.embedding <=> query_embedding) AS similarity
  FROM knowledge_chunks k WHERE k.user_id = auth.uid() AND k.embedding IS NOT NULL
    AND 1 - (k.embedding <=> query_embedding) > similarity_threshold
  ORDER BY k.embedding <=> query_embedding LIMIT match_count
$$;

CREATE OR REPLACE FUNCTION public.match_knowledge_chunks_for(p_user uuid, query_embedding extensions.vector(1536), match_count int DEFAULT 8, similarity_threshold float DEFAULT 0.2)
RETURNS TABLE(id uuid, content text, source_name text, chunk_index int, similarity float) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
  SELECT k.id, k.content, k.source_name, k.chunk_index, 1 - (k.embedding <=> query_embedding)
  FROM knowledge_chunks k WHERE k.user_id = p_user AND k.embedding IS NOT NULL
    AND 1 - (k.embedding <=> query_embedding) > similarity_threshold
  ORDER BY k.embedding <=> query_embedding LIMIT match_count
$$;
REVOKE EXECUTE ON FUNCTION public.match_knowledge_chunks_for(uuid, extensions.vector, int, float) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks_for(uuid, extensions.vector, int, float) TO service_role;

CREATE OR REPLACE FUNCTION public.search_knowledge_text(p_user uuid, q text, match_count int DEFAULT 8)
RETURNS TABLE(id uuid, content text, source_name text, chunk_index int, rank real) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT k.id, k.content, k.source_name, k.chunk_index, ts_rank(k.tsv, websearch_to_tsquery('simple', q))
  FROM knowledge_chunks k
  WHERE k.user_id = p_user AND (auth.role() = 'service_role' OR p_user = auth.uid())
    AND (k.tsv @@ websearch_to_tsquery('simple', q) OR k.content ILIKE '%' || q || '%')
  ORDER BY 5 DESC LIMIT match_count
$$;

CREATE POLICY "avatars read" ON storage.objects FOR SELECT USING (bucket_id='avatars');
CREATE POLICY "own folder write" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id IN ('avatars','user-files','max-artifacts') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own folder read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id IN ('user-files','max-artifacts') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own folder update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id IN ('avatars','user-files','max-artifacts') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own folder delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id IN ('avatars','user-files','max-artifacts') AND (storage.foldername(name))[1] = auth.uid()::text);