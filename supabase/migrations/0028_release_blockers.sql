-- Keep private hospital verification documents uploadable only by their owner.
DROP POLICY IF EXISTS hospital_verification_owner_insert ON storage.objects;
CREATE POLICY hospital_verification_owner_insert
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'hospital-verification'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE OR REPLACE FUNCTION public.register_hospital(
  hospital_name text,
  registration_number text,
  hospital_address text DEFAULT NULL,
  hospital_phone text DEFAULT NULL,
  hospital_email text DEFAULT NULL,
  document_paths text[] DEFAULT '{}'
)
RETURNS public.hospitals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospitals;
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NULLIF(trim(hospital_name), '') IS NULL
    OR NULLIF(trim(registration_number), '') IS NULL
    OR coalesce(cardinality(document_paths), 0) < 1
    OR cardinality(document_paths) > 5
    OR EXISTS (
      SELECT 1 FROM unnest(document_paths) AS paths(path)
      WHERE paths.path IS NULL
        OR paths.path !~ ('^' || actor::text || '/[A-Za-z0-9._-]+$')
    ) THEN
    RAISE EXCEPTION 'Hospital details and valid verification documents are required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = actor AND p.role = 'patient'
  ) THEN
    RAISE EXCEPTION 'Hospital registration requires a new staff account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.medical_records r WHERE r.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.family_members f WHERE f.guardian_id = actor OR f.own_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.health_profile hp WHERE hp.profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.medical_history h WHERE h.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.medications m WHERE m.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.allergies a WHERE a.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.conditions c WHERE c.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.appointments a WHERE a.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.symptoms s WHERE s.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.symptom_entries s WHERE s.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.timeline_events t WHERE t.owner_profile_id = actor)
    OR EXISTS (SELECT 1 FROM public.identity_verifications v WHERE v.profile_id = actor) THEN
    RAISE EXCEPTION 'Use a separate, empty MediFile account for hospital staff access';
  END IF;

  INSERT INTO public.hospitals(name, registration_number, address, phone, email, status)
  VALUES (
    trim(hospital_name),
    trim(registration_number),
    NULLIF(trim(hospital_address), ''),
    NULLIF(trim(hospital_phone), ''),
    NULLIF(trim(hospital_email), ''),
    'pending'
  )
  RETURNING * INTO result;

  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, is_active,
    can_request_access, can_upload_records, can_view_records
  )
  VALUES (result.id, actor, 'hospital_admin', true, false, false, false);

  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (result.id, document_paths);

  UPDATE public.profiles
  SET role = 'hospital_staff'
  WHERE id = actor;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.decide_hospital_verification(
  target_hospital uuid,
  decision text,
  review_notes text DEFAULT NULL
)
RETURNS public.hospitals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospitals;
  verification_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Only a platform administrator can verify hospitals';
  END IF;
  IF decision IS NULL OR decision NOT IN ('verified', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid hospital verification decision';
  END IF;

  UPDATE public.hospitals
  SET status = decision::public.hospital_status,
      verified_at = CASE WHEN decision = 'verified' THEN now() ELSE NULL END,
      verified_by = auth.uid()
  WHERE id = target_hospital
  RETURNING * INTO result;
  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Hospital not found';
  END IF;

  UPDATE public.hospital_staff
  SET can_request_access = decision = 'verified' AND staff_role = 'hospital_admin',
      can_upload_records = decision = 'verified' AND staff_role = 'hospital_admin',
      can_view_records = decision = 'verified' AND staff_role = 'hospital_admin'
  WHERE hospital_id = target_hospital;

  SELECT hv.id INTO verification_id
  FROM public.hospital_verifications hv
  WHERE hv.hospital_id = target_hospital
  ORDER BY hv.submitted_at DESC
  LIMIT 1
  FOR UPDATE;

  IF verification_id IS NULL THEN
    INSERT INTO public.hospital_verifications(hospital_id, reviewed_by, decision, notes)
    VALUES (target_hospital, auth.uid(), decision, NULLIF(trim(review_notes), ''));
  ELSE
    UPDATE public.hospital_verifications
    SET reviewed_by = auth.uid(),
        decision = decide_hospital_verification.decision,
        notes = NULLIF(trim(review_notes), '')
    WHERE id = verification_id;
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.register_hospital(text, text, text, text, text, text[])
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_hospital(text, text, text, text, text, text[])
TO authenticated;

REVOKE ALL ON FUNCTION public.decide_hospital_verification(uuid, text, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_hospital_verification(uuid, text, text)
TO authenticated;

-- These functions rely on partial unique indexes; qualify parameter references and
-- resolve unqualified conflict targets as table columns.
CREATE OR REPLACE FUNCTION public.save_profile(
  full_name text,
  dob date DEFAULT NULL,
  gender public.gender DEFAULT NULL,
  phone text DEFAULT NULL,
  email text DEFAULT NULL,
  blood_group text DEFAULT NULL,
  height_cm numeric DEFAULT NULL,
  weight_kg numeric DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  result public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.profiles AS p
  SET full_name = NULLIF(save_profile.full_name, ''),
      dob = save_profile.dob,
      gender = save_profile.gender,
      phone = save_profile.phone,
      email = save_profile.email
  WHERE p.id = auth.uid()
  RETURNING p.* INTO result;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Authenticated profile not found';
  END IF;

  INSERT INTO public.health_profile AS hp(profile_id, blood_group, height_cm, weight_kg)
  VALUES (
    auth.uid(),
    save_profile.blood_group,
    save_profile.height_cm,
    save_profile.weight_kg
  )
  ON CONFLICT (profile_id) WHERE profile_id IS NOT NULL
  DO UPDATE SET
    blood_group = EXCLUDED.blood_group,
    height_cm = EXCLUDED.height_cm,
    weight_kg = EXCLUDED.weight_kg;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_symptom(
  recorded_at date,
  mood text DEFAULT NULL,
  symptom text DEFAULT NULL,
  severity text DEFAULT NULL,
  weight_kg numeric DEFAULT NULL,
  sleep_hours numeric DEFAULT NULL,
  water_ml integer DEFAULT NULL,
  activity text DEFAULT NULL,
  genital_health text DEFAULT NULL,
  notes text DEFAULT NULL
)
RETURNS public.symptoms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  result public.symptoms;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.symptoms AS s (
    owner_profile_id, recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  )
  VALUES (
    auth.uid(), save_symptom.recorded_at, save_symptom.mood,
    save_symptom.symptom, save_symptom.severity,
    save_symptom.weight_kg, save_symptom.sleep_hours,
    save_symptom.water_ml, save_symptom.activity,
    save_symptom.genital_health, save_symptom.notes
  )
  ON CONFLICT (owner_profile_id, recorded_at)
  DO UPDATE SET
    mood = EXCLUDED.mood,
    symptom = EXCLUDED.symptom,
    severity = EXCLUDED.severity,
    weight_kg = EXCLUDED.weight_kg,
    sleep_hours = EXCLUDED.sleep_hours,
    water_ml = EXCLUDED.water_ml,
    activity = EXCLUDED.activity,
    genital_health = EXCLUDED.genital_health,
    notes = EXCLUDED.notes
  RETURNING s.* INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_profile(text, date, public.gender, text, text, text, numeric, numeric)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_profile(text, date, public.gender, text, text, text, numeric, numeric)
TO authenticated;

REVOKE ALL ON FUNCTION public.save_symptom(date, text, text, text, numeric, numeric, integer, text, text, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_symptom(date, text, text, text, numeric, numeric, integer, text, text, text)
TO authenticated;
