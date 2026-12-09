-- Hospital verification access for active hospital admins and managers.

DROP POLICY IF EXISTS hospital_verification_staff_read
ON public.hospital_verifications;

CREATE POLICY hospital_verification_staff_read
ON public.hospital_verifications
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.hospital_staff AS staff
    WHERE staff.hospital_id = hospital_verifications.hospital_id
      AND staff.profile_id = auth.uid()
      AND staff.is_active
      AND staff.staff_role IN ('hospital_admin', 'manager')
  )
);
