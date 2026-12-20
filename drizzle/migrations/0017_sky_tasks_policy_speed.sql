ALTER POLICY "Owners read their Sky Cloud tasks" ON public.sky_tasks USING ((select auth.uid()) = user_id);
ALTER POLICY "Owners add their Sky Cloud tasks" ON public.sky_tasks WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "Owners change their Sky Cloud tasks" ON public.sky_tasks USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "Owners delete their Sky Cloud tasks" ON public.sky_tasks USING ((select auth.uid()) = user_id);