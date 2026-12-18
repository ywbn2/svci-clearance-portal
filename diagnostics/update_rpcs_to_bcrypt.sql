-- ─────────────────────────────────────────────────────────────────────────────
-- SUPABASE BCRYPT SECRET KEY PATCH (COMPATIBILITY RESOLVED)
-- This script updates the database RPCs to verify Bcrypt-hashed secret keys
-- of validators and signatories. It automatically handles both $2b$ and $2a$
-- formats by internally normalizing the hash prefix when passing to pgcrypto's crypt().
--
-- Instructions:
-- 1. Open your Supabase Dashboard.
-- 2. Go to the SQL Editor.
-- 3. Click "New Query", paste the content of this file, and click "Run".
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable the pgcrypto extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop existing functions to avoid parameter list or return type mismatch errors (including all legacy overloads)
DROP FUNCTION IF EXISTS public.verify_and_validate_single_requirement(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_validate_single_requirement(text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_validate_bulk_requirements(text, text, text[], text, text);
DROP FUNCTION IF EXISTS public.verify_and_validate_bulk_requirements(text, text, text[], text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_sign_clearance(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_sign_clearance(text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_bulk_sign_clearance(text, text[], text, text, text);
DROP FUNCTION IF EXISTS public.verify_and_bulk_sign_clearance(text, text, text[], text, text, text);

-- ── 1. VALIDATORS: Single student approve / revoke ───────────────────────────
CREATE OR REPLACE FUNCTION verify_and_validate_single_requirement(
  p_validator_email TEXT,
  p_validator_id TEXT,
  p_student_id TEXT,
  p_entered_key TEXT,
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_is_valid_validator BOOLEAN;
  v_canonical_office TEXT;
  v_correct_key TEXT;
  v_val_dept_code TEXT;
  v_student_dept TEXT;
BEGIN
  -- Verify active validator by id + email
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
      AND COALESCE(active, true) = true
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid or deactivated validator credentials.'
    );
  END IF;

  -- Get the canonical office name, dept_code, and true secret key from DB
  SELECT office, secret_key, dept_code INTO v_canonical_office, v_correct_key, v_val_dept_code
  FROM validators
  WHERE id = p_validator_id;

  -- Verify the secret key strictly using bcrypt crypt() with NULL-safe comparison
  IF p_entered_key IS NULL
     OR v_correct_key IS NULL
     OR v_correct_key = ''
     OR crypt(p_entered_key, REPLACE(v_correct_key, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_key, '$2b$', '$2a$') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid secret key. You cannot approve this requirement.'
    );
  END IF;

  -- Verify student exists and check department scope if validator is department-scoped
  SELECT dept INTO v_student_dept FROM students WHERE id = p_student_id;
  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Student not found.'
    );
  END IF;

  IF v_val_dept_code IS NOT NULL AND TRIM(v_val_dept_code) <> '' THEN
    IF UPPER(TRIM(COALESCE(v_student_dept, ''))) <> UPPER(TRIM(v_val_dept_code)) THEN
      RETURN json_build_object(
        'success', false,
        'message', 'Unauthorized: Student belongs to a different department.'
      );
    END IF;
  END IF;

  -- Validate action value
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action. Must be Approved, Pending, or Rejected.'
    );
  END IF;

  -- Update using the canonical office name from DB
  UPDATE students
  SET requirement_approvals = jsonb_set(
    COALESCE(requirement_approvals, '{}'::jsonb),
    array[v_canonical_office],
    to_jsonb(p_action)
  )
  WHERE id = p_student_id;

  -- Insert audit log
  INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
  VALUES (
    p_validator_id,
    p_validator_email,
    'Validator',
    'Updated Student Requirement',
    'Student: ' || p_student_id || ' | Office: ' || v_canonical_office || ' | Action: ' || p_action,
    NOW()
  );

  RETURN json_build_object(
    'success', true,
    'message', 'Requirement ' || p_action || ' successfully!',
    'office', v_canonical_office
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ── 2. VALIDATORS: Bulk approve / revoke ──────────────────────────────────────
CREATE OR REPLACE FUNCTION verify_and_validate_bulk_requirements(
  p_validator_email TEXT,
  p_validator_id TEXT,
  p_student_ids TEXT[],
  p_entered_key TEXT,
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_is_valid_validator BOOLEAN;
  v_updated_count INTEGER := 0;
  v_canonical_office TEXT;
  v_correct_key TEXT;
  v_val_dept_code TEXT;
  v_student_dept TEXT;
  v_student_id TEXT;
BEGIN
  -- Verify active validator by id + email
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
      AND COALESCE(active, true) = true
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid or deactivated validator credentials.'
    );
  END IF;

  -- Get canonical office, dept_code, and true secret key from DB
  SELECT office, secret_key, dept_code INTO v_canonical_office, v_correct_key, v_val_dept_code
  FROM validators
  WHERE id = p_validator_id;

  -- Verify the secret key strictly using bcrypt crypt() with NULL-safe comparison
  IF p_entered_key IS NULL
     OR v_correct_key IS NULL
     OR v_correct_key = ''
     OR crypt(p_entered_key, REPLACE(v_correct_key, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_key, '$2b$', '$2a$') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid secret key. You cannot approve these requirements.'
    );
  END IF;

  -- Validate action value
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action.'
    );
  END IF;

  -- Bulk update loop (enforcing department scope when validator is dept-scoped)
  FOREACH v_student_id IN ARRAY p_student_ids
  LOOP
    SELECT dept INTO v_student_dept FROM students WHERE id = v_student_id;
    IF FOUND THEN
      IF v_val_dept_code IS NOT NULL AND TRIM(v_val_dept_code) <> ''
         AND UPPER(TRIM(COALESCE(v_student_dept, ''))) <> UPPER(TRIM(v_val_dept_code)) THEN
        CONTINUE;
      END IF;

      UPDATE students
      SET requirement_approvals = jsonb_set(
        COALESCE(requirement_approvals, '{}'::jsonb),
        array[v_canonical_office],
        to_jsonb(p_action)
      )
      WHERE id = v_student_id;

      v_updated_count := v_updated_count + 1;
    END IF;
  END LOOP;

  -- Audit bulk action
  INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
  VALUES (
    p_validator_id,
    p_validator_email,
    'Validator',
    'Bulk Updated Requirements',
    'Office: ' || v_canonical_office || ' | Action: ' || p_action || ' | Students Updated: ' || v_updated_count,
    NOW()
  );

  RETURN json_build_object(
    'success', true,
    'message', 'Successfully updated ' || v_updated_count || ' student(s).',
    'office', v_canonical_office
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ── 3. SIGNATORIES: Single student sign ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_and_sign_clearance(
    p_signatory_email text,
    p_student_id text,
    p_entered_key text,
    p_office_name text,
    p_action text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_signatory_id text;
    v_canonical_office text;
    v_correct_key text;
    v_dept_code text;
    v_target_key text;
    v_signing_enabled boolean;
    v_office_deps jsonb;
    v_dep text;
    v_student_dept text;
    v_student_clearances jsonb;
    v_dep_cleared boolean;
BEGIN
    -- Enforce global signing window
    SELECT signing_enabled, office_dependencies INTO v_signing_enabled, v_office_deps
    FROM app_settings WHERE id = 1;

    IF COALESCE(v_signing_enabled, false) = false THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Clearance signing is currently disabled by the administrator.'
        );
    END IF;

    -- Fetch the signatory profile
    SELECT id::text, office, secret_key, dept_code INTO v_signatory_id, v_canonical_office, v_correct_key, v_dept_code
    FROM signatories
    WHERE email = p_signatory_email;

    IF v_signatory_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid signatory email.'
        );
    END IF;

    -- Verify the secret key strictly using bcrypt crypt() with NULL-safe comparison
    IF p_entered_key IS NULL
       OR v_correct_key IS NULL
       OR v_correct_key = ''
       OR crypt(p_entered_key, REPLACE(v_correct_key, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_key, '$2b$', '$2a$') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Invalid Secret Key'
        );
    END IF;

    -- Verify student exists and fetch dept + clearances
    SELECT dept, COALESCE(office_clearances, '{}'::jsonb)
    INTO v_student_dept, v_student_clearances
    FROM students WHERE id = p_student_id;

    IF NOT FOUND THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Student not found.'
        );
    END IF;

    -- Enforce department scope for department-scoped signatories
    IF v_dept_code IS NOT NULL AND TRIM(v_dept_code) <> '' THEN
        IF UPPER(TRIM(COALESCE(v_student_dept, ''))) <> UPPER(TRIM(v_dept_code)) THEN
            RETURN json_build_object(
                'success', false,
                'message', 'Unauthorized: Student belongs to a different department.'
            );
        END IF;
    END IF;

    -- Validate action
    IF p_action NOT IN ('Cleared', 'Pending', 'Rejected') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Invalid action. Must be Cleared, Pending, or Rejected.'
        );
    END IF;

    -- Enforce office dependencies when approving clearance
    IF p_action = 'Cleared' AND v_office_deps ? v_canonical_office THEN
        FOR v_dep IN SELECT jsonb_array_elements_text(v_office_deps -> v_canonical_office)
        LOOP
            v_dep_cleared := (
                (v_student_dept IS NOT NULL AND TRIM(v_student_dept) <> '' AND v_student_clearances ->> (TRIM(v_student_dept) || ' ' || v_dep) = 'Cleared')
                OR (NOT (v_student_clearances ? (TRIM(COALESCE(v_student_dept, '')) || ' ' || v_dep)) AND v_student_clearances ->> v_dep = 'Cleared')
            );
            IF NOT COALESCE(v_dep_cleared, false) THEN
                RETURN json_build_object(
                    'success', false,
                    'message', 'Prerequisite office not cleared yet: ' || v_dep
                );
            END IF;
        END LOOP;
    END IF;

    -- Determine the correct JSONB key
    IF v_dept_code IS NOT NULL AND v_dept_code != '' THEN
        v_target_key := v_dept_code || ' ' || v_canonical_office;
    ELSE
        v_target_key := v_canonical_office;
    END IF;

    -- Update student record directly in one atomic operation
    UPDATE students
    SET office_clearances = jsonb_set(
        COALESCE(office_clearances, '{}'::jsonb),
        array[v_target_key],
        to_jsonb(p_action)
    )
    WHERE id = p_student_id;

    -- Log action
    INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
    VALUES (
        v_signatory_id,
        p_signatory_email,
        'Signatory',
        'Updated Student Clearance',
        'Student: ' || p_student_id || ' | Key: ' || v_target_key || ' | Action: ' || p_action,
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'Action Successful',
        'key', v_target_key
    );
END;
$$;


-- ── 4. SIGNATORIES: Bulk sign clearances ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_and_bulk_sign_clearance(
    p_signatory_email text,
    p_student_ids text[],
    p_entered_key text,
    p_office_name text,
    p_action text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_signatory_id text;
    v_canonical_office text;
    v_correct_key text;
    v_dept_code text;
    v_target_key text;
    v_student_id text;
    v_updated_count int := 0;
    v_signing_enabled boolean;
    v_office_deps jsonb;
    v_dep text;
    v_student_dept text;
    v_student_clearances jsonb;
    v_dep_cleared boolean;
    v_locked boolean;
BEGIN
    -- Enforce global signing window
    SELECT signing_enabled, office_dependencies INTO v_signing_enabled, v_office_deps
    FROM app_settings WHERE id = 1;

    IF COALESCE(v_signing_enabled, false) = false THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Clearance signing is currently disabled by the administrator.'
        );
    END IF;

    -- Fetch the signatory profile
    SELECT id::text, office, secret_key, dept_code INTO v_signatory_id, v_canonical_office, v_correct_key, v_dept_code
    FROM signatories
    WHERE email = p_signatory_email;

    IF v_signatory_id IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Unauthorized: Invalid signatory email.'
        );
    END IF;

    -- Verify the secret key strictly using bcrypt crypt() with NULL-safe comparison
    IF p_entered_key IS NULL
       OR v_correct_key IS NULL
       OR v_correct_key = ''
       OR crypt(p_entered_key, REPLACE(v_correct_key, '$2b$', '$2a$')) IS DISTINCT FROM REPLACE(v_correct_key, '$2b$', '$2a$') THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Invalid Secret Key'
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
    IF v_dept_code IS NOT NULL AND v_dept_code != '' THEN
        v_target_key := v_dept_code || ' ' || v_canonical_office;
    ELSE
        v_target_key := v_canonical_office;
    END IF;

    -- Bulk update loop with department scope & prerequisite dependency enforcement
    FOREACH v_student_id IN ARRAY p_student_ids
    LOOP
        SELECT dept, COALESCE(office_clearances, '{}'::jsonb)
        INTO v_student_dept, v_student_clearances
        FROM students WHERE id = v_student_id;

        IF FOUND THEN
            IF v_dept_code IS NOT NULL AND TRIM(v_dept_code) <> ''
               AND UPPER(TRIM(COALESCE(v_student_dept, ''))) <> UPPER(TRIM(v_dept_code)) THEN
                CONTINUE;
            END IF;

            v_locked := false;
            IF p_action = 'Cleared' AND v_office_deps ? v_canonical_office THEN
                FOR v_dep IN SELECT jsonb_array_elements_text(v_office_deps -> v_canonical_office)
                LOOP
                    v_dep_cleared := (
                        (v_student_dept IS NOT NULL AND TRIM(v_student_dept) <> '' AND v_student_clearances ->> (TRIM(v_student_dept) || ' ' || v_dep) = 'Cleared')
                        OR (NOT (v_student_clearances ? (TRIM(COALESCE(v_student_dept, '')) || ' ' || v_dep)) AND v_student_clearances ->> v_dep = 'Cleared')
                    );
                    IF NOT COALESCE(v_dep_cleared, false) THEN
                        v_locked := true;
                        EXIT;
                    END IF;
                END LOOP;
            END IF;

            IF v_locked THEN
                CONTINUE;
            END IF;

            UPDATE students
            SET office_clearances = jsonb_set(
                COALESCE(office_clearances, '{}'::jsonb),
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
            v_signatory_id,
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


-- Reload schema cache to apply changes
NOTIFY pgrst, 'reload schema';
