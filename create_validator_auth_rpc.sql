-- Validator Authentication & Authorization RPC Functions
-- These ensure validators have proper authorization before updating student records

-- Function for approving/revoking requirements for a single student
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
BEGIN
  -- Verify validator exists and has correct office assignment
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
      AND office = p_office_name
      AND active = true
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid validator credentials or office assignment.'
    );
  END IF;

  -- Verify student exists
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Student not found.'
    );
  END IF;

  -- Validate action
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action. Must be Approved, Pending, or Rejected.'
    );
  END IF;

  -- Get current approvals
  SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
  FROM students WHERE id = p_student_id;

  -- Update the student's requirement approval
  UPDATE students
  SET 
    requirement_approvals = jsonb_set(v_current_approvals, array[p_office_name], to_jsonb(p_action)),
    updated_at = NOW()
  WHERE id = p_student_id;

  -- Insert audit log
  INSERT INTO audit_logs (user_id, user_name, user_role, action, details, created_at)
  VALUES (
    p_validator_id,
    p_validator_email,
    'Validator',
    'Updated Student Requirement',
    'Student: ' || p_student_id || ' | Office: ' || p_office_name || ' | Action: ' || p_action,
    NOW()
  );

  RETURN json_build_object(
    'success', true,
    'message', 'Requirement ' || p_action || ' successfully!'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function for bulk approving/revoking requirements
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
BEGIN
  -- Verify validator
  SELECT EXISTS (
    SELECT 1 FROM validators
    WHERE id = p_validator_id
      AND email = p_validator_email
      AND office = p_office_name
      AND active = true
  ) INTO v_is_valid_validator;

  IF NOT v_is_valid_validator THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Unauthorized: Invalid validator credentials.'
    );
  END IF;

  -- Validate action
  IF p_action NOT IN ('Approved', 'Pending', 'Rejected') THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid action.'
    );
  END IF;

  -- Bulk update
  FOREACH v_student_id IN ARRAY p_student_ids
  LOOP
    IF EXISTS (SELECT 1 FROM students WHERE id = v_student_id) THEN
      SELECT COALESCE(requirement_approvals, '{}'::jsonb) INTO v_current_approvals
      FROM students WHERE id = v_student_id;

      UPDATE students
      SET 
        requirement_approvals = jsonb_set(v_current_approvals, array[p_office_name], to_jsonb(p_action)),
        updated_at = NOW()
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
    'Office: ' || p_office_name || ' | Action: ' || p_action || ' | Students Updated: ' || v_updated_count,
    NOW()
  );

  RETURN json_build_object(
    'success', true,
    'message', 'Successfully updated ' || v_updated_count || ' student(s).'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Reload schema
NOTIFY pgrst, 'reload schema';
