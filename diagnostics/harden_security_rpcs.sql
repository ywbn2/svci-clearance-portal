-- ─────────────────────────────────────────────────────────────────────────────
-- SVCI MODERN CLEARANCE SYSTEM — SERVER-SIDE SECURITY HARDENING RPCs
--
-- What this script hardens:
--   1. Server-side Login RPC (authenticate_portal_user) — never returns password or secret_key hashes
--   2. Server-side Session Verification RPC (verify_portal_session) — blocks localStorage role spoofing
--   3. Server-side Validation Override / Revoke RPC (verify_and_override_validation)
--   4. Server-side Password & Secret Key Change RPCs (verify_and_change_password, verify_and_change_secret_key)
--   5. Server-side Super Admin Verification RPC (verify_super_admin_password)
--   6. Server-side OTP table & RPCs (verification_otps, create_verification_otp, verify_and_consume_otp)
--      with 10-minute TTL and 5-attempt lockout
--
-- Instructions:
--   1. Open your Supabase Dashboard -> SQL Editor -> New Query.
--   2. Paste this entire file and click "Run".
-- ─────────────────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Helper: safe bcrypt verification handling both $2b$ and $2a$ ─────────────
CREATE OR REPLACE FUNCTION public._verify_bcrypt(p_plain TEXT, p_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_norm TEXT;
BEGIN
  IF p_plain IS NULL OR p_hash IS NULL OR p_hash = '' THEN
    RETURN FALSE;
  END IF;
  v_norm := REPLACE(p_hash, '$2b$', '$2a$');
  RETURN crypt(p_plain, v_norm) IS NOT DISTINCT FROM v_norm;
END;
$$;

REVOKE ALL ON FUNCTION public._verify_bcrypt(TEXT, TEXT) FROM PUBLIC;

-- ── 1. Server-side Authentication RPC ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.authenticate_portal_user(
  p_identifier TEXT,
  p_password TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_ident TEXT := TRIM(COALESCE(p_identifier, ''));
  v_admin RECORD;
  v_val RECORD;
  v_sig RECORD;
  v_student RECORD;
BEGIN
  IF v_ident = '' OR COALESCE(p_password, '') = '' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Please fill all fields.');
  END IF;

  -- 1. Admin accounts (case-insensitive email)
  SELECT * INTO v_admin FROM public.admin_users WHERE LOWER(TRIM(email)) = LOWER(v_ident) LIMIT 1;
  IF FOUND AND public._verify_bcrypt(p_password, v_admin.password) THEN
    RETURN jsonb_build_object(
      'success', true,
      'roleType', 'Admin',
      'user', (to_jsonb(v_admin) - 'password' - 'secret_key')
    );
  END IF;

  -- 2. Validators (case-insensitive email)
  SELECT * INTO v_val FROM public.validators WHERE LOWER(TRIM(email)) = LOWER(v_ident) LIMIT 1;
  IF FOUND AND public._verify_bcrypt(p_password, v_val.password) THEN
    IF v_val.active = false THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Your validator account has been deactivated. Please contact the administrator.'
      );
    END IF;
    RETURN jsonb_build_object(
      'success', true,
      'roleType', 'Validator',
      'user', (to_jsonb(v_val) - 'password' - 'secret_key')
    );
  END IF;

  -- 3. Signatories (case-insensitive email)
  SELECT * INTO v_sig FROM public.signatories WHERE LOWER(TRIM(email)) = LOWER(v_ident) LIMIT 1;
  IF FOUND AND public._verify_bcrypt(p_password, v_sig.password) THEN
    RETURN jsonb_build_object(
      'success', true,
      'roleType', 'Signatory',
      'user', (to_jsonb(v_sig) - 'password' - 'secret_key')
    );
  END IF;

  -- 4. Students (by School ID)
  SELECT * INTO v_student FROM public.students WHERE id = v_ident LIMIT 1;
  IF FOUND AND public._verify_bcrypt(p_password, v_student.password) THEN
    IF COALESCE(v_student.account_status, 'Active') <> 'Active' THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Your account has been ' || LOWER(v_student.account_status) || '. Please contact the administrator.'
      );
    END IF;
    IF v_student.expiration_date IS NOT NULL AND v_student.expiration_date::date < CURRENT_DATE THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Your account has been expired. Please contact the administrator.'
      );
    END IF;
    RETURN jsonb_build_object(
      'success', true,
      'roleType', 'Student',
      'user', (to_jsonb(v_student) - 'password' - 'secret_key')
    );
  END IF;

  RETURN jsonb_build_object(
    'success', false,
    'message', 'Invalid ID or password. Please check your credentials and try again.'
  );
