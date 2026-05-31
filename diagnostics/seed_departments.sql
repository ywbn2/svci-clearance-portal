-- ─────────────────────────────────────────────────────────────────────────────
-- SVCI CLEARANCE PORTAL DEPARTMENTS & COURSE MAPPING SEED
-- Paste and run this in your Supabase SQL Editor.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Clear existing mappings to start fresh
DELETE FROM public.department_courses;
DELETE FROM public.departments;

-- 2. Insert Departments and save their IDs
WITH new_depts AS (
  INSERT INTO public.departments (code, name) VALUES
    ('CSD', 'College of Computer Studies'),
    ('AED', 'Applied Engineering and Accountancy'),
    ('CIHM', 'College of International Hospitality Management'),
    ('ASTED', 'Arts, Sciences and Teacher Education Department'),
    ('BMED', 'Business Management Education Department')
  RETURNING id, code
)
-- 3. Map courses to their respective departments
INSERT INTO public.department_courses (department_id, course_name)
SELECT id, 'BSCS' FROM new_depts WHERE code = 'CSD' UNION ALL
SELECT id, 'BSIT' FROM new_depts WHERE code = 'CSD' UNION ALL
SELECT id, 'BSDA' FROM new_depts WHERE code = 'CSD' UNION ALL
SELECT id, 'BSCPE' FROM new_depts WHERE code = 'CSD' UNION ALL

SELECT id, 'BSA' FROM new_depts WHERE code = 'AED' UNION ALL
SELECT id, 'BSAIS' FROM new_depts WHERE code = 'AED' UNION ALL
SELECT id, 'BSBA' FROM new_depts WHERE code = 'AED' UNION ALL

SELECT id, 'BSHM' FROM new_depts WHERE code = 'CIHM' UNION ALL
SELECT id, 'BSTIM' FROM new_depts WHERE code = 'CIHM' UNION ALL

SELECT id, 'BSED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BSNED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BPED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BEED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'AB Philosophy' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'AB PolSci / BAPOS' FROM new_depts WHERE code = 'ASTED' UNION ALL

SELECT id, 'BSCRIM' FROM new_depts WHERE code = 'BMED' UNION ALL
SELECT id, 'BSSW' FROM new_depts WHERE code = 'BMED';

-- 4. Sync existing student records to their correct department code
UPDATE public.students s
SET dept = d.code
FROM public.departments d
JOIN public.department_courses dc ON dc.department_id = d.id
WHERE s.course = dc.course_name;
