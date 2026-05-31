/*
  Student Registry RLS fix — paste ALL of this into Supabase SQL Editor, then Run.
*/

ALTER TABLE public.eligible_students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to eligible_students" ON public.eligible_students;

CREATE POLICY "Allow all access to eligible_students"
ON public.eligible_students
FOR ALL
USING (true)
WITH CHECK (true);
