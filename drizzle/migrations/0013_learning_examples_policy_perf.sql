ALTER POLICY "own_learning_select" ON public.aura_learning_examples USING (user_id = (select auth.uid()));
ALTER POLICY "own_learning_insert" ON public.aura_learning_examples WITH CHECK (user_id = (select auth.uid()) AND status = 'candidate');
ALTER POLICY "own_learning_update" ON public.aura_learning_examples USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND status = 'candidate');
ALTER POLICY "own_learning_delete" ON public.aura_learning_examples USING (user_id = (select auth.uid()));