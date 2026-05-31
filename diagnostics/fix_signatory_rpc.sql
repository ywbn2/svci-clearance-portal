-- Fix for Signatory RPCs to match frontend calls

-- 1. Single Sign Clearance
CREATE OR REPLACE FUNCTION public.verify_and_sign_clearance(
    p_signatory_email text,
    p_signatory_id text,
    p_student_id text,
    p_office_name text,
    p_dept_code text,
    p_action text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_is_valid_signatory boolean;
    v_canonical_office text;
    v_current_clearances jsonb;
    v_target_key text;
BEGIN
    -- Verify signatory by id + email only (bypasses name/office mismatches)
    SELECT EXISTS (
        SELECT 1 FROM signatories
        WHERE id::text = p_signatory_id
          AND email = p_signatory_email
    ) INTO v_is_valid_signatory;

    IF NOT v_is_valid_signatory THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid signatory credentials.'
        );
    END IF;

    -- Get canonical office from the DB
    SELECT office INTO v_canonical_office
    FROM signatories
    WHERE id::text = p_signatory_id;

    -- Verify student exists
    IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id) THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Student not found.'
        );
    END IF;

    -- Validate action
    IF p_action NOT IN ('Cleared', 'Pending', 'Rejected') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Invalid action. Must be Cleared, Pending, or Rejected.'
        );
    END IF;

    -- Determine the correct JSONB key
    -- If dept_code is provided, the key is "DEPT_CODE OfficeName"
    IF p_dept_code IS NOT NULL AND p_dept_code != '' THEN
        v_target_key := p_dept_code || ' ' || v_canonical_office;
    ELSE
        v_target_key := v_canonical_office;
    END IF;

    -- Get current clearances
    SELECT COALESCE(office_clearances, '{}'::jsonb) INTO v_current_clearances
    FROM students WHERE id = p_student_id;

    -- Update student record
    UPDATE students
    SET office_clearances = jsonb_set(
        v_current_clearances,
        array[v_target_key],
        to_jsonb(p_action)
    )
    WHERE id = p_student_id;

    -- Log action
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        p_signatory_id,
        p_signatory_email,
        'Signatory',
        'Updated Student Clearance',
        'Student: ' || p_student_id || ' | Key: ' || v_target_key || ' | Action: ' || p_action,
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'Clearance ' || p_action || ' successfully!',
        'key', v_target_key
    );
END;
$$;


-- 2. Bulk Sign Clearance
CREATE OR REPLACE FUNCTION public.verify_and_bulk_sign_clearance(
    p_signatory_email text,
    p_signatory_id text,
    p_student_ids text[],
    p_office_name text,
    p_dept_code text,
    p_action text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_is_valid_signatory boolean;
    v_canonical_office text;
    v_current_clearances jsonb;
    v_target_key text;
    v_student_id text;
    v_updated_count int := 0;
BEGIN
    -- Verify signatory by id + email only
    SELECT EXISTS (
        SELECT 1 FROM signatories
        WHERE id::text = p_signatory_id
          AND email = p_signatory_email
    ) INTO v_is_valid_signatory;

    IF NOT v_is_valid_signatory THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid signatory credentials.'
        );
    END IF;

    -- Get canonical office from the DB
    SELECT office INTO v_canonical_office
    FROM signatories
    WHERE id::text = p_signatory_id;

    -- Validate action
    IF p_action NOT IN ('Cleared', 'Pending', 'Rejected') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Invalid action. Must be Cleared, Pending, or Rejected.'
        );
    END IF;

    -- Determine the correct JSONB key
    IF p_dept_code IS NOT NULL AND p_dept_code != '' THEN
        v_target_key := p_dept_code || ' ' || v_canonical_office;
    ELSE
        v_target_key := v_canonical_office;
    END IF;

    -- Bulk update loop
    FOREACH v_student_id IN ARRAY p_student_ids
    LOOP
        IF EXISTS (SELECT 1 FROM students WHERE id = v_student_id) THEN
            SELECT COALESCE(office_clearances, '{}'::jsonb) INTO v_current_clearances
            FROM students WHERE id = v_student_id;

            UPDATE students
            SET office_clearances = jsonb_set(
                v_current_clearances,
                array[v_target_key],
                to_jsonb(p_action)
            )
            WHERE id = v_student_id;

            v_updated_count := v_updated_count + 1;
        END IF;
    END LOOP;

    -- Log action
    IF v_updated_count > 0 THEN
        INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
        VALUES (
            p_signatory_id,
            p_signatory_email,
            'Signatory',
            'Bulk Updated Clearances',
            'Updated ' || v_updated_count || ' students | Key: ' || v_target_key || ' | Action: ' || p_action,
            NOW()
        );
    END IF;

    RETURN json_build_object(
        'success', true,
        'message', 'Successfully updated ' || v_updated_count || ' students.',
        'updated_count', v_updated_count,
        'key', v_target_key
    );
END;
$$;