END;
$$;

-- ── 2. Server-side Session Verification RPC (prevents localStorage role spoofing) ──
CREATE OR REPLACE FUNCTION public.verify_portal_session(
  p_role_type TEXT,
  p_user_id TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_admin RECORD;
  v_val RECORD;
  v_sig RECORD;
  v_student RECORD;
BEGIN
  IF COALESCE(p_role_type, '') = '' OR COALESCE(p_user_id, '') = '' THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Missing session.');
  END IF;

  IF p_role_type = 'Admin' THEN
    SELECT * INTO v_admin FROM public.admin_users WHERE id::text = p_user_id LIMIT 1;
    IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'reason', 'Account not found.'); END IF;
    RETURN jsonb_build_object('valid', true, 'user', (to_jsonb(v_admin) - 'password' - 'secret_key'));

  ELSIF p_role_type = 'Validator' THEN
    SELECT * INTO v_val FROM public.validators WHERE id::text = p_user_id LIMIT 1;
    IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'reason', 'Account not found.'); END IF;
    IF v_val.active = false THEN RETURN jsonb_build_object('valid', false, 'reason', 'Account deactivated.'); END IF;
    RETURN jsonb_build_object('valid', true, 'user', (to_jsonb(v_val) - 'password' - 'secret_key'));

  ELSIF p_role_type = 'Signatory' THEN
    SELECT * INTO v_sig FROM public.signatories WHERE id::text = p_user_id LIMIT 1;
    IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'reason', 'Account not found.'); END IF;
    RETURN jsonb_build_object('valid', true, 'user', (to_jsonb(v_sig) - 'password' - 'secret_key'));

  ELSIF p_role_type = 'Student' THEN
    SELECT * INTO v_student FROM public.students WHERE id::text = p_user_id LIMIT 1;
    IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'reason', 'Account not found.'); END IF;
    IF COALESCE(v_student.account_status, 'Active') <> 'Active' THEN
      RETURN jsonb_build_object('valid', false, 'reason', 'Account ' || LOWER(v_student.account_status) || '.');
    END IF;
    IF v_student.expiration_date IS NOT NULL AND v_student.expiration_date::date < CURRENT_DATE THEN
      RETURN jsonb_build_object('valid', false, 'reason', 'Account expired.');
    END IF;
    RETURN jsonb_build_object('valid', true, 'user', (to_jsonb(v_student) - 'password' - 'secret_key'));
  END IF;

  RETURN jsonb_build_object('valid', false, 'reason', 'Unknown role.');
END;
$$;

