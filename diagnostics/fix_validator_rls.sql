-- Run this in your Supabase SQL Editor to fix the RLS issue for Validators

-- 1. This creates a policy that explicitly allows inserting/updating Validator accounts
CREATE POLICY "Allow operations for all roles" 
ON admin_users 
FOR ALL 
USING (true) 
WITH CHECK (true);

-- (Optional) If you just want to completely disable RLS for this table since it's an internal tool:
-- ALTER TABLE admin_users DISABLE ROW LEVEL SECURITY;
