CREATE OR REPLACE FUNCTION public.hospital_can_view_record(record_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.medical_records r
    JOIN public.access_permissions p ON p.patient_profile_id = r.owner_profile_id
      AND p.family_member_id IS NOT DISTINCT FROM r.family_member_id
      AND p.status = 'active'
      AND p.revoked_at IS NULL
      AND now() BETWEEN p.starts_at AND p.expires_at
      AND (p.record_ids IS NULL OR r.id = ANY(p.record_ids))
      AND r.category = ANY(p.categories)
    JOIN public.hospital_staff hs ON hs.hospital_id = p.hospital_id
      AND hs.profile_id = auth.uid()
      AND hs.is_active
      AND hs.can_view_records
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    WHERE r.id = $1 AND r.deleted_at IS NULL
  ) OR public.doctor_can_view_record($1);
$$;
