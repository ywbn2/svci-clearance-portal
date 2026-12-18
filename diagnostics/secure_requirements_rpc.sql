-- ══════════════════════════════════════════════════════════════════════════════
-- SECURE REQUIREMENTS MANAGEMENT DATABASE PATCH
-- This script creates secure SECURITY DEFINER RPC functions for requirement
-- operations and configures strict Row Level Security (RLS) policies.
-- ══════════════════════════════════════════════════════════════════════════════

-- Enable pgcrypto for password hashing checks
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop existing secure functions to avoid parameter conflicts
DROP FUNCTION IF EXISTS public.post_new_requirement_secure(text, text, text, text, boolean, text, boolean);
DROP FUNCTION IF EXISTS public.update_requirement_secure(text, text, uuid, text, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.delete_requirement_secure(text, text, uuid, boolean);

-- ══════════════════════════════════════════════════════════════════════════════
-- 1. POST NEW REQUIREMENT SECURE
-- ══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.post_new_requirement_secure(
    p_author_email text,
    p_password text,
    p_office text,
    p_description text,
    p_mandatory boolean DEFAULT false,
    p_dept_code text DEFAULT NULL,
    p_is_admin boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id text;
    v_correct_hash text;
    v_sig_office text;
    v_sig_dept_code text;
    v_effective_office text;
    v_effective_dept_code text;
    v_new_requirement record;
BEGIN
    -- 1. Fetch user password hash and ID based on role
    IF p_is_admin THEN
        SELECT id::text, password INTO v_user_id, v_correct_hash
        FROM admin_users
        WHERE email = p_author_email
        LIMIT 1;
        v_effective_office := p_office;
        v_effective_dept_code := p_dept_code;
    ELSE
        SELECT id::text, password, office, dept_code INTO v_user_id, v_correct_hash, v_sig_office, v_sig_dept_code
        FROM signatories
        WHERE email = p_author_email
        LIMIT 1;
        v_effective_office := v_sig_office;
        v_effective_dept_code := v_sig_dept_code;
    END IF;

    -- 2. Verify user exists
    IF v_user_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid email address.'
        );
    END IF;

    -- 3. Verify password hash using crypt() with NULL-safe comparison
    IF p_password IS NULL
       OR v_correct_hash IS NULL
       OR v_correct_hash = ''
       OR crypt(p_password, REPLACE(v_correct_hash, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_hash, '$2b$', '$2a$') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid password.'
        );
    END IF;

    -- 4. Validate description is not empty
    IF p_description IS NULL OR TRIM(p_description) = '' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Description is required.'
        );
    END IF;

    -- 5. Validate office is provided
    IF v_effective_office IS NULL OR TRIM(v_effective_office) = '' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Office is required.'
        );
    END IF;

    -- 6. Insert new requirement using canonical office/dept_code for signatories
    INSERT INTO requirements (
        author,
        office,
        description,
        title,
        mandatory,
        dept_code,
        created_at
    )
    VALUES (
        p_author_email,
        v_effective_office,
        TRIM(p_description),
        SUBSTRING(TRIM(p_description), 1, 60),
        COALESCE(p_mandatory, false),
        v_effective_dept_code,
        NOW()
    )
    RETURNING * INTO v_new_requirement;

    -- 7. Log action to audit logs
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        v_user_id,
        p_author_email,
        CASE WHEN p_is_admin THEN 'Admin' ELSE 'Signatory' END,
        'Posted New Requirement',
        'Office: ' || v_effective_office || ' | Title: ' || v_new_requirement.title || ' | Mandatory: ' || v_new_requirement.mandatory,
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'Requirement posted successfully',
        'id', v_new_requirement.id,
        'author', v_new_requirement.author,
        'office', v_new_requirement.office,
        'description', v_new_requirement.description,
        'title', v_new_requirement.title,
        'mandatory', v_new_requirement.mandatory,
        'dept_code', v_new_requirement.dept_code,
        'created_at', v_new_requirement.created_at
    );
END;
$$;


