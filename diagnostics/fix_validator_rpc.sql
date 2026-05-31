-- ─────────────────────────────────────────────────────────────────────────────
-- FIX v2: Two issues corrected:
--   1. Removed "updated_at = NOW()" from UPDATE — students table has no such column
--   2. Removed "AND office = p_office_name" from auth check — prevents naming
--      mismatch between stale sessions and the DB. Validator is verified by
--      id + email only (sufficient — login already validated credentials).
--      The office name is still used as the key in requirement_approvals.
-- Run this in your Supabase SQL Editor.
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 1. Single student approve / revoke ───────────────────────────────────────
CREATE OR REPLACE FUNCTION verify_and_validate_single_requirement(
  p_validator_email TEXT,
  p_validator_id TEXT,
  p_student_id TEXT,
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_is_valid_validator BOOLEAN;
  v_current_approvals JSONB;
  v_canonical_office TEXT;
BEGIN
  -- Verify validator by id + email only (no office check — prevents naming mismatch)
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid validator credentials.'
    );
  END IF;

  -- Get the canonical office name from DB (source of truth)
  SELECT office INTO v_canonical_office
  FROM validators
  WHERE id = p_validator_id;

  -- Verify student exists
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Student not found.'
    );
  END IF;

  -- Validate action value
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action. Must be Approved, Pending, or Rejected.'
    );
  END IF;

  -- Get current approvals
  SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
  FROM students WHERE id = p_student_id;

  -- Update using the canonical office name from DB (not the session value)
  -- NOTE: updated_at removed — column does not exist on students table
  UPDATE students
  SET requirement_approvals = jsonb_set(
    v_current_approvals,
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


-- ── 2. Bulk approve / revoke ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION verify_and_validate_bulk_requirements(
  p_validator_email TEXT,
  p_validator_id TEXT,
  p_student_ids TEXT[],
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_is_valid_validator BOOLEAN;
  v_current_approvals JSONB;
  v_student_id TEXT;
  v_updated_count INTEGER := 0;
  v_canonical_office TEXT;
BEGIN
  -- Verify validator by id + email only
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid validator credentials.'
    );
  END IF;

  -- Get canonical office from DB
  SELECT office INTO v_canonical_office
  FROM validators
  WHERE id = p_validator_id;

  -- Validate action value
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action.'
    );
  END IF;

  -- Bulk update loop
  -- NOTE: updated_at removed — column does not exist on students table
  FOREACH v_student_id IN ARRAY p_student_ids
  LOOP
    IF EXISTS (SELECT 1 FROM students WHERE id = v_student_id) THEN
      SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
      FROM students WHERE id = v_student_id;

      UPDATE students
      SET requirement_approvals = jsonb_set(
        v_current_approvals,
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


-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
