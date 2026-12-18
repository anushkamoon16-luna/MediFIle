BEGIN;

SELECT plan(17);

DO $$
DECLARE
  patient_id uuid := gen_random_uuid();
  other_patient_id uuid := gen_random_uuid();
  doctor_id uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  hospital_id uuid := gen_random_uuid();
  family_id uuid := gen_random_uuid();
  other_family_id uuid := gen_random_uuid();
  request_id uuid := gen_random_uuid();
  permission_id uuid := gen_random_uuid();
  appointment_id uuid := gen_random_uuid();
  allowed_record_id uuid := gen_random_uuid();
  same_category_other_record_id uuid := gen_random_uuid();
  category_mismatch_record_id uuid := gen_random_uuid();
  patient_record_id uuid := gen_random_uuid();
  other_family_record_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id, email) VALUES
    (patient_id, 'consent-patient-' || patient_id || '@example.invalid'),
    (other_patient_id, 'consent-other-patient-' || other_patient_id || '@example.invalid'),
    (doctor_id, 'consent-doctor-' || doctor_id || '@example.invalid'),
    (staff_id, 'consent-staff-' || staff_id || '@example.invalid');

  INSERT INTO public.family_members(
    id, guardian_id, full_name, dob, relationship, is_minor
  )
  VALUES
    (family_id, patient_id, 'Consent Test Family Member', '2018-01-01', 'Child', true),
    (other_family_id, other_patient_id, 'Unrelated Test Family Member', '2017-01-01', 'Child', true);

  UPDATE public.profiles SET role = 'doctor' WHERE id = doctor_id;
  INSERT INTO public.doctor_profiles(
    profile_id, registration_number, specialization,
    verification_status, verified_at, verified_by
  )
  VALUES (
    doctor_id, 'CONSENT-' || replace(doctor_id::text, '-', ''),
    'General Medicine', 'verified', now(), staff_id
  );

  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (
    hospital_id, 'Appointment Consent Test Hospital',
    'CONSENT-' || replace(hospital_id::text, '-', ''), 'verified'
  );
  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, can_view_records
  )
  VALUES
    (hospital_id, staff_id, 'hospital_admin', true),
    (hospital_id, doctor_id, 'doctor', false);

  INSERT INTO public.access_requests(
    id, hospital_id, requested_by_staff_id, patient_profile_id, family_member_id,
    purpose, categories, requested_duration_hours
  )
  VALUES (
    request_id, hospital_id, staff_id, patient_id, family_id,
    'Appointment consent regression', ARRAY['other']::public.record_category[], 24
  );
  INSERT INTO public.access_permissions(
    id, request_id, hospital_id, patient_profile_id, family_member_id,
    categories, starts_at, expires_at, status
  )
  VALUES (
    permission_id, request_id, hospital_id, patient_id, family_id,
    ARRAY['other']::public.record_category[],
    now() - interval '1 minute', now() + interval '1 hour', 'active'
  );

  INSERT INTO public.medical_records(
    id, owner_profile_id, family_member_id, category, title, record_date
  )
  VALUES
    (allowed_record_id, patient_id, family_id, 'other', 'Allowed category record', current_date),
    (same_category_other_record_id, patient_id, family_id, 'other', 'Other same-category record', current_date),
    (category_mismatch_record_id, patient_id, family_id, 'blood_test', 'Different category record', current_date),
    (patient_record_id, patient_id, NULL, 'other', 'Patient-owned record', current_date),
    (other_family_record_id, other_patient_id, other_family_id, 'other', 'Unrelated family record', current_date);

  INSERT INTO public.hospital_appointments(
    id, hospital_id, patient_profile_id, family_member_id, patient_name,
    concern, department, doctor_profile_id, doctor_name, scheduled_date,
    scheduled_time, status, created_by
  )
  VALUES (
    appointment_id, hospital_id, patient_id, family_id, 'Consent Test Family Member',
    'Routine review', 'General', doctor_id, 'Consent Test Doctor',
    current_date, '10:00', 'Accepted', patient_id
  );

  PERFORM set_config('test.patient_id', patient_id::text, true);
  PERFORM set_config('test.other_patient_id', other_patient_id::text, true);
  PERFORM set_config('test.doctor_id', doctor_id::text, true);
  PERFORM set_config('test.staff_id', staff_id::text, true);
  PERFORM set_config('test.hospital_id', hospital_id::text, true);
  PERFORM set_config('test.family_id', family_id::text, true);
  PERFORM set_config('test.permission_id', permission_id::text, true);
  PERFORM set_config('test.allowed_record_id', allowed_record_id::text, true);
  PERFORM set_config('test.same_category_other_record_id', same_category_other_record_id::text, true);
  PERFORM set_config('test.category_mismatch_record_id', category_mismatch_record_id::text, true);
  PERFORM set_config('test.patient_record_id', patient_record_id::text, true);
  PERFORM set_config('test.other_family_record_id', other_family_record_id::text, true);
  PERFORM set_config('request.jwt.claim.sub', doctor_id::text, true);
