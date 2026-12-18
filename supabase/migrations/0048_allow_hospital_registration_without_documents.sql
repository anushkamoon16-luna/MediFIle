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

  document_paths := coalesce(document_paths, '{}');
  IF NULLIF(trim(hospital_name), '') IS NULL
    OR NULLIF(trim(registration_number), '') IS NULL
    OR cardinality(document_paths) > 5
    OR EXISTS (
      SELECT 1 FROM unnest(document_paths) AS paths(path)
      WHERE paths.path IS NULL
        OR paths.path !~ ('^' || actor::text || '/[A-Za-z0-9._-]+$')
    ) THEN
    RAISE EXCEPTION 'Hospital details or registration documents are invalid';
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

  IF cardinality(document_paths) > 0 THEN
    INSERT INTO public.hospital_verifications(hospital_id, document_paths)
    VALUES (result.id, document_paths);
  END IF;

  UPDATE public.profiles
  SET role = 'hospital_staff'
  WHERE id = actor;

  RETURN result;
END;
$$;
