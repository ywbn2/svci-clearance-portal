-- Run this in your Supabase SQL Editor to add the new columns for Validator accounts in admin_users

ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS office TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS secret_key TEXT;
