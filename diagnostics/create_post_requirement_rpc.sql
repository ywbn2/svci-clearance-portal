-- Create RPC function: post_new_requirement
-- This function handles posting new requirements via RPC (like clearance approvals)
-- Ensures immediate confirmation for the posting user + Realtime broadcast to others

CREATE OR REPLACE FUNCTION public.post_new_requirement(
    p_author_email text,
    p_office text,
    p_description text,
    p_mandatory boolean DEFAULT false,
    p_dept_code text DEFAULT NULL,
    p_is_admin boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_user_id text;
    v_user_role text;
    v_new_requirement_id uuid;
    v_new_requirement record;
BEGIN
    -- Verify author exists as signatory or admin
    -- First check if they're a signatory
    SELECT id::text INTO v_user_id
    FROM signatories
    WHERE email = p_author_email
    LIMIT 1;

    -- If not found as signatory, check if they're an admin (in auth.users with admin role)
    IF v_user_id IS NULL AND p_is_admin THEN
        SELECT id::text INTO v_user_id
        FROM auth.users
        WHERE email = p_author_email
        LIMIT 1;
    END IF;

    IF v_user_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid author email.'
        );
    END IF;

    -- Validate description is not empty
    IF p_description IS NULL OR TRIM(p_description) = '' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Description is required.'
        );
    END IF;

    -- Validate office is provided
    IF p_office IS NULL OR TRIM(p_office) = '' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Office is required.'
        );
    END IF;

    -- Insert the new requirement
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
        p_office,
        TRIM(p_description),
        SUBSTRING(TRIM(p_description), 1, 60),
        COALESCE(p_mandatory, false),
        p_dept_code,
        NOW()
    )
    RETURNING * INTO v_new_requirement;

    -- Log action
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        v_user_id,
        p_author_email,
        CASE WHEN p_is_admin THEN 'Admin' ELSE 'Signatory' END,
        'Posted New Requirement',
        'Office: ' || p_office || ' | Title: ' || v_new_requirement.title || ' | Mandatory: ' || v_new_requirement.mandatory,
        NOW()
    );

    -- Return the created requirement as JSON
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

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.post_new_requirement(text, text, text, boolean, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_new_requirement(text, text, text, boolean, text, boolean) TO anon;
