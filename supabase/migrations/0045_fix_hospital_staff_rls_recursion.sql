CREATE OR REPLACE FUNCTION public.is_hospital_admin_for(target_hospital uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.hospital_staff AS staff
    JOIN public.hospitals AS hospital ON hospital.id = staff.hospital_id
    WHERE staff.hospital_id = target_hospital
      AND staff.profile_id = auth.uid()
      AND staff.staff_role = 'hospital_admin'
      AND staff.is_active
      AND hospital.status = 'verified'
  );
$$;

REVOKE ALL ON FUNCTION public.is_hospital_admin_for(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_hospital_admin_for(uuid) TO authenticated;

DROP POLICY IF EXISTS staff_admin_write ON public.hospital_staff;

DROP POLICY IF EXISTS hospital_staff_admin_write ON public.hospital_staff;

CREATE POLICY staff_admin_write
  ON public.hospital_staff FOR ALL
  USING (public.is_hospital_admin_for(hospital_id))
  WITH CHECK (public.is_hospital_admin_for(hospital_id));

NOTIFY pgrst, 'reload schema';
