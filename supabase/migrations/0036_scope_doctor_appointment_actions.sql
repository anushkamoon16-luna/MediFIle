CREATE OR REPLACE FUNCTION public.prevent_doctor_appointment_identity_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.doctor_profile_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h
        ON h.id = hs.hospital_id
       AND h.status = 'verified'
      WHERE hs.hospital_id = OLD.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    )
    AND ROW(NEW.id, NEW.created_at, NEW.updated_at)
      IS DISTINCT FROM ROW(OLD.id, OLD.created_at, OLD.updated_at) THEN
    RAISE EXCEPTION 'Doctors cannot modify protected appointment details';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_doctor_appointment_identity_change()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hospital_appointment_identity_guard
ON public.hospital_appointments;
CREATE TRIGGER hospital_appointment_identity_guard
BEFORE UPDATE ON public.hospital_appointments
FOR EACH ROW
EXECUTE FUNCTION public.prevent_doctor_appointment_identity_change();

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
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'An active linked hospital doctor is required';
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