-- ── 3. Server-side Signatory Validation Override / Revoke RPC ────────────────
CREATE OR REPLACE FUNCTION public.verify_and_override_validation(
  p_signatory_email TEXT,
  p_entered_key TEXT,
  p_student_ids TEXT[],
  p_validator_office TEXT,
  p_action TEXT,
  p_effective_office_key TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sig RECORD;
  v_override_key TEXT := p_validator_office || '_overridden';
  v_updated_count INT := 0;
BEGIN
  SELECT * INTO v_sig FROM public.signatories WHERE LOWER(TRIM(email)) = LOWER(TRIM(p_signatory_email)) LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Signatory account not found.');
  END IF;

  IF NOT public._verify_bcrypt(p_entered_key, v_sig.secret_key) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Incorrect secret key. Action was NOT applied.');
  END IF;

  IF p_action = 'Override' THEN
    UPDATE public.students
    SET requirement_approvals = COALESCE(requirement_approvals, '{}'::jsonb)
      || jsonb_build_object(p_validator_office, 'Approved', v_override_key, true)
    WHERE id = ANY(p_student_ids);
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  ELSIF p_action = 'Revoke' THEN
    UPDATE public.students
    SET
      requirement_approvals = (COALESCE(requirement_approvals, '{}'::jsonb) - v_override_key)
        || jsonb_build_object(p_validator_office, 'Pending'),
      office_clearances = CASE
        WHEN p_effective_office_key IS NOT NULL AND TRIM(p_effective_office_key) <> ''
          THEN COALESCE(office_clearances, '{}'::jsonb) || jsonb_build_object(p_effective_office_key, 'Pending')
        ELSE office_clearances
      END
    WHERE id = ANY(p_student_ids);
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Invalid action. Must be Override or Revoke.');
  END IF;

  RETURN jsonb_build_object('success', true, 'updated', v_updated_count);
END;
$$;

-- ── 4. Server-side Password Change RPC ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_and_change_password(
  p_role_type TEXT,
  p_user_id TEXT,
  p_current_password TEXT,
  p_new_password TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_new_hash TEXT;
BEGIN
  IF LENGTH(COALESCE(p_new_password, '')) < 8 THEN
    RETURN jsonb_build_object('success', false, 'message', 'New password must be at least 8 characters long.');
  END IF;

  IF p_role_type = 'Student' THEN
    SELECT password INTO v_hash FROM public.students WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Signatory' THEN
    SELECT password INTO v_hash FROM public.signatories WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Validator' THEN
    SELECT password INTO v_hash FROM public.validators WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Admin' THEN
    SELECT password INTO v_hash FROM public.admin_users WHERE id::text = p_user_id;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Invalid user role.');
  END IF;

  IF NOT FOUND OR NOT public._verify_bcrypt(p_current_password, v_hash) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Current password is incorrect.');
  END IF;

  v_new_hash := crypt(p_new_password, gen_salt('bf', 10));

  IF p_role_type = 'Student' THEN
    UPDATE public.students SET password = v_new_hash WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Signatory' THEN
    UPDATE public.signatories SET password = v_new_hash WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Validator' THEN
    UPDATE public.validators SET password = v_new_hash WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Admin' THEN
    UPDATE public.admin_users SET password = v_new_hash WHERE id::text = p_user_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Password changed successfully!');
END;
$$;

-- ── 5. Server-side Secret Key Change RPC ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_and_change_secret_key(
  p_role_type TEXT,
  p_user_id TEXT,
  p_current_password TEXT,
  p_new_secret_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_new_key_hash TEXT;
BEGIN
  IF TRIM(COALESCE(p_new_secret_key, '')) = '' THEN
    RETURN jsonb_build_object('success', false, 'message', 'New secret key cannot be empty.');
  END IF;

  IF p_role_type = 'Signatory' THEN
    SELECT password INTO v_hash FROM public.signatories WHERE id::text = p_user_id;
  ELSIF p_role_type = 'Validator' THEN
    SELECT password INTO v_hash FROM public.validators WHERE id::text = p_user_id;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Only Signatories and Validators have secret keys.');
  END IF;

  IF NOT FOUND OR NOT public._verify_bcrypt(p_current_password, v_hash) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Current password is incorrect.');
  END IF;

  v_new_key_hash := crypt(p_new_secret_key, gen_salt('bf', 10));

  IF p_role_type = 'Signatory' THEN
    UPDATE public.signatories SET secret_key = v_new_key_hash WHERE id::text = p_user_id;
  ELSE
    UPDATE public.validators SET secret_key = v_new_key_hash WHERE id::text = p_user_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Secret key changed successfully!');
END;
$$;

-- ── 6. Server-side Super Admin Password Verification RPC ─────────────────────
CREATE OR REPLACE FUNCTION public.verify_super_admin_password(
  p_admin_id TEXT,
  p_password TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  SELECT password INTO v_hash
  FROM public.admin_users
  WHERE id::text = p_admin_id AND role = 'Super Admin'
  LIMIT 1;

  IF NOT FOUND OR NOT public._verify_bcrypt(p_password, v_hash) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Incorrect Super Admin password.');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ── 7. Server-side OTP Table & RPCs (10-min TTL, 5-attempt limit) ────────────
CREATE TABLE IF NOT EXISTS public.verification_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_email TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.verification_otps ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated SELECT/INSERT/UPDATE policies: accessible ONLY via SECURITY DEFINER RPCs.

CREATE OR REPLACE FUNCTION public.create_verification_otp(
  p_email TEXT,
  p_purpose TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_code TEXT;
BEGIN
  IF v_clean_email = '' OR TRIM(COALESCE(p_purpose, '')) = '' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Email and purpose are required.');
  END IF;

  -- Invalidate any older unconsumed OTPs for the same email & purpose
  UPDATE public.verification_otps
  SET consumed = TRUE
  WHERE target_email = v_clean_email AND purpose = p_purpose AND consumed = FALSE;

  -- Generate 6-digit code
  v_code := LPAD((FLOOR(RANDOM() * 900000) + 100000)::INT::TEXT, 6, '0');

  INSERT INTO public.verification_otps (target_email, purpose, code_hash, expires_at)
  VALUES (
    v_clean_email,
    p_purpose,
    crypt(v_code, gen_salt('bf', 8)),
    NOW() + INTERVAL '10 minutes'
  );

  RETURN jsonb_build_object('success', true, 'code', v_code, 'expires_in_minutes', 10);
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_and_consume_otp(
  p_email TEXT,
  p_purpose TEXT,
  p_code TEXT,
  p_student_id TEXT DEFAULT NULL,
  p_new_password TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_otp RECORD;
  v_new_hash TEXT;
BEGIN
  SELECT * INTO v_otp
  FROM public.verification_otps
  WHERE target_email = v_clean_email
    AND purpose = p_purpose
    AND consumed = FALSE
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'No active verification code found. Please request a new code.');
  END IF;

  IF v_otp.expires_at < NOW() THEN
    UPDATE public.verification_otps SET consumed = TRUE WHERE id = v_otp.id;
    RETURN jsonb_build_object('success', false, 'message', 'Verification code has expired. Please request a new code.');
  END IF;

  IF v_otp.attempts >= 5 THEN
    UPDATE public.verification_otps SET consumed = TRUE WHERE id = v_otp.id;
    RETURN jsonb_build_object('success', false, 'message', 'Too many failed attempts. Please request a new code.');
  END IF;

  IF NOT public._verify_bcrypt(TRIM(COALESCE(p_code, '')), v_otp.code_hash) THEN
    UPDATE public.verification_otps SET attempts = attempts + 1 WHERE id = v_otp.id;
    RETURN jsonb_build_object('success', false, 'message', 'Invalid verification code.');
  END IF;

  -- Mark OTP consumed
  UPDATE public.verification_otps SET consumed = TRUE WHERE id = v_otp.id;

  -- Optional atomic action tied to the verified OTP
  IF p_purpose = 'verify_email' AND p_student_id IS NOT NULL THEN
    UPDATE public.students SET email_verified = TRUE WHERE id::text = p_student_id;
  ELSIF p_purpose = 'reset_password' AND p_new_password IS NOT NULL THEN
    IF LENGTH(p_new_password) < 8 THEN
      RETURN jsonb_build_object('success', false, 'message', 'New password must be at least 8 characters long.');
    END IF;
    v_new_hash := crypt(p_new_password, gen_salt('bf', 10));
    UPDATE public.students SET password = v_new_hash WHERE LOWER(TRIM(email)) = v_clean_email;
    UPDATE public.signatories SET password = v_new_hash WHERE LOWER(TRIM(email)) = v_clean_email;
    UPDATE public.validators SET password = v_new_hash WHERE LOWER(TRIM(email)) = v_clean_email;
    UPDATE public.admin_users SET password = v_new_hash WHERE LOWER(TRIM(email)) = v_clean_email;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ── Grant execute permissions to anon & authenticated roles ──────────────────
GRANT EXECUTE ON FUNCTION public.authenticate_portal_user(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_portal_session(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_override_validation(TEXT, TEXT, TEXT[], TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_change_password(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_change_secret_key(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_super_admin_password(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_verification_otp(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_otp(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