END
$$;

SELECT ok(
  public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'appointment consent grants a record in an allowed category'
);
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.category_mismatch_record_id')::uuid),
  'appointment consent denies a record in a category not granted'
);

UPDATE public.access_permissions
SET categories = ARRAY[]::public.record_category[],
    record_ids = NULL
WHERE id = current_setting('test.permission_id')::uuid;
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'empty appointment consent categories deny access'
);

UPDATE public.access_permissions
SET categories = ARRAY['other']::public.record_category[],
    record_ids = ARRAY[current_setting('test.allowed_record_id')::uuid]
WHERE id = current_setting('test.permission_id')::uuid;
SELECT ok(
  public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'record IDs permit a listed record in an allowed category'
);
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.same_category_other_record_id')::uuid),
  'record IDs deny another record in the same allowed category'
);

UPDATE public.access_permissions
SET record_ids = NULL,
    starts_at = now() - interval '2 hours',
    expires_at = now() - interval '1 hour',
    status = 'active',
    revoked_at = NULL
WHERE id = current_setting('test.permission_id')::uuid;
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'expired appointment consent denies access'
);

UPDATE public.access_permissions
SET starts_at = now() + interval '1 hour',
    expires_at = now() + interval '2 hours',
    status = 'active',
    revoked_at = NULL
WHERE id = current_setting('test.permission_id')::uuid;
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'future-dated appointment consent denies access'
);

UPDATE public.access_permissions
SET starts_at = now() - interval '1 hour',
    expires_at = now() + interval '1 hour',
    status = 'revoked',
    revoked_at = now()
WHERE id = current_setting('test.permission_id')::uuid;
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'revoked appointment consent denies access'
);

INSERT INTO public.doctor_patient_permissions(
  patient_profile_id, doctor_profile_id, categories, expires_at
)
VALUES (
  current_setting('test.patient_id')::uuid,
  current_setting('test.doctor_id')::uuid,
  ARRAY['other']::public.record_category[],
  now() + interval '1 hour'
);
SELECT ok(
  public.doctor_has_patient_access(current_setting('test.patient_id')::uuid),
  'existing direct patient permission remains active'
);
SELECT ok(
  public.doctor_can_view_record(current_setting('test.patient_record_id')::uuid),
  'direct patient permission grants its patient record'
);
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'direct patient permission does not grant a family-member record'
);

INSERT INTO public.doctor_patient_permissions(
  patient_profile_id, doctor_profile_id, family_member_id, categories, expires_at
)
VALUES (
  current_setting('test.patient_id')::uuid,
  current_setting('test.doctor_id')::uuid,
  current_setting('test.family_id')::uuid,
  ARRAY['other']::public.record_category[],
  now() + interval '1 hour'
);
SELECT ok(
  public.doctor_has_family_member_access(
    current_setting('test.patient_id')::uuid,
    current_setting('test.family_id')::uuid
  ),
  'existing direct family-member permission remains active'
);
SELECT ok(
  public.doctor_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'direct family-member permission grants its selected family record'
);
SELECT ok(
  NOT public.doctor_can_view_record(current_setting('test.other_family_record_id')::uuid),
  'direct family-member permission does not grant another family profile'
);

UPDATE public.access_permissions
SET categories = ARRAY['other']::public.record_category[],
    record_ids = NULL,
    starts_at = now() - interval '1 hour',
    expires_at = now() + interval '1 hour',
    status = 'active',
    revoked_at = NULL
WHERE id = current_setting('test.permission_id')::uuid;
SELECT set_config('request.jwt.claim.sub', current_setting('test.staff_id'), true);
SELECT ok(
  public.hospital_can_view_record(current_setting('test.allowed_record_id')::uuid),
  'the unrelated hospital consent path still grants its authorized record'
);

SELECT set_config('request.jwt.claim.sub', current_setting('test.patient_id'), true);
SET LOCAL ROLE authenticated;
SELECT set_config(
  'test.patient_self_read',
  (EXISTS (
    SELECT 1
    FROM public.medical_records
    WHERE id = current_setting('test.patient_record_id')::uuid
  ))::text,
  true
);
SELECT set_config(
  'test.patient_other_read',
  (EXISTS (
    SELECT 1
    FROM public.medical_records
    WHERE id = current_setting('test.other_family_record_id')::uuid
  ))::text,
  true
);
RESET ROLE;
SELECT ok(current_setting('test.patient_self_read') = 'true', 'patient RLS retains access to its own record');
SELECT ok(current_setting('test.patient_other_read') = 'false', 'patient RLS denies another patient''s record');

SELECT * FROM finish();

ROLLBACK;
