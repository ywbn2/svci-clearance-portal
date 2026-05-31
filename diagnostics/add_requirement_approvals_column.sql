-- Run this in your Supabase SQL Editor
-- This adds the missing 'requirement_approvals' column to the students table to store Validator approvals.

ALTER TABLE students 
ADD COLUMN IF NOT EXISTS requirement_approvals JSONB DEFAULT '{}'::jsonb;

-- Refresh the schema cache
NOTIFY pgrst, 'reload schema';
