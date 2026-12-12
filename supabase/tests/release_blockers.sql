-- Read-only schema checks for the release-critical database workflows.
SELECT plan(1);

DO $$
DECLARE
  profile_function text;
  symptom_function text;
  registration_function text;
  verification_function text;
  resubmission_function text;
  actor uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'health_profile_profile_unique'
      AND indexdef ILIKE '%UNIQUE INDEX%'
      AND indexdef ILIKE '%WHERE (profile_id IS NOT NULL)%'
  ) THEN
    RAISE EXCEPTION 'save_profile requires the partial unique profile index';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'symptoms_owner_recorded_at_unique'
  ) THEN
    RAISE EXCEPTION 'save_symptom requires the daily unique index';
  END IF;

  profile_function := pg_get_functiondef(
    'public.save_profile(text,date,public.gender,text,text,text,numeric,numeric)'::regprocedure
  );
  symptom_function := pg_get_functiondef(
    'public.save_symptom(date,text,text,text,numeric,numeric,integer,text,text,text)'::regprocedure
  );
  IF position('ON CONFLICT (profile_id) WHERE profile_id IS NOT NULL' IN profile_function) = 0
    OR position('Authenticated profile not found' IN profile_function) = 0 THEN
    RAISE EXCEPTION 'save_profile conflict handling or authentication guard is missing';
  END IF;
  IF position('use_column' IN symptom_function) = 0
    OR position('save_symptom.recorded_at' IN symptom_function) = 0
    OR position('ON CONFLICT (owner_profile_id, recorded_at)' IN symptom_function) = 0 THEN
    RAISE EXCEPTION 'save_symptom conflict handling or parameter qualification is missing';
  END IF;

  registration_function := pg_get_functiondef(
    'public.register_hospital(text,text,text,text,text,text[])'::regprocedure
  );
  verification_function := pg_get_functiondef(
    'public.decide_hospital_verification(uuid,text,text)'::regprocedure
  );
  resubmission_function := pg_get_functiondef(
    'public.resubmit_hospital_verification(uuid,text[])'::regprocedure
  );
  IF position('pending' IN registration_function) = 0
    OR position('hospital_verifications' IN registration_function) = 0
    OR position('can_request_access, can_upload_records, can_view_records' IN registration_function) = 0 THEN
    RAISE EXCEPTION 'Hospital registration must remain pending with permissions disabled';
  END IF;
  IF position('is_platform_admin' IN verification_function) = 0
    OR position('verified_by' IN verification_function) = 0
    OR position('hospital_verifications' IN verification_function) = 0 THEN
    RAISE EXCEPTION 'Hospital approval must be admin-only and recorded';
  END IF;
  IF position('hospital_admin' IN resubmission_function) = 0
    OR position('rejected' IN resubmission_function) = 0
    OR position('pending' IN resubmission_function) = 0 THEN
    RAISE EXCEPTION 'Only rejected hospitals may resubmit documents for review';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'hospital_verification_owner_insert'
  ) THEN
    RAISE EXCEPTION 'Hospital verification documents need an owner-scoped upload policy';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'hospital_verifications_require_documents'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Hospital verification submission must validate uploaded file ownership';
  END IF;

  IF has_function_privilege(
    'anon',
    'public.register_hospital(text,text,text,text,text,text[])',
    'EXECUTE'
  ) OR NOT has_function_privilege(
    'authenticated',
    'public.register_hospital(text,text,text,text,text,text[])',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Hospital registration function grants are incorrect';
  END IF;

  -- Exercise both RPCs against an existing local profile. The exception block
  -- rolls back all writes without creating accounts or leaving persistent data.
  SELECT p.id INTO actor
  FROM public.profiles p
  ORDER BY p.created_at
  LIMIT 1;

  IF actor IS NULL THEN
    RAISE NOTICE 'Skipping RPC execution checks because the local database has no profile.';
    RETURN;
  END IF;

  BEGIN
    PERFORM set_config('request.jwt.claim.sub', actor::text, true);
    PERFORM public.save_profile(
      'Local migration test',
      NULL,
      NULL,
      NULL,
      NULL,
      NULL,
      NULL,
      NULL
    );
    PERFORM public.save_symptom(current_date, 'integration-test');
    RAISE EXCEPTION 'rollback release blocker RPC checks';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'rollback release blocker RPC checks' THEN
      RAISE;
    END IF;
  END;
END;
$$;

SELECT ok(true, 'release blocker schema and RPC checks execute without error');
SELECT * FROM finish();
