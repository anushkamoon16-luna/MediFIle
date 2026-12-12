BEGIN;

SELECT plan(2);

DO $$
DECLARE
  patient_id uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  hospital_id uuid := gen_random_uuid();
  request_id uuid := gen_random_uuid();
  record_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id, email) VALUES
    (patient_id, 'revoked-consent-patient-' || patient_id || '@example.invalid'),
    (staff_id, 'revoked-consent-staff-' || staff_id || '@example.invalid');

  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (
    hospital_id,
    'Revoked Consent Test Hospital',
    'REVOKED-CONSENT-' || replace(hospital_id::text, '-', ''),
    'verified'
  );

  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, is_active, can_view_records
  )
  VALUES (hospital_id, staff_id, 'hospital_admin', true, true);

  INSERT INTO public.access_requests(
    id, hospital_id, requested_by_staff_id, patient_profile_id,
    purpose, categories, requested_duration_hours
  )
  VALUES (
    request_id, hospital_id, staff_id, patient_id,
    'Revocation regression', ARRAY['other']::public.record_category[], 24
  );

  INSERT INTO public.access_permissions(
    request_id, hospital_id, patient_profile_id, family_member_id,
    categories, starts_at, expires_at, status, revoked_at
  )
  VALUES (
    request_id, hospital_id, patient_id, NULL,
    ARRAY['other']::public.record_category[],
    now() - interval '1 minute',
    now() + interval '1 hour',
    'active',
    NULL
  );

  INSERT INTO public.medical_records(
    id, owner_profile_id, family_member_id, category, title, record_date
  )
  VALUES (
    record_id, patient_id, NULL, 'other',
    'Revocation regression record', current_date
  );

  PERFORM set_config('test.revocation_record_id', record_id::text, true);
  PERFORM set_config('test.revocation_permission_request_id', request_id::text, true);
  PERFORM set_config('request.jwt.claim.sub', staff_id::text, true);
END
$$;

SELECT ok(
  public.hospital_can_view_record(
    current_setting('test.revocation_record_id')::uuid
  ),
  'valid hospital consent continues to grant record access'
);

UPDATE public.access_permissions
SET revoked_at = now()
WHERE request_id =
  current_setting('test.revocation_permission_request_id')::uuid;

SELECT ok(
  NOT public.hospital_can_view_record(
    current_setting('test.revocation_record_id')::uuid
  ),
  'revoked hospital consent denies record access even if status remains active'
);

SELECT * FROM finish();

ROLLBACK;
