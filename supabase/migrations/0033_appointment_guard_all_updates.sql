DROP TRIGGER IF EXISTS hospital_appointment_assignment_check
ON public.hospital_appointments;

CREATE TRIGGER hospital_appointment_assignment_check
BEFORE INSERT OR UPDATE
ON public.hospital_appointments
FOR EACH ROW
EXECUTE FUNCTION public.validate_hospital_appointment_assignment();
