CREATE OR REPLACE FUNCTION public.is_hospital_admin_for(target_hospital uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'verified'
  );
$$;

CREATE OR REPLACE FUNCTION public.create_hospital_staff_invitation(
  target_hospital uuid,
  invite_email text,
  target_role public.staff_role,
  target_department text,
  target_token_hash text
)
RETURNS public.hospital_staff_invitations
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospital_staff_invitations;
  normalized_email text := lower(trim(invite_email));
  normalized_department text := trim(target_department);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role IN ('hospital_admin', 'manager')
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Only an active hospital administrator or manager can invite staff';
  END IF;
  IF target_role NOT IN ('nurse', 'paramedical')
    OR normalized_email = ''
    OR normalized_department = ''
    OR target_token_hash !~ '^[0-9a-f]{64}$'
    OR NOT EXISTS (
      SELECT 1 FROM public.hospital_departments d
      WHERE d.hospital_id = target_hospital AND d.name = normalized_department
    ) THEN
    RAISE EXCEPTION 'Invalid staff invitation details';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    JOIN public.hospital_staff hs ON hs.profile_id = p.id
    WHERE hs.hospital_id = target_hospital
      AND lower(p.email) = normalized_email
      AND hs.is_active
  ) THEN
    RAISE EXCEPTION 'This user is already active hospital staff';
  END IF;
  UPDATE public.hospital_staff_invitations
  SET expires_at = now()
  WHERE hospital_id = target_hospital
    AND email = normalized_email
    AND accepted_at IS NULL
    AND expires_at > now();

  INSERT INTO public.hospital_staff_invitations(
    hospital_id, email, staff_role, department, token_hash, created_by
  )
  VALUES (
    target_hospital, normalized_email, target_role,
    normalized_department, target_token_hash, auth.uid()
  )
  RETURNING * INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_hospital_staff_invitation(invitation_token text)
RETURNS public.hospital_staff
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  invitation public.hospital_staff_invitations;
  result public.hospital_staff;
  invitee_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
  IF auth.uid() IS NULL OR length(invitation_token) < 32 OR invitee_email = '' THEN
    RAISE EXCEPTION 'A signed-in account is required to accept this invitation';
  END IF;

  SELECT * INTO invitation
  FROM public.hospital_staff_invitations i
  WHERE i.token_hash = encode(extensions.digest(invitation_token, 'sha256'), 'hex')
    AND i.accepted_at IS NULL
    AND i.expires_at > now()
    AND i.email = invitee_email
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, already used, or belongs to another email';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    WHERE hs.hospital_id = invitation.hospital_id AND hs.profile_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'This account already has a staff membership at the hospital';
  END IF;

  UPDATE public.profiles p
  SET role = 'hospital_staff'
  WHERE p.id = auth.uid()
    AND (
      p.role = 'hospital_staff'
      OR (
        p.role = 'patient'
        AND NOT EXISTS (SELECT 1 FROM public.medical_records r WHERE r.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.family_members f WHERE f.guardian_id = p.id OR f.own_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.health_profile hp WHERE hp.profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.medical_history h WHERE h.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.medications m WHERE m.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.allergies a WHERE a.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.conditions c WHERE c.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.appointments a WHERE a.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.symptoms s WHERE s.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.symptom_entries s WHERE s.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.timeline_events t WHERE t.owner_profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM public.identity_verifications v WHERE v.profile_id = p.id)
      )
    );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Use a separate, empty MediFile account for hospital staff access';
  END IF;

  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, department, is_active
  )
  VALUES (
    invitation.hospital_id, auth.uid(), invitation.staff_role,
    invitation.department, true
  )
  RETURNING * INTO result;

  UPDATE public.hospital_staff_invitations
  SET accepted_at = now(), accepted_by = auth.uid()
  WHERE id = invitation.id;
  RETURN result;
END;
$$;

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

CREATE OR REPLACE FUNCTION public.resubmit_hospital_verification(
  target_hospital uuid,
  document_paths text[]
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
  IF coalesce(cardinality(document_paths), 0) < 1
    OR cardinality(document_paths) > 5
    OR EXISTS (
      SELECT 1 FROM unnest(document_paths) AS paths(path)
      WHERE paths.path IS NULL
        OR paths.path !~ ('^' || actor::text || '/[A-Za-z0-9._-]+$')
    ) THEN
    RAISE EXCEPTION 'Upload between one and five valid verification documents';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = actor
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'rejected'
  ) THEN
    RAISE EXCEPTION 'Only an administrator of a rejected hospital can resubmit documents';
  END IF;

  UPDATE public.hospitals
  SET status = 'pending',
      verified_at = NULL,
      verified_by = NULL
  WHERE id = target_hospital
  RETURNING * INTO result;

  UPDATE public.hospital_staff
  SET can_request_access = false,
      can_upload_records = false,
      can_view_records = false
  WHERE hospital_id = target_hospital;

  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (target_hospital, document_paths);

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_hospital_verification(uuid, text[])
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_hospital_verification(uuid, text[])
TO authenticated;