-- ══════════════════════════════════════════════════════════════════════════════
-- 2. UPDATE REQUIREMENT SECURE
-- ══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.update_requirement_secure(
    p_author_email text,
    p_password text,
    p_requirement_id uuid,
    p_office text,
    p_description text,
    p_mandatory boolean DEFAULT false,
    p_is_admin boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id text;
    v_correct_hash text;
    v_sig_office text;
    v_effective_office text;
    v_existing_author text;
    v_updated_requirement record;
BEGIN
    -- 1. Fetch user password hash and ID based on role
    IF p_is_admin THEN
        SELECT id::text, password INTO v_user_id, v_correct_hash
        FROM admin_users
        WHERE email = p_author_email
        LIMIT 1;
        v_effective_office := p_office;
    ELSE
        SELECT id::text, password, office INTO v_user_id, v_correct_hash, v_sig_office
        FROM signatories
        WHERE email = p_author_email
        LIMIT 1;
        v_effective_office := v_sig_office;
    END IF;

    -- 2. Verify user exists
    IF v_user_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid email address.'
        );
    END IF;

    -- 3. Verify password hash using crypt() with NULL-safe comparison
    IF p_password IS NULL
       OR v_correct_hash IS NULL
       OR v_correct_hash = ''
       OR crypt(p_password, REPLACE(v_correct_hash, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_hash, '$2b$', '$2a$') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid password.'
        );
    END IF;

    -- 4. Verify requirement exists and fetch author
    SELECT author INTO v_existing_author
    FROM requirements
    WHERE id = p_requirement_id;

    IF v_existing_author IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Requirement not found.'
        );
    END IF;

    -- 5. Non-admins can only edit requirements they authored
    IF NOT p_is_admin AND v_existing_author <> p_author_email THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: You can only edit requirements you posted.'
        );
    END IF;

    -- 6. Validate inputs
    IF p_description IS NULL OR TRIM(p_description) = '' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Description is required.'
        );
    END IF;

    -- 7. Update requirement (enforcing signatory's canonical office)
    UPDATE requirements
    SET
        office = v_effective_office,
        description = TRIM(p_description),
        title = SUBSTRING(TRIM(p_description), 1, 60),
        mandatory = COALESCE(p_mandatory, false)
    WHERE id = p_requirement_id
    RETURNING * INTO v_updated_requirement;

    -- 8. Log action to audit logs
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        v_user_id,
        p_author_email,
        CASE WHEN p_is_admin THEN 'Admin' ELSE 'Signatory' END,
        'Edited Requirement',
        'Office: ' || v_effective_office || ' | Title: ' || v_updated_requirement.title || ' | Mandatory: ' || v_updated_requirement.mandatory,
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'Requirement updated successfully',
        'id', v_updated_requirement.id,
        'author', v_updated_requirement.author,
        'office', v_updated_requirement.office,
        'description', v_updated_requirement.description,
        'title', v_updated_requirement.title,
        'mandatory', v_updated_requirement.mandatory,
        'dept_code', v_updated_requirement.dept_code,
        'created_at', v_updated_requirement.created_at
    );
END;
$$;


-- ══════════════════════════════════════════════════════════════════════════════
-- 3. DELETE REQUIREMENT SECURE
-- ══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.delete_requirement_secure(
    p_author_email text,
    p_password text,
    p_requirement_id uuid,
    p_is_admin boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id text;
    v_correct_hash text;
    v_existing_author text;
    v_deleted_title text;
BEGIN
    -- 1. Fetch user password hash and ID based on role
    IF p_is_admin THEN
        SELECT id::text, password INTO v_user_id, v_correct_hash
        FROM admin_users
        WHERE email = p_author_email
        LIMIT 1;
    ELSE
        SELECT id::text, password INTO v_user_id, v_correct_hash
        FROM signatories
        WHERE email = p_author_email
        LIMIT 1;
    END IF;

    -- 2. Verify user exists
    IF v_user_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid email address.'
        );
    END IF;

    -- 3. Verify password hash using crypt() with NULL-safe comparison
    IF p_password IS NULL
       OR v_correct_hash IS NULL
       OR v_correct_hash = ''
       OR crypt(p_password, REPLACE(v_correct_hash, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_hash, '$2b$', '$2a$') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid password.'
        );
    END IF;

    -- 4. Verify requirement exists and fetch details
    SELECT author, title INTO v_existing_author, v_deleted_title
    FROM requirements
    WHERE id = p_requirement_id;

    IF v_existing_author IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Requirement not found.'
        );
    END IF;

    -- 5. Non-admins can only delete requirements they authored
    IF NOT p_is_admin AND v_existing_author <> p_author_email THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: You can only delete requirements you posted.'
        );
    END IF;

    -- 6. Delete requirement
    DELETE FROM requirements
    WHERE id = p_requirement_id;

    -- 7. Log action to audit logs
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        v_user_id,
        p_author_email,
        CASE WHEN p_is_admin THEN 'Admin' ELSE 'Signatory' END,
        'Deleted Requirement',
        'Title: ' || v_deleted_title,
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'Requirement deleted successfully'
    );
END;
$$;


-- ══════════════════════════════════════════════════════════════════════════════
-- 4. HARDEN ROW LEVEL SECURITY
-- ══════════════════════════════════════════════════════════════════════════════

-- Enable Row Level Security
ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;

-- Drop ALL existing policies on requirements to start with a clean slate
DROP POLICY IF EXISTS "Allow all users to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow authenticated users to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow users to update their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow users to delete their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow all operations on requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow students to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to manage requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to read requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow admins to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to insert requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to update their own requirements" ON public.requirements;
DROP POLICY IF EXISTS "Allow signatories to delete their own requirements" ON public.requirements;

-- Create policy to allow EVERYONE (anon and authenticated) to SELECT (view) requirements
CREATE POLICY "Allow all users to read requirements"
ON public.requirements
FOR SELECT
USING (true);

-- Crucial: We do NOT create any INSERT, UPDATE, or DELETE policies.
-- By default, PostgreSQL blocks all writes if RLS is enabled and no matching write policies exist.
-- The secure RPC functions will still be able to write because they are declared as SECURITY DEFINER
-- (running with owner privileges, which bypasses RLS).

-- Grant execute permissions to anon and authenticated roles
GRANT EXECUTE ON FUNCTION public.post_new_requirement_secure(text, text, text, text, boolean, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_requirement_secure(text, text, uuid, text, text, boolean, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_requirement_secure(text, text, uuid, boolean) TO anon, authenticated;

-- Reload postgrest schema to reflect new functions
NOTIFY pgrst, 'reload schema';
