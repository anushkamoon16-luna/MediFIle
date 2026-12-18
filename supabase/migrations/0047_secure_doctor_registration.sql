ALTER TABLE public.doctor_profiles
  ADD COLUMN verification_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN verified_by uuid REFERENCES public.profiles(id);

WITH verified_doctors AS (
  SELECT DISTINCT ON (doctor_staff.profile_id)
    doctor_staff.profile_id,
    hospital_admin.profile_id AS verified_by
  FROM public.hospital_staff doctor_staff
  JOIN public.hospitals h
    ON h.id = doctor_staff.hospital_id
   AND h.status = 'verified'
  JOIN public.hospital_staff hospital_admin
    ON hospital_admin.hospital_id = doctor_staff.hospital_id
   AND hospital_admin.staff_role = 'hospital_admin'
  JOIN public.profiles p
    ON p.id = doctor_staff.profile_id
   AND p.role = 'doctor'
  JOIN public.doctor_profiles dp
    ON dp.profile_id = doctor_staff.profile_id
  WHERE doctor_staff.staff_role = 'doctor'
    AND doctor_staff.is_active
  ORDER BY doctor_staff.profile_id, hospital_admin.profile_id
)
UPDATE public.doctor_profiles dp
SET verification_status = 'verified',
    verified_at = now(),
    verified_by = verified_doctors.verified_by
FROM verified_doctors
WHERE dp.profile_id = verified_doctors.profile_id;

ALTER TABLE public.doctor_profiles
  ADD CONSTRAINT doctor_profiles_verification_status_check
    CHECK (verification_status IN ('pending', 'verified')),
  ADD CONSTRAINT doctor_profiles_verification_metadata_check
    CHECK (
      (verification_status = 'pending' AND verified_at IS NULL AND verified_by IS NULL)
      OR (verification_status = 'verified' AND verified_at IS NOT NULL AND verified_by IS NOT NULL)
    );

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT INSERT (id, full_name, email) ON TABLE public.profiles TO authenticated;

REVOKE ALL ON TABLE public.doctor_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.doctor_profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.is_verified_doctor_for(target_profile uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.doctor_profiles dp ON dp.profile_id = p.id
    WHERE p.id = target_profile
      AND p.role = 'doctor'
      AND dp.verification_status = 'verified'
  );
$$;

