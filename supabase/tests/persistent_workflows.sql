-- Run against the local Supabase database with psql. All fixture data is rolled back.
BEGIN;
SELECT plan(1);

DO $$
DECLARE
  admin_id uuid := gen_random_uuid();
  invitee_id uuid := gen_random_uuid();
  other_user_id uuid := gen_random_uuid();
  patient_with_data_id uuid := gen_random_uuid();
  test_patient_id uuid := gen_random_uuid();
  hospital_id uuid := gen_random_uuid();
  department_id uuid;
  admission_id uuid;
  invitation_token text := encode(gen_random_bytes(32), 'hex');
  invitation_hash text;
  patient_invitation_token text := encode(gen_random_bytes(32), 'hex');
  patient_share_token text := encode(gen_random_bytes(32), 'hex');
  patient_share_hash text;
  rejected boolean;
  occupied integer;
  membership public.hospital_staff;
BEGIN
  invitation_hash := encode(digest(invitation_token, 'sha256'), 'hex');

  INSERT INTO auth.users(id, email) VALUES
    (admin_id, 'admin-' || admin_id || '@example.invalid'),
    (invitee_id, 'staff-' || invitee_id || '@example.invalid'),
    (other_user_id, 'other-' || other_user_id || '@example.invalid'),
    (patient_with_data_id, 'patient-' || patient_with_data_id || '@example.invalid'),
    (test_patient_id, 'local-test-patient-' || test_patient_id || '@example.invalid');
  UPDATE public.profiles SET role = 'hospital_staff' WHERE id = admin_id;
  IF (SELECT role FROM public.profiles WHERE id = test_patient_id) <> 'patient' THEN
    RAISE EXCEPTION 'New local test account did not receive the patient role';
  END IF;
  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (hospital_id, 'Local Workflow Test', 'LOCAL-' || replace(hospital_id::text, '-', ''), 'verified');
  INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role)
  VALUES (hospital_id, admin_id, 'hospital_admin');
  INSERT INTO public.hospital_departments(hospital_id, name, bed_count)
  VALUES (hospital_id, 'Test Ward', 1)
  RETURNING id INTO department_id;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', admin_id,
    'email', 'admin-' || admin_id || '@example.invalid'
  )::text, true);
  PERFORM public.create_hospital_staff_invitation(
    hospital_id, 'staff-' || invitee_id || '@example.invalid',
    'nurse', 'Test Ward', invitation_hash
  );
  INSERT INTO public.health_profile(profile_id) VALUES (patient_with_data_id);
  PERFORM public.create_hospital_staff_invitation(
    hospital_id, 'patient-' || patient_with_data_id || '@example.invalid',
    'paramedical', 'Test Ward',
    encode(digest(patient_invitation_token, 'sha256'), 'hex')
  );
  SELECT (public.create_hospital_admission(
    hospital_id, 'Local smoke test patient', 'Test Ward', '', NULL
  )).id INTO admission_id;

  SELECT occupied_beds INTO occupied
  FROM public.hospital_departments WHERE id = department_id;
  IF occupied <> 1 THEN RAISE EXCEPTION 'Admission did not increment occupied beds'; END IF;

  PERFORM public.set_hospital_admission_status(admission_id, 'Discharged', 'Discharged');
  SELECT occupied_beds INTO occupied
  FROM public.hospital_departments WHERE id = department_id;
  IF occupied <> 0 THEN RAISE EXCEPTION 'Discharge did not release the occupied bed'; END IF;

  PERFORM set_config('request.jwt.claim.sub', other_user_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', other_user_id,
    'email', 'other-' || other_user_id || '@example.invalid'
  )::text, true);
  rejected := false;
  BEGIN
    PERFORM public.accept_hospital_staff_invitation(invitation_token);
  EXCEPTION WHEN OTHERS THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invitation was accepted by an unrelated account'; END IF;

  PERFORM set_config('request.jwt.claim.sub', invitee_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', invitee_id,
    'email', 'staff-' || invitee_id || '@example.invalid'
  )::text, true);
  membership := public.accept_hospital_staff_invitation(invitation_token);
  IF membership.staff_role <> 'nurse' OR membership.department <> 'Test Ward' THEN
    RAISE EXCEPTION 'Accepted staff membership has incorrect role or department';
  END IF;

  rejected := false;
  BEGIN
    PERFORM public.accept_hospital_staff_invitation(invitation_token);
  EXCEPTION WHEN OTHERS THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invitation token was reusable'; END IF;

  PERFORM set_config('request.jwt.claim.sub', patient_with_data_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', patient_with_data_id,
    'email', 'patient-' || patient_with_data_id || '@example.invalid'
  )::text, true);
  rejected := false;
  BEGIN
    PERFORM public.accept_hospital_staff_invitation(patient_invitation_token);
  EXCEPTION WHEN OTHERS THEN
    rejected := true;
  END;
  IF NOT rejected OR (SELECT role FROM public.profiles WHERE id = patient_with_data_id) <> 'patient' THEN
    RAISE EXCEPTION 'Invitation converted an account containing patient health data';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM public.set_hospital_staff_active(hospital_id, invitee_id, false);
  IF (SELECT is_active FROM public.hospital_staff WHERE id = membership.id) THEN
    RAISE EXCEPTION 'Staff deactivation did not persist';
  END IF;

  patient_share_hash := encode(digest(patient_share_token, 'sha256'), 'hex');
  PERFORM set_config('request.jwt.claim.sub', test_patient_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', test_patient_id,
    'email', 'local-test-patient-' || test_patient_id || '@example.invalid'
  )::text, true);
  PERFORM public.create_share_token(patient_share_hash, 'patient', 5);
  IF NOT EXISTS (
    SELECT 1 FROM public.share_tokens
    WHERE profile_id = test_patient_id AND token_hash = patient_share_hash
      AND revoked_at IS NULL AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Patient share token was not persisted';
  END IF;
  PERFORM public.revoke_share_token(patient_share_hash);
  IF NOT EXISTS (
    SELECT 1 FROM public.share_tokens
    WHERE profile_id = test_patient_id AND token_hash = patient_share_hash
      AND revoked_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Patient share token revocation did not persist';
  END IF;

  RAISE NOTICE 'Temporary local test patient ID: %', test_patient_id;
END;
$$;
SELECT ok(true, 'persistent workflow fixtures execute without error');
SELECT * FROM finish();

ROLLBACK;
