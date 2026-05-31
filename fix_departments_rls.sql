-- Run this in the Supabase SQL Editor to fix Departments admin CRUD.
-- The portal uses the anon key (custom auth), so departments/department_courses
-- need permissive RLS policies like courses.

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_courses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to departments" ON public.departments;
DROP POLICY IF EXISTS "Allow all access to department_courses" ON public.department_courses;

CREATE POLICY "Allow all access to departments"
ON public.departments
FOR ALL
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow all access to department_courses"
ON public.department_courses
FOR ALL
USING (true)
WITH CHECK (true);
