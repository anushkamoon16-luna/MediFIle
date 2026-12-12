BEGIN;

SELECT plan(1);

SELECT lives_ok($test$
DO $body$
DECLARE
  platform_admin_id uuid := gen_random_uuid();
  hospital_admin_id uuid := gen_random_uuid();
  non_admin_id uuid := gen_random_uuid();
  hospital_id uuid := gen_random_uuid();
  stale_hospital_id uuid := gen_random_uuid();
  document_path text;
  stale_document_path text;
  verification_id uuid;
  approval public.hospitals;
  rejected boolean;
BEGIN
  INSERT INTO auth.users(id, email) VALUES
    (platform_admin_id, 'platform-admin-' || platform_admin_id || '@example.invalid'),
    (hospital_admin_id, 'hospital-admin-' || hospital_admin_id || '@example.invalid'),
    (non_admin_id, 'non-admin-' || non_admin_id || '@example.invalid');
  document_path := hospital_admin_id::text || '/document-' || gen_random_uuid()::text || '.pdf';
  stale_document_path := hospital_admin_id::text || '/document-' || gen_random_uuid()::text || '.pdf';

  UPDATE public.profiles
  SET role = 'platform_admin'
  WHERE id = platform_admin_id;
  UPDATE public.profiles
  SET role = 'hospital_staff'
  WHERE id = hospital_admin_id;

  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (
    hospital_id, 'Verification Security Fixture',
    'VERIFY-' || replace(hospital_id::text, '-', ''), 'pending'
  );
  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, is_active,
    can_request_access, can_upload_records, can_view_records
  )
  VALUES (
    hospital_id, hospital_admin_id, 'hospital_admin', true,
    false, false, false
  );

  INSERT INTO storage.objects(bucket_id, name, owner)
  VALUES ('hospital-verification', document_path, hospital_admin_id);

  PERFORM set_config('request.jwt.claim.sub', hospital_admin_id::text, true);
  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (hospital_id, ARRAY[document_path])
  RETURNING id INTO verification_id;

  PERFORM set_config('request.jwt.claim.sub', non_admin_id::text, true);
  rejected := false;
  BEGIN
    PERFORM public.decide_hospital_verification(hospital_id, 'verified', NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Only a platform administrator can verify hospitals' THEN
      RAISE;
    END IF;
    rejected := true;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'A non-admin approved a hospital';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', platform_admin_id::text, true);
  UPDATE public.hospital_verifications
  SET document_paths = '{}'
  WHERE id = verification_id;

  rejected := false;
  BEGIN
    PERFORM public.decide_hospital_verification(hospital_id, 'verified', NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'The current submission must contain one to five new, owned, available verification documents' THEN
      RAISE;
    END IF;
    rejected := true;
  END;
  IF NOT rejected OR (
    SELECT status FROM public.hospitals WHERE id = hospital_id
  ) <> 'pending' THEN
    RAISE EXCEPTION 'A hospital was approved without documents';
  END IF;

  UPDATE public.hospital_verifications
  SET document_paths = ARRAY[document_path]
  WHERE id = verification_id;
  approval := public.decide_hospital_verification(hospital_id, 'verified', NULL);
  IF approval.status <> 'verified'
    OR approval.verified_by <> platform_admin_id THEN
    RAISE EXCEPTION 'A valid current document submission was not approved by the platform admin';
  END IF;

  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (
    stale_hospital_id, 'Stale Verification Fixture',
    'STALE-' || replace(stale_hospital_id::text, '-', ''), 'pending'
  );
  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, is_active
  )
  VALUES (stale_hospital_id, hospital_admin_id, 'hospital_admin', true);
  INSERT INTO storage.objects(bucket_id, name, owner)
  VALUES ('hospital-verification', stale_document_path, hospital_admin_id);

  PERFORM set_config('request.jwt.claim.sub', hospital_admin_id::text, true);
  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (stale_hospital_id, ARRAY[stale_document_path]);
  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (stale_hospital_id, ARRAY[stale_document_path]);

  PERFORM set_config('request.jwt.claim.sub', platform_admin_id::text, true);
  rejected := false;
  BEGIN
    PERFORM public.decide_hospital_verification(stale_hospital_id, 'verified', NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'The current submission must contain one to five new, owned, available verification documents' THEN
      RAISE;
    END IF;
    rejected := true;
  END;
  IF NOT rejected OR (
    SELECT status FROM public.hospitals WHERE id = stale_hospital_id
  ) <> 'pending' THEN
    RAISE EXCEPTION 'A previous submission document satisfied a new submission';
  END IF;
END
$body$;
$test$, 'hospital approval requires an admin and a fresh, owned current submission');

SELECT * FROM finish();

ROLLBACK;
