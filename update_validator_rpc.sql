-- Run this in your Supabase SQL Editor to update the validation functions
-- This allows the system to verify secret keys against the new admin_users table

-- 1. Function for approving/revoking a single student
CREATE OR REPLACE FUNCTION verify_and_validate_requirements(
  p_validator_email TEXT,
  p_student_id TEXT,
  p_entered_key TEXT,
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_isValid BOOLEAN;
  v_current_approvals JSONB;
BEGIN
  -- Check new admin_users table first
  SELECT EXISTS (
    SELECT 1 FROM admin_users
    WHERE email = p_validator_email
      AND office = p_office_name
      AND secret_key = p_entered_key
      AND role = 'Validator'
  ) INTO v_isValid;

  -- Fallback to legacy signatories table if not found
  IF NOT v_isValid THEN
    SELECT EXISTS (
      SELECT 1 FROM signatories
      WHERE email = p_validator_email
        AND office = p_office_name
        AND secret_key = p_entered_key
        AND role = 'Validator'
    ) INTO v_isValid;
  END IF;

  IF NOT v_isValid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid secret key or unauthorized validator.');
  END IF;

  -- Get current approvals for student
  SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
  FROM students
  WHERE id = p_student_id;

  -- Update the student's record
  UPDATE students
  SET requirement_approvals = jsonb_set(v_current_approvals, array[p_office_name], to_jsonb(p_action))
  WHERE id = p_student_id;

  RETURN json_build_object('success', true, 'message', 'Requirement ' || p_action || ' successfully!');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. Function for BULK approving/revoking multiple students at once
CREATE OR REPLACE FUNCTION verify_and_bulk_validate_requirements(
  p_validator_email TEXT,
  p_student_ids TEXT[],
  p_entered_key TEXT,
  p_office_name TEXT,
  p_action TEXT
) RETURNS JSON AS $$
DECLARE
  v_isValid BOOLEAN;
  v_student_id TEXT;
  v_current_approvals JSONB;
BEGIN
  -- Check new admin_users table
  SELECT EXISTS (
    SELECT 1 FROM admin_users
    WHERE email = p_validator_email
      AND office = p_office_name
      AND secret_key = p_entered_key
      AND role = 'Validator'
  ) INTO v_isValid;

  -- Fallback to legacy signatories table
  IF NOT v_isValid THEN
    SELECT EXISTS (
      SELECT 1 FROM signatories
      WHERE email = p_validator_email
        AND office = p_office_name
        AND secret_key = p_entered_key
        AND role = 'Validator'
    ) INTO v_isValid;
  END IF;

  IF NOT v_isValid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid secret key or unauthorized validator.');
  END IF;

  -- Bulk update loop
  FOREACH v_student_id IN ARRAY p_student_ids
  LOOP
    SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
    FROM students
    WHERE id = v_student_id;

    UPDATE students
    SET requirement_approvals = jsonb_set(v_current_approvals, array[p_office_name], to_jsonb(p_action))
    WHERE id = v_student_id;
  END LOOP;

  RETURN json_build_object('success', true, 'message', 'Successfully processed students.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Reload schema cache just in case
NOTIFY pgrst, 'reload schema';
