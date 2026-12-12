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
  IF auth.uid() IS NULL OR response_status NOT IN ('Accepted', 'Rejected', 'Completed') THEN
    RAISE EXCEPTION 'Invalid appointment response';
  END IF;

  SELECT p.full_name INTO doctor_full_name
  FROM public.profiles p
  WHERE p.id = auth.uid();
  IF doctor_full_name IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    WHERE hs.profile_id = auth.uid()
      AND hs.staff_role = 'doctor'
      AND hs.is_active
  ) THEN
    RAISE EXCEPTION 'An active linked hospital doctor is required';
  END IF;

  SELECT a.* INTO appointment
  FROM public.hospital_appointments a
  WHERE a.id = requested_appointment_id
    AND a.doctor_profile_id = auth.uid()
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
