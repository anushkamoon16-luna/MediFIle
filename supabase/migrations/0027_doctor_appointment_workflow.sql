ALTER TABLE public.hospital_appointments
  ADD COLUMN IF NOT EXISTS family_member_id uuid REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.hospital_appointments
  DROP CONSTRAINT IF EXISTS hospital_appointments_family_member_requires_patient;
ALTER TABLE public.hospital_appointments
  ADD CONSTRAINT hospital_appointments_family_member_requires_patient
  CHECK (family_member_id IS NULL OR patient_profile_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS hospital_appointments_patient_idx
  ON public.hospital_appointments(patient_profile_id, family_member_id, scheduled_date);

CREATE OR REPLACE FUNCTION public.validate_hospital_appointment_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  department_key text := regexp_replace(lower(trim(NEW.department)), '[^a-z0-9]', '', 'g');
BEGIN
  IF NEW.doctor_profile_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF department_key = '' THEN
    RAISE EXCEPTION 'An appointment department is required when assigning a doctor';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    JOIN public.doctor_profiles dp ON dp.profile_id = hs.profile_id
    WHERE hs.hospital_id = NEW.hospital_id
      AND hs.profile_id = NEW.doctor_profile_id
      AND hs.staff_role = 'doctor'
      AND hs.is_active
      AND dp.availability = 'Available'
      AND regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') <> ''
      AND (
        regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') IN ('general', 'generalmedicine')
        OR regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') = department_key
        OR regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') LIKE '%' || department_key || '%'
        OR department_key LIKE '%' || regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') || '%'
      )
  ) THEN
    RAISE EXCEPTION 'The selected doctor must be active, linked to this hospital, available, and matched to the appointment department';
  END IF;

  IF NEW.patient_profile_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = NEW.hospital_id
      AND ap.patient_profile_id = NEW.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM NEW.family_member_id
      AND ap.status = 'active'
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'The patient must have active hospital sharing consent before assigning a doctor';
  END IF;

  IF NEW.family_member_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.family_members fm
    WHERE fm.id = NEW.family_member_id
      AND fm.guardian_id = NEW.patient_profile_id
  ) THEN
    RAISE EXCEPTION 'The selected family member does not belong to this patient profile';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hospital_appointment_assignment_check ON public.hospital_appointments;
CREATE TRIGGER hospital_appointment_assignment_check
BEFORE INSERT OR UPDATE OF hospital_id, patient_profile_id, family_member_id, doctor_profile_id, department
ON public.hospital_appointments
FOR EACH ROW EXECUTE FUNCTION public.validate_hospital_appointment_assignment();

CREATE OR REPLACE FUNCTION public.notify_doctor_of_hospital_appointment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.doctor_profile_id IS NOT NULL
    AND NEW.status = 'Sent'
    AND (
      TG_OP = 'INSERT'
      OR OLD.status IS DISTINCT FROM NEW.status
      OR OLD.doctor_profile_id IS DISTINCT FROM NEW.doctor_profile_id
      OR OLD.scheduled_date IS DISTINCT FROM NEW.scheduled_date
      OR OLD.scheduled_time IS DISTINCT FROM NEW.scheduled_time
    )
  THEN
    INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
    VALUES (
      NEW.doctor_profile_id,
      'appointment_request',
      'New appointment request',
      format(
        '%s · %s · %s at %s',
        NEW.patient_name,
        NEW.department,
        to_char(NEW.scheduled_date, 'Mon DD, YYYY'),
        to_char(NEW.scheduled_time, 'HH12:MI AM')
      ),
      '/doctor'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hospital_appointment_doctor_notification ON public.hospital_appointments;
CREATE TRIGGER hospital_appointment_doctor_notification
AFTER INSERT OR UPDATE OF status, doctor_profile_id, scheduled_date, scheduled_time
ON public.hospital_appointments
FOR EACH ROW EXECUTE FUNCTION public.notify_doctor_of_hospital_appointment();

CREATE OR REPLACE FUNCTION public.get_doctor_appointment_patient_summary(appointment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
BEGIN
  SELECT * INTO appointment
  FROM public.hospital_appointments a
  WHERE a.id = get_doctor_appointment_patient_summary.appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND a.status IN ('Accepted', 'Completed')
    AND EXISTS (
      SELECT 1 FROM public.hospital_staff hs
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
    SELECT 1 FROM public.access_permissions ap
    WHERE ap.hospital_id = appointment.hospital_id
      AND ap.patient_profile_id = appointment.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
      AND ap.status = 'active'
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Active patient consent for this hospital is required to view medical history';
  END IF;

  RETURN public.get_patient_clinical_summary_internal(
    appointment.patient_profile_id,
    appointment.family_member_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_doctor_appointment_patient_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_doctor_appointment_patient_summary(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.doctor_can_view_record(record_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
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
  ) OR EXISTS (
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
     AND ap.starts_at <= now()
     AND ap.expires_at > now()
     AND (cardinality(ap.categories) = 0 OR r.category = ANY(ap.categories))
    WHERE r.id = $1 AND r.deleted_at IS NULL
  );
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'hospital_appointments'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.hospital_appointments;
    END IF;
  END IF;
END;
$$;
