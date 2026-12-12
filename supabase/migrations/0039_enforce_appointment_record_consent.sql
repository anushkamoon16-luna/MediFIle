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
     AND ap.revoked_at IS NULL
     AND ap.starts_at <= now()
     AND ap.expires_at > now()
     AND r.category = ANY(ap.categories)
     AND (ap.record_ids IS NULL OR r.id = ANY(ap.record_ids))
    WHERE r.id = $1 AND r.deleted_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.doctor_can_view_record(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_can_view_record(uuid) TO authenticated;
