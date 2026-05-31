-- ─────────────────────────────────────────────────────────────────────────────
-- SVCI CLEARANCE PORTAL — OFFICIAL DEPARTMENTS & COURSE MAPPING
-- Paste and run this in your Supabase SQL Editor.
-- ─────────────────────────────────────────────────────────────────────────────

DELETE FROM public.department_courses;
DELETE FROM public.departments;

WITH new_depts AS (
  INSERT INTO public.departments (code, name) VALUES
    ('AED', 'Accounting Education Department'),
    ('ASTED', 'Arts, Sciences and Teachers Education Department'),
    ('BMED', 'Business Management Education Department'),
    ('CCJE', 'College of Criminal Justice Education Department'),
    ('CIHM', 'College of International Hospitality and Management Department'),
    ('CPED', 'Computer Engineering Department'),
    ('CSD', 'Computer Studies Department')
  RETURNING id, code
)
INSERT INTO public.department_courses (department_id, course_name)
-- AED (2)
SELECT id, 'BSA' FROM new_depts WHERE code = 'AED' UNION ALL
SELECT id, 'BSAIS' FROM new_depts WHERE code = 'AED' UNION ALL
-- ASTED (7)
SELECT id, 'BSED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BSNED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BPED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BEED' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'AB Philosophy' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'AB PolSci / BAPOS' FROM new_depts WHERE code = 'ASTED' UNION ALL
SELECT id, 'BSDA' FROM new_depts WHERE code = 'ASTED' UNION ALL
-- BMED (2)
SELECT id, 'BSBA' FROM new_depts WHERE code = 'BMED' UNION ALL
SELECT id, 'BSSW' FROM new_depts WHERE code = 'BMED' UNION ALL
-- CCJE (1)
SELECT id, 'BSCRIM' FROM new_depts WHERE code = 'CCJE' UNION ALL
-- CIHM (2)
SELECT id, 'BSHM' FROM new_depts WHERE code = 'CIHM' UNION ALL
SELECT id, 'BSTIM' FROM new_depts WHERE code = 'CIHM' UNION ALL
-- CPED (1)
SELECT id, 'BSCPE' FROM new_depts WHERE code = 'CPED' UNION ALL
-- CSD (2)
SELECT id, 'BSCS' FROM new_depts WHERE code = 'CSD' UNION ALL
SELECT id, 'BSIT' FROM new_depts WHERE code = 'CSD';

-- Sync student dept codes from course assignments
UPDATE public.students s
SET dept = d.code
FROM public.departments d
JOIN public.department_courses dc ON dc.department_id = d.id
WHERE s.course = dc.course_name;