REVOKE ALL ON FUNCTION public.is_verified_doctor_for(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_verified_doctor_for(uuid) FROM authenticated;

UPDATE public.hospital_staff hs
SET is_active = false
WHERE hs.staff_role = 'doctor'
  AND hs.is_active
  AND NOT public.is_verified_doctor_for(hs.profile_id);

CREATE OR REPLACE FUNCTION public.enforce_verified_doctor_hospital_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.staff_role = 'doctor'
    AND NEW.is_active
    AND NOT public.is_verified_doctor_for(NEW.profile_id) THEN
    RAISE EXCEPTION 'Only verified doctor profiles can have active doctor hospital membership';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verified_doctor_hospital_membership() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_verified_doctor_hospital_membership ON public.hospital_staff;
CREATE TRIGGER enforce_verified_doctor_hospital_membership
  BEFORE INSERT OR UPDATE OF staff_role, profile_id, is_active
  ON public.hospital_staff
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_verified_doctor_hospital_membership();

CREATE OR REPLACE FUNCTION public.enforce_verified_doctor_appointment_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.doctor_profile_id IS NOT NULL
    AND NOT public.is_verified_doctor_for(NEW.doctor_profile_id) THEN
    RAISE EXCEPTION 'Only verified doctors can be assigned hospital appointments';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verified_doctor_appointment_assignment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_verified_doctor_appointment_assignment
  ON public.hospital_appointments;
CREATE TRIGGER enforce_verified_doctor_appointment_assignment
  BEFORE INSERT OR UPDATE OF doctor_profile_id
  ON public.hospital_appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_verified_doctor_appointment_assignment();

CREATE OR REPLACE FUNCTION public.is_verified_doctor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.is_verified_doctor_for(auth.uid());
$$;

REVOKE ALL ON FUNCTION public.is_verified_doctor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_doctor() TO authenticated;

DROP POLICY IF EXISTS hospital_appointments_doctor_read
  ON public.hospital_appointments;
CREATE POLICY hospital_appointments_doctor_read
  ON public.hospital_appointments FOR SELECT
  USING (
    public.is_verified_doctor()
    AND doctor_profile_id = auth.uid()
    AND status IN ('Sent', 'Accepted', 'Completed', 'Rejected')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  );

DROP POLICY IF EXISTS hospital_appointments_doctor_update
  ON public.hospital_appointments;
CREATE POLICY hospital_appointments_doctor_update
  ON public.hospital_appointments FOR UPDATE
  USING (
    public.is_verified_doctor()
    AND doctor_profile_id = auth.uid()
    AND status IN ('Sent', 'Accepted')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  )
  WITH CHECK (
    public.is_verified_doctor()
    AND doctor_profile_id = auth.uid()
    AND status IN ('Accepted', 'Completed', 'Rejected')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  );

DROP POLICY IF EXISTS notifications_owner ON public.notifications;
CREATE POLICY notifications_owner
  ON public.notifications FOR ALL
  USING (
    recipient_profile_id = auth.uid()
    AND (
      type NOT IN ('appointment_request', 'patient_access_granted')
      OR public.is_verified_doctor()
    )
  )
  WITH CHECK (
    recipient_profile_id = auth.uid()
    AND (
      type NOT IN ('appointment_request', 'patient_access_granted')
      OR public.is_verified_doctor()
    )
  );

CREATE OR REPLACE FUNCTION public.register_doctor(
  qualification text,
  experience_years integer,
  registration_number text,
  specialization text
)
RETURNS public.doctor_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctor_profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('patient', 'doctor')
  ) THEN
    RAISE EXCEPTION 'This account is not eligible for doctor registration';
  END IF;
  IF experience_years < 0 OR length(trim(registration_number)) < 3 THEN
    RAISE EXCEPTION 'Invalid doctor registration details';
  END IF;

  INSERT INTO public.doctor_profiles AS dp (
    profile_id, qualification, experience_years,
    registration_number, specialization, verification_status
  )
  VALUES (
    auth.uid(), trim(register_doctor.qualification),
    register_doctor.experience_years,
    trim(register_doctor.registration_number),
    trim(register_doctor.specialization), 'pending'
  )
  ON CONFLICT (profile_id) DO UPDATE SET
    qualification = EXCLUDED.qualification,
    experience_years = EXCLUDED.experience_years,
    registration_number = EXCLUDED.registration_number,
    specialization = EXCLUDED.specialization
  WHERE dp.verification_status = 'pending'
  RETURNING dp.* INTO result;

  IF result.profile_id IS NULL THEN
    RAISE EXCEPTION 'A verified doctor profile cannot be changed through registration';
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.register_doctor(text, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_doctor(text, integer, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_doctor_profile(
  full_name text,
  phone text,
  qualification text,
  experience_years integer,
  specialization text,
  availability text,
  professional_history text
)
RETURNS public.doctor_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctor_profiles;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_verified_doctor() THEN
    RAISE EXCEPTION 'A verified doctor account is required';
  END IF;
  IF availability NOT IN ('Available', 'Busy', 'Offline') THEN
    RAISE EXCEPTION 'Invalid availability';
  END IF;

  UPDATE public.profiles
  SET full_name = NULLIF(trim(save_doctor_profile.full_name), ''),
      phone = NULLIF(trim(save_doctor_profile.phone), '')
  WHERE id = auth.uid() AND role = 'doctor';
  IF NOT FOUND THEN RAISE EXCEPTION 'Doctor profile not found'; END IF;

  UPDATE public.doctor_profiles AS dp
  SET qualification = trim(save_doctor_profile.qualification),
      experience_years = save_doctor_profile.experience_years,
      specialization = trim(save_doctor_profile.specialization),
      availability = save_doctor_profile.availability,
      professional_history = trim(save_doctor_profile.professional_history)
  WHERE dp.profile_id = auth.uid()
    AND dp.verification_status = 'verified'
  RETURNING dp.* INTO result;
  IF result.profile_id IS NULL THEN RAISE EXCEPTION 'Doctor profile not found'; END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_doctor_profile(text, text, text, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_doctor_profile(text, text, text, integer, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.link_doctor_to_hospital(token_hash text, hospital uuid)
RETURNS public.hospital_staff
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospital_staff;
  doctor_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = link_doctor_to_hospital.hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Only an active hospital administrator can verify and link a doctor';
  END IF;

  SELECT st.profile_id INTO doctor_id
  FROM public.share_tokens st
  JOIN public.doctor_profiles dp ON dp.profile_id = st.profile_id
  JOIN public.profiles p ON p.id = st.profile_id
  WHERE st.token_hash = link_doctor_to_hospital.token_hash
    AND st.token_type = 'doctor'
    AND st.revoked_at IS NULL
    AND st.expires_at > now()
    AND dp.verification_status IN ('pending', 'verified')
    AND p.role IN ('patient', 'doctor')
  FOR UPDATE OF st, dp, p;
  IF doctor_id IS NULL THEN
    RAISE EXCEPTION 'Doctor share token is invalid, expired, or not eligible for review';
  END IF;

  UPDATE public.doctor_profiles
  SET verification_status = 'verified',
      verified_at = COALESCE(verified_at, now()),
      verified_by = COALESCE(verified_by, auth.uid())
  WHERE profile_id = doctor_id;
  UPDATE public.profiles
  SET role = 'doctor'
  WHERE id = doctor_id
    AND role IN ('patient', 'doctor');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor account role could not be assigned';
  END IF;

  INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role, is_active)
  VALUES (link_doctor_to_hospital.hospital, doctor_id, 'doctor', true)
  ON CONFLICT (hospital_id, profile_id) DO UPDATE SET is_active = true
    WHERE public.hospital_staff.staff_role = 'doctor'
  RETURNING * INTO result;
  IF result.id IS NULL THEN
    RAISE EXCEPTION 'This profile already has a different staff role at the hospital';
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.link_doctor_to_hospital(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_doctor_to_hospital(text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.doctor_has_patient_access(patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_verified_doctor()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_permissions dp
      WHERE dp.patient_profile_id = $1
        AND dp.family_member_id IS NULL
        AND dp.doctor_profile_id = auth.uid()
        AND dp.revoked_at IS NULL
        AND dp.expires_at > now()
    );
$$;

CREATE OR REPLACE FUNCTION public.doctor_has_family_member_access(
  patient_id uuid,
  family_member_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_verified_doctor()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_permissions dp
      JOIN public.family_members fm
        ON fm.id = dp.family_member_id
       AND fm.guardian_id = dp.patient_profile_id
      WHERE dp.patient_profile_id = $1
        AND dp.family_member_id = $2
        AND dp.doctor_profile_id = auth.uid()
        AND dp.revoked_at IS NULL
        AND dp.expires_at > now()
    );
$$;

CREATE OR REPLACE FUNCTION public.doctor_can_view_record(record_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_verified_doctor()
    AND (
      EXISTS (
        SELECT 1
        FROM public.medical_records r
        JOIN public.doctor_patient_permissions dp
          ON dp.patient_profile_id = r.owner_profile_id
         AND dp.family_member_id IS NOT DISTINCT FROM r.family_member_id
         AND dp.doctor_profile_id = auth.uid()
         AND dp.revoked_at IS NULL
         AND dp.expires_at > now()
         AND (cardinality(dp.categories) = 0 OR r.category = ANY(dp.categories))
        WHERE r.id = $1 AND r.deleted_at IS NULL
      )
      OR EXISTS (
        SELECT 1
        FROM public.medical_records r
        JOIN public.hospital_appointments a
          ON a.patient_profile_id = r.owner_profile_id
         AND a.family_member_id IS NOT DISTINCT FROM r.family_member_id
         AND a.doctor_profile_id = auth.uid()
         AND a.status IN ('Accepted', 'Completed')
        JOIN public.hospital_staff hs
          ON hs.hospital_id = a.hospital_id
         AND hs.profile_id = auth.uid()
         AND hs.staff_role = 'doctor'
         AND hs.is_active
        JOIN public.hospitals h ON h.id = a.hospital_id AND h.status = 'verified'
        JOIN public.access_permissions ap
          ON ap.hospital_id = a.hospital_id
         AND ap.patient_profile_id = a.patient_profile_id
         AND ap.family_member_id IS NOT DISTINCT FROM a.family_member_id
         AND ap.status = 'active'
         AND ap.revoked_at IS NULL
         AND ap.starts_at <= now()
         AND ap.expires_at > now()
         AND r.category = ANY(ap.categories)
         AND (ap.record_ids IS NULL OR r.id = ANY(ap.record_ids))
        WHERE r.id = $1 AND r.deleted_at IS NULL
      )
    );
$$;

REVOKE ALL ON FUNCTION public.doctor_has_patient_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_has_patient_access(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.doctor_has_family_member_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_has_family_member_access(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.doctor_can_view_record(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_can_view_record(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.grant_doctor_access(
  token_hash text,
  lifetime_hours integer DEFAULT 24
)
RETURNS public.doctor_patient_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token public.share_tokens;
  result public.doctor_patient_permissions;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF lifetime_hours < 1 OR lifetime_hours > 720 THEN
    RAISE EXCEPTION 'Invalid access duration';
  END IF;

  SELECT st.* INTO token
  FROM public.share_tokens st
  JOIN public.profiles p ON p.id = st.profile_id AND p.role = 'doctor'
  JOIN public.doctor_profiles dp
    ON dp.profile_id = st.profile_id
   AND dp.verification_status = 'verified'
  WHERE st.token_hash = grant_doctor_access.token_hash
    AND st.token_type = 'doctor'
    AND st.revoked_at IS NULL
    AND st.expires_at > now();
  IF token.profile_id IS NULL THEN
    RAISE EXCEPTION 'Doctor share token is invalid, expired, or not verified';
  END IF;

  INSERT INTO public.doctor_patient_permissions AS dp(
    patient_profile_id, doctor_profile_id, family_member_id, expires_at, revoked_at
  )
  VALUES (
    auth.uid(), token.profile_id, NULL, now() + make_interval(hours => lifetime_hours), NULL
  )
  ON CONFLICT (patient_profile_id, doctor_profile_id)
    WHERE family_member_id IS NULL
    DO UPDATE SET expires_at = EXCLUDED.expires_at, revoked_at = NULL
  RETURNING dp.* INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    token.profile_id, 'patient_access_granted', 'Patient access granted',
    'A patient granted you time-limited access to their medical summary and records.', '/doctor/patients'
  );
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_doctor_family_access(
  token_hash text,
  family_member uuid,
  lifetime_hours integer DEFAULT 24
)
RETURNS public.doctor_patient_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token public.share_tokens;
  result public.doctor_patient_permissions;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF lifetime_hours < 1 OR lifetime_hours > 720 THEN
    RAISE EXCEPTION 'Invalid access duration';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.family_members fm
    WHERE fm.id = family_member AND fm.guardian_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Family profile not found or not managed by this account';
  END IF;

  SELECT st.* INTO token
  FROM public.share_tokens st
  JOIN public.profiles p ON p.id = st.profile_id AND p.role = 'doctor'
  JOIN public.doctor_profiles dp
    ON dp.profile_id = st.profile_id
   AND dp.verification_status = 'verified'
  WHERE st.token_hash = grant_doctor_family_access.token_hash
    AND st.token_type = 'doctor'
    AND st.revoked_at IS NULL
    AND st.expires_at > now();
  IF token.profile_id IS NULL THEN
    RAISE EXCEPTION 'Doctor share token is invalid, expired, or not verified';
  END IF;

  INSERT INTO public.doctor_patient_permissions AS dp(
    patient_profile_id, doctor_profile_id, family_member_id, expires_at, revoked_at
  )
  VALUES (
    auth.uid(), token.profile_id, family_member,
    now() + make_interval(hours => lifetime_hours), NULL
  )
  ON CONFLICT (patient_profile_id, doctor_profile_id, family_member_id)
    WHERE family_member_id IS NOT NULL
    DO UPDATE SET expires_at = EXCLUDED.expires_at, revoked_at = NULL
  RETURNING dp.* INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    token.profile_id, 'patient_access_granted', 'Family profile access granted',
    'A guardian granted you time-limited access to a family member profile.', '/doctor/patients'
  );
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_doctor_access(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_doctor_access(text, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.grant_doctor_family_access(text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_doctor_family_access(text, uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_doctor_patients()
RETURNS TABLE(
  patient_profile_id uuid,
  full_name text,
  expires_at timestamptz,
  family_member_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dp.patient_profile_id, COALESCE(fm.full_name, p.full_name),
         dp.expires_at, dp.family_member_id
  FROM public.doctor_patient_permissions dp
  JOIN public.profiles p ON p.id = dp.patient_profile_id
  LEFT JOIN public.family_members fm
    ON fm.id = dp.family_member_id
   AND fm.guardian_id = dp.patient_profile_id
  WHERE public.is_verified_doctor()
    AND dp.doctor_profile_id = auth.uid()
    AND dp.revoked_at IS NULL
    AND dp.expires_at > now()
  ORDER BY COALESCE(fm.full_name, p.full_name);
$$;

REVOKE ALL ON FUNCTION public.list_doctor_patients() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_doctor_patients() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_doctor_appointment_patient_summary(appointment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
  allowed_categories public.record_category[];
  has_unscoped_permission boolean;
  clinical_summary jsonb;
BEGIN
  IF NOT public.is_verified_doctor() THEN
    RAISE EXCEPTION 'A verified doctor account is required';
  END IF;

  SELECT * INTO appointment
  FROM public.hospital_appointments a
  WHERE a.id = get_doctor_appointment_patient_summary.appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND a.status IN ('Accepted', 'Completed')
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
      WHERE hs.hospital_id = a.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    );

  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Only the assigned doctor can view history after accepting this appointment';
  END IF;
  IF appointment.patient_profile_id IS NULL THEN
    RAISE EXCEPTION 'This appointment is not linked to a patient profile';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = appointment.hospital_id
      AND ap.patient_profile_id = appointment.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Active patient consent for this hospital is required to view medical history';
  END IF;

  SELECT coalesce(
    array_agg(DISTINCT granted.category),
    ARRAY[]::public.record_category[]
  )
  INTO allowed_categories
  FROM public.access_permissions ap
  CROSS JOIN LATERAL unnest(ap.categories) AS granted(category)
  WHERE ap.hospital_id = appointment.hospital_id
    AND ap.patient_profile_id = appointment.patient_profile_id
    AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
    AND ap.status = 'active'
    AND ap.revoked_at IS NULL
    AND ap.starts_at <= now()
    AND ap.expires_at > now()
    AND ap.record_ids IS NULL;

  SELECT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = appointment.hospital_id
      AND ap.patient_profile_id = appointment.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
      AND ap.record_ids IS NULL
  )
  INTO has_unscoped_permission;

  clinical_summary := public.get_patient_clinical_summary_internal(
    appointment.patient_profile_id,
    appointment.family_member_id
  );

  RETURN public.filter_clinical_summary_for_access(
    clinical_summary,
    allowed_categories,
    has_unscoped_permission
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_doctor_appointment_patient_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_doctor_appointment_patient_summary(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_hospital_appointment(
  appointment_id uuid,
  response text
)
RETURNS public.hospital_appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
  doctor_full_name text;
  requested_appointment_id uuid := appointment_id;
  response_status text := response;
BEGIN
  IF auth.uid() IS NULL
    OR response_status IS NULL
    OR response_status NOT IN ('Accepted', 'Rejected', 'Completed') THEN
    RAISE EXCEPTION 'Invalid appointment response';
  END IF;
  IF NOT public.is_verified_doctor() THEN
    RAISE EXCEPTION 'A verified doctor account is required';
  END IF;

  SELECT p.full_name INTO doctor_full_name
  FROM public.profiles p
  WHERE p.id = auth.uid();
  IF doctor_full_name IS NULL THEN
    RAISE EXCEPTION 'An active linked hospital doctor is required';
  END IF;

  SELECT a.* INTO appointment
  FROM public.hospital_appointments a
  WHERE a.id = requested_appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
      WHERE hs.hospital_id = a.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    )
  FOR UPDATE;
  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Appointment not found for this doctor';
  END IF;
  IF NOT (
    (appointment.status = 'Sent' AND response_status IN ('Accepted', 'Rejected'))
    OR (appointment.status = 'Accepted' AND response_status = 'Completed')
  ) THEN
    RAISE EXCEPTION 'Invalid doctor appointment status transition';
  END IF;

  UPDATE public.hospital_appointments a
  SET status = response_status,
      accepted_by = CASE
        WHEN response_status = 'Accepted' THEN doctor_full_name
        ELSE a.accepted_by
      END
  WHERE a.id = appointment.id
  RETURNING a.* INTO appointment;

  RETURN appointment;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_hospital_appointment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_hospital_appointment(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reschedule_hospital_appointment(
  appointment_id uuid,
  scheduled_date date,
  scheduled_time time
)
RETURNS public.hospital_appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
  requested_appointment_id uuid := appointment_id;
  new_scheduled_date date := scheduled_date;
  new_scheduled_time time := scheduled_time;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_verified_doctor() THEN
    RAISE EXCEPTION 'A verified doctor account is required';
  END IF;

  UPDATE public.hospital_appointments a
  SET scheduled_date = new_scheduled_date,
      scheduled_time = new_scheduled_time
  WHERE a.id = requested_appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND a.status = 'Accepted'
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
      WHERE hs.hospital_id = a.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    )
  RETURNING a.* INTO appointment;

  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Only the assigned doctor can reschedule an accepted appointment';
  END IF;
  RETURN appointment;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_hospital_appointment(uuid, date, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_hospital_appointment(uuid, date, time) TO authenticated;
