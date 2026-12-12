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
  doctor_name text;
BEGIN
  IF auth.uid() IS NULL OR response NOT IN ('Accepted', 'Rejected', 'Completed') THEN
    RAISE EXCEPTION 'Invalid appointment response';
  END IF;

  SELECT p.full_name INTO doctor_name
  FROM public.profiles p
  WHERE p.id = auth.uid();
  IF doctor_name IS NULL OR NOT EXISTS (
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
  WHERE a.id = respond_to_hospital_appointment.appointment_id
    AND a.doctor_profile_id = auth.uid()
  FOR UPDATE;
  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Appointment not found for this doctor';
  END IF;
  IF NOT (
    (appointment.status = 'Sent' AND response IN ('Accepted', 'Rejected'))
    OR (appointment.status = 'Accepted' AND response = 'Completed')
  ) THEN
    RAISE EXCEPTION 'Invalid doctor appointment status transition';
  END IF;

  UPDATE public.hospital_appointments a
  SET status = respond_to_hospital_appointment.response,
      accepted_by = CASE
        WHEN respond_to_hospital_appointment.response = 'Accepted'
          THEN respond_to_hospital_appointment.doctor_name
        ELSE a.accepted_by
      END
  WHERE a.id = appointment.id
  RETURNING a.* INTO appointment;

  RETURN appointment;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_hospital_appointment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_hospital_appointment(uuid, text) TO authenticated;
