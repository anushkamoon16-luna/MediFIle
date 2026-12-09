CREATE TABLE IF NOT EXISTS public.hospital_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  department text NOT NULL,
  room text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Admitted'
    CHECK (status IN ('Admitted', 'Outpatient', 'Discharged', 'Scheduled')),
  expected_discharge_date date,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hospital_admissions_hospital_created_idx
  ON public.hospital_admissions(hospital_id, created_at DESC);

DROP TRIGGER IF EXISTS hospital_admissions_updated_at ON public.hospital_admissions;
CREATE TRIGGER hospital_admissions_updated_at
BEFORE UPDATE ON public.hospital_admissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.hospital_admissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hospital_admissions_member_access ON public.hospital_admissions;
CREATE POLICY hospital_admissions_member_access
  ON public.hospital_admissions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_admissions.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.is_active
        AND h.status = 'verified'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_admissions.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.is_active
        AND h.status = 'verified'
    )
  );

ALTER TABLE public.hospitals
  ADD COLUMN IF NOT EXISTS website text;

CREATE OR REPLACE FUNCTION public.save_hospital_profile(
  target_hospital uuid,
  hospital_name text,
  hospital_address text,
  hospital_phone text,
  hospital_email text,
  hospital_website text
)
RETURNS public.hospitals
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospitals;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = auth.uid()
      AND hs.is_active
      AND hs.staff_role = 'hospital_admin'
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Only an active hospital administrator can update this profile';
  END IF;
  IF length(trim(hospital_name)) = 0 THEN
    RAISE EXCEPTION 'Hospital name is required';
  END IF;

  UPDATE public.hospitals
  SET name = trim(hospital_name),
      address = NULLIF(trim(hospital_address), ''),
      phone = NULLIF(trim(hospital_phone), ''),
      email = NULLIF(trim(hospital_email), ''),
      website = NULLIF(trim(hospital_website), '')
  WHERE id = target_hospital AND status = 'verified'
  RETURNING * INTO result;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Verified hospital profile not found';
  END IF;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_hospital_patient_requests()
RETURNS TABLE(
  hospital_id uuid,
  request_id uuid,
  patient_profile_id uuid,
  patient_name text,
  purpose text,
  categories public.record_category[],
  request_status public.request_status,
  requested_duration_hours integer,
  created_at timestamptz,
  permission_expires_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ar.hospital_id, ar.id, ar.patient_profile_id, p.full_name,
         ar.purpose, ar.categories, ar.status,
         ar.requested_duration_hours, ar.created_at, ap.expires_at
  FROM public.access_requests ar
  JOIN public.profiles p ON p.id = ar.patient_profile_id
  JOIN public.hospitals h ON h.id = ar.hospital_id AND h.status = 'verified'
  JOIN public.hospital_staff hs ON hs.hospital_id = ar.hospital_id
    AND hs.profile_id = auth.uid() AND hs.is_active
  LEFT JOIN public.access_permissions ap ON ap.request_id = ar.id
    AND ap.status = 'active' AND ap.expires_at > now()
  WHERE auth.uid() IS NOT NULL
    AND (
      (
        ar.status = 'pending'
        AND public.has_staff_permission(ar.hospital_id, 'request')
      )
      OR (
        ap.id IS NOT NULL
        AND public.has_staff_permission(ar.hospital_id, 'view')
      )
    )
  ORDER BY ar.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.create_hospital_access_request(
  patient uuid,
  purpose text,
  categories public.record_category[],
  hours integer,
  hospital uuid
)
RETURNS public.access_requests
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.access_requests;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_staff_permission(hospital, 'request') THEN
    RAISE EXCEPTION 'Not authorized to request patient access at this hospital';
  END IF;
  IF hours < 1 OR hours > 720 OR length(trim(purpose)) = 0 THEN
    RAISE EXCEPTION 'Invalid access request';
  END IF;
  IF coalesce(cardinality(categories), 0) = 0 THEN
    RAISE EXCEPTION 'At least one access category is required';
  END IF;

  INSERT INTO public.access_requests(
    hospital_id, requested_by_staff_id, patient_profile_id,
    purpose, categories, requested_duration_hours
  )
  VALUES (
    hospital, auth.uid(), patient, trim(purpose), categories, hours
  )
  RETURNING * INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    patient, 'access_request', 'Hospital access request',
    'A hospital has requested access to your medical records.',
    '/app/shared-access'
  );
  INSERT INTO public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
  VALUES (
    auth.uid(), hospital, patient, 'access_requested',
    jsonb_build_object('request_id', result.id)
  );

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.list_hospital_patient_requests() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_hospital_access_request(uuid, text, public.record_category[], integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_hospital_patient_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_hospital_access_request(uuid, text, public.record_category[], integer, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.save_hospital_profile(uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_hospital_profile(uuid, text, text, text, text, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.hospital_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  patient_name text NOT NULL,
  concern text NOT NULL,
  department text NOT NULL,
  doctor_profile_id uuid REFERENCES public.doctor_profiles(profile_id) ON DELETE SET NULL,
  doctor_name text NOT NULL DEFAULT 'Unassigned',
  scheduled_date date NOT NULL,
  scheduled_time time NOT NULL,
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Sent', 'Accepted', 'Completed', 'Cancelled', 'Rejected')),
  priority text NOT NULL DEFAULT 'Normal',
  requested_by text NOT NULL DEFAULT 'hospital'
    CHECK (requested_by IN ('hospital', 'patient')),
  accepted_by text,
  notes text,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hospital_appointments_hospital_date_idx
  ON public.hospital_appointments(hospital_id, scheduled_date, scheduled_time);
CREATE INDEX IF NOT EXISTS hospital_appointments_doctor_date_idx
  ON public.hospital_appointments(doctor_profile_id, scheduled_date, scheduled_time);

DROP TRIGGER IF EXISTS hospital_appointments_updated_at ON public.hospital_appointments;
CREATE TRIGGER hospital_appointments_updated_at
BEFORE UPDATE ON public.hospital_appointments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.hospital_appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hospital_appointments_staff_access ON public.hospital_appointments;
CREATE POLICY hospital_appointments_staff_access
  ON public.hospital_appointments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_appointments.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role IN ('hospital_admin', 'manager', 'receptionist')
        AND hs.is_active
        AND h.status = 'verified'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_appointments.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role IN ('hospital_admin', 'manager', 'receptionist')
        AND hs.is_active
        AND h.status = 'verified'
    )
  );
DROP POLICY IF EXISTS hospital_appointments_doctor_read ON public.hospital_appointments;
CREATE POLICY hospital_appointments_doctor_read
  ON public.hospital_appointments FOR SELECT
  USING (
    doctor_profile_id = auth.uid()
    AND status IN ('Sent', 'Accepted', 'Completed', 'Rejected')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  );
DROP POLICY IF EXISTS hospital_appointments_doctor_update ON public.hospital_appointments;
CREATE POLICY hospital_appointments_doctor_update
  ON public.hospital_appointments FOR UPDATE
  USING (
    doctor_profile_id = auth.uid()
    AND status IN ('Sent', 'Accepted')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  )
  WITH CHECK (
    doctor_profile_id = auth.uid()
    AND status IN ('Accepted', 'Completed', 'Rejected')
    AND hospital_id IN (SELECT public.current_staff_hospital_ids())
  );
DROP POLICY IF EXISTS hospital_appointments_patient_read ON public.hospital_appointments;
CREATE POLICY hospital_appointments_patient_read
  ON public.hospital_appointments FOR SELECT
  USING (patient_profile_id = auth.uid());
DROP POLICY IF EXISTS hospital_appointments_patient_cancel ON public.hospital_appointments;
CREATE POLICY hospital_appointments_patient_cancel
  ON public.hospital_appointments FOR UPDATE
  USING (patient_profile_id = auth.uid() AND status = 'Pending')
  WITH CHECK (patient_profile_id = auth.uid() AND status = 'Cancelled');

DROP POLICY IF EXISTS doctor_profiles_hospital_linked_read ON public.doctor_profiles;
CREATE POLICY doctor_profiles_hospital_linked_read
  ON public.doctor_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      WHERE hs.profile_id = doctor_profiles.profile_id
        AND hs.is_active
        AND hs.hospital_id IN (SELECT public.current_staff_hospital_ids())
    )
  );
