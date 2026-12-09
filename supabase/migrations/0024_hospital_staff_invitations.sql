ALTER TABLE public.hospital_staff
  ADD COLUMN IF NOT EXISTS department text;

CREATE TABLE public.hospital_staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  email text NOT NULL,
  staff_role public.staff_role NOT NULL CHECK (staff_role IN ('nurse', 'paramedical')),
  department text NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '72 hours'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email = lower(trim(email))),
  CHECK (length(trim(department)) > 0)
);

CREATE INDEX hospital_staff_invitations_pending_idx
  ON public.hospital_staff_invitations(hospital_id, email, expires_at)
  WHERE accepted_at IS NULL;

ALTER TABLE public.hospital_staff_invitations ENABLE ROW LEVEL SECURITY;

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

DROP POLICY IF EXISTS staff_admin_write ON public.hospital_staff;
CREATE POLICY staff_admin_write
  ON public.hospital_staff FOR ALL
  USING (public.is_hospital_admin_for(hospital_id))
  WITH CHECK (public.is_hospital_admin_for(hospital_id));

CREATE POLICY profiles_same_hospital_staff_read
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.hospital_staff member
      WHERE member.profile_id = profiles.id
        AND member.is_active
        AND member.hospital_id IN (SELECT public.current_staff_hospital_ids())
    )
  );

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

CREATE OR REPLACE FUNCTION public.set_hospital_staff_active(
  target_hospital uuid,
  target_profile uuid,
  active boolean
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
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
    RAISE EXCEPTION 'Only an active hospital administrator or manager can update staff';
  END IF;
  UPDATE public.hospital_staff
  SET is_active = set_hospital_staff_active.active
  WHERE hospital_id = target_hospital
    AND profile_id = target_profile
    AND staff_role IN ('nurse', 'paramedical')
    AND profile_id <> auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Hospital staff member not found'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_hospital_staff_invitation(uuid, text, public.staff_role, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_hospital_staff_invitation(uuid, text, public.staff_role, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.accept_hospital_staff_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_hospital_staff_invitation(text) TO authenticated;
REVOKE ALL ON FUNCTION public.set_hospital_staff_active(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_hospital_staff_active(uuid, uuid, boolean) TO authenticated;
