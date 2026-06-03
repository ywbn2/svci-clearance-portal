-- ══════════════════════════════════════════════════════════════════════════════
-- AGGRESSIVE FIX: Disable RLS + Allow All Access (Testing)
-- ══════════════════════════════════════════════════════════════════════════════
-- This script temporarily disables RLS to test if that's blocking Realtime
-- If this works, we'll know RLS is the culprit and can add it back properly

-- Step 1: Drop ALL existing policies on requirements
DROP POLICY IF EXISTS "Allow all users to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow authenticated users to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow users to update their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow users to delete their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow students to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to manage requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to update their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to delete their own requirements" ON public.requirements;

-- Step 2: Disable RLS entirely on requirements table (for testing)
ALTER TABLE public.requirements DISABLE ROW LEVEL SECURITY;

-- Step 3: Create a simple "allow all" policy just to be safe
ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations on requirements"
ON public.requirements
FOR ALL
USING (true)
WITH CHECK (true);

-- This is now completely open - if Realtime still doesn't work, it's not RLS