DROP POLICY IF EXISTS profiles_hospital_linked_doctor_read ON public.profiles;
CREATE POLICY profiles_hospital_linked_doctor_read
  ON public.profiles FOR SELECT
  USING (
    role = 'doctor'
    AND EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      WHERE hs.profile_id = profiles.id
        AND hs.is_active
        AND hs.hospital_id IN (SELECT public.current_staff_hospital_ids())
    )
  );

CREATE OR REPLACE FUNCTION public.link_doctor_to_hospital(token_hash text, hospital uuid)
RETURNS public.hospital_staff
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospital_staff;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Only an active hospital administrator can link a doctor';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.share_tokens st
    JOIN public.doctor_profiles dp ON dp.profile_id = st.profile_id
    WHERE st.token_hash = link_doctor_to_hospital.token_hash
      AND st.token_type = 'doctor'
      AND st.revoked_at IS NULL
      AND st.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Doctor share token is invalid or expired';
  END IF;

  INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role, is_active)
  SELECT hospital, st.profile_id, 'doctor', true
  FROM public.share_tokens st
  WHERE st.token_hash = link_doctor_to_hospital.token_hash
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

CREATE OR REPLACE FUNCTION public.unlink_doctor_from_hospital(doctor uuid, hospital uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Only an active hospital administrator can unlink a doctor';
  END IF;

  UPDATE public.hospital_staff
  SET is_active = false
  WHERE hospital_id = unlink_doctor_from_hospital.hospital
    AND profile_id = unlink_doctor_from_hospital.doctor
    AND staff_role = 'doctor'
    AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked doctor not found'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.unlink_doctor_from_hospital(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlink_doctor_from_hospital(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_patient_hospital_appointment(
  target_hospital uuid,
  concern text,
  department text,
  appointment_date date,
  appointment_time time,
  priority text,
  notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  patient_name text;
  appointment_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT p.full_name INTO patient_name
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.role = 'patient';
  IF patient_name IS NULL THEN RAISE EXCEPTION 'Patient profile not found'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.hospitals h
    WHERE h.id = target_hospital AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Verified hospital not found';
  END IF;
  IF length(trim(concern)) = 0 OR length(trim(department)) = 0 THEN
    RAISE EXCEPTION 'Appointment reason and department are required';
  END IF;
  IF appointment_date < current_date THEN RAISE EXCEPTION 'Appointment date cannot be in the past'; END IF;

  INSERT INTO public.hospital_appointments(
    hospital_id, patient_profile_id, patient_name, concern, department,
    scheduled_date, scheduled_time, priority, requested_by, notes, created_by
  )
  VALUES (
    target_hospital, auth.uid(), patient_name, trim(concern), trim(department),
    appointment_date, appointment_time, coalesce(nullif(trim(priority), ''), 'Normal'),
    'patient', NULLIF(trim(create_patient_hospital_appointment.notes), ''), auth.uid()
  )
  RETURNING id INTO appointment_id;
  RETURN appointment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_patient_hospital_appointment(uuid, text, text, date, time, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_patient_hospital_appointment(uuid, text, text, date, time, text, text) TO authenticated;
