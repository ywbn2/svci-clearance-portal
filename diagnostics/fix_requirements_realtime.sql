-- ══════════════════════════════════════════════════════════════════════════════
-- FIX: Enable Realtime + RLS Policies for Requirements Table
-- ══════════════════════════════════════════════════════════════════════════════
-- This script ensures:
-- 1. Realtime is enabled on requirements table
-- 2. Students can READ requirements
-- 3. Admins/Signatories can POST requirements
-- 4. Proper RLS policies allow real-time events to broadcast

-- ══════════════════════════════════════════════════════════════════════════════
-- Step 1: Enable Row Level Security on requirements table
-- ══════════════════════════════════════════════════════════════════════════════
ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;

-- ══════════════════════════════════════════════════════════════════════════════
-- Step 2: Drop existing policies (if any) to avoid conflicts
-- ══════════════════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "Allow students to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to manage requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to insert requirements" ON public.requirements;

-- ══════════════════════════════════════════════════════════════════════════════
-- Step 3: CREATE POLICIES (Simplified - Trust RPC for authorization)
-- ══════════════════════════════════════════════════════════════════════════════

-- Policy 1: Allow ALL users to READ requirements (required for Realtime to broadcast)
CREATE POLICY "Allow all users to read requirements"
ON public.requirements
FOR SELECT
USING (true);

-- Policy 2: Allow authenticated users to INSERT (RPC does authorization on server side)
CREATE POLICY "Allow authenticated users to insert requirements"
ON public.requirements
FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Policy 3: Allow users to UPDATE requirements they authored
CREATE POLICY "Allow users to update their own requirements"
ON public.requirements
FOR UPDATE
USING (author = auth.jwt()->>'email');

-- Policy 4: Allow users to DELETE requirements they authored
CREATE POLICY "Allow users to delete their own requirements"
ON public.requirements
FOR DELETE
USING (author = auth.jwt()->>'email');

-- ══════════════════════════════════════════════════════════════════════════════
-- Step 4: Realtime publication is ALREADY enabled on requirements table
-- ══════════════════════════════════════════════════════════════════════════════
-- The requirements table is already part of supabase_realtime publication
-- No action needed for this step

-- ══════════════════════════════════════════════════════════════════════════════
-- Step 5: Verify the policies and replication are set up
-- ══════════════════════════════════════════════════════════════════════════════
-- Run this query to verify:
-- SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = 'requirements';
-- SELECT * FROM information_schema.table_privileges WHERE table_name = 'requirements';
