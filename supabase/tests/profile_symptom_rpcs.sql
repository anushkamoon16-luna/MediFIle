BEGIN;

CREATE TEMP TABLE profile_symptom_test_user (profile_id uuid NOT NULL);
WITH inserted_user AS (
  INSERT INTO auth.users(id, email)
  VALUES (gen_random_uuid(), 'profile-symptom-test@example.invalid')
  RETURNING id
)
INSERT INTO profile_symptom_test_user(profile_id)
SELECT id FROM inserted_user;

SELECT plan(1);

SELECT lives_ok($test$
DO $body$
DECLARE
  actor_id uuid;
  saved_profile public.profiles;
  first_symptom public.symptoms;
  updated_symptom public.symptoms;
BEGIN
  IF NOT has_function_privilege(
    'authenticated',
    'public.save_profile(text,date,public.gender,text,text,text,numeric,numeric)',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.save_profile(text,date,public.gender,text,text,text,numeric,numeric)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'save_profile execute grants are incorrect';
  END IF;
  IF NOT has_function_privilege(
    'authenticated',
    'public.save_symptom(date,text,text,text,numeric,numeric,integer,text,text,text)',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.save_symptom(date,text,text,text,numeric,numeric,integer,text,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'save_symptom execute grants are incorrect';
  END IF;

  SELECT profile_id INTO actor_id
  FROM profile_symptom_test_user;
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Local RPC test requires an existing profile';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', actor_id::text, true);

  SELECT * INTO saved_profile
  FROM public.save_profile(
    'Migration 0038 local test',
    NULL,
    NULL,
    NULL,
    NULL,
    'O+',
    170,
    65
  );
  IF saved_profile.id IS DISTINCT FROM actor_id
    OR saved_profile.full_name <> 'Migration 0038 local test'
    OR NOT EXISTS (
      SELECT 1
      FROM public.health_profile hp
      WHERE hp.profile_id = actor_id
        AND hp.blood_group = 'O+'
        AND hp.height_cm = 170
        AND hp.weight_kg = 65
    ) THEN
    RAISE EXCEPTION 'save_profile did not persist its profile and health fields';
  END IF;

  SELECT * INTO first_symptom
  FROM public.save_symptom(
    current_date,
    'calm',
    'initial test symptom',
    'mild',
    65,
    7.5,
    1800,
    'walking',
    'not applicable',
    'initial notes'
  );
  IF first_symptom.owner_profile_id IS DISTINCT FROM actor_id
    OR first_symptom.symptom <> 'initial test symptom' THEN
    RAISE EXCEPTION 'save_symptom did not create the expected owner record';
  END IF;

  SELECT * INTO updated_symptom
  FROM public.save_symptom(
    current_date,
    'focused',
    'updated test symptom',
    'moderate',
    66,
    8,
    2000,
    'running',
    'not applicable',
    'updated notes'
  );
  IF updated_symptom.id IS DISTINCT FROM first_symptom.id
    OR updated_symptom.owner_profile_id IS DISTINCT FROM actor_id
    OR updated_symptom.symptom <> 'updated test symptom'
    OR updated_symptom.severity <> 'moderate'
    OR updated_symptom.notes <> 'updated notes' THEN
    RAISE EXCEPTION 'save_symptom did not correctly update the daily record';
  END IF;
END
$body$;
$test$, 'save_profile and save_symptom execute, persist, upsert, and retain authenticated-only grants');

SELECT * FROM finish();

ROLLBACK;
