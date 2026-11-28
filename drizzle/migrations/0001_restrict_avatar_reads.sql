DROP POLICY IF EXISTS "avatars read" ON storage.objects;
CREATE POLICY "avatars own read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (auth.uid())::text);