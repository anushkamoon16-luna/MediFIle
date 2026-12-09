CREATE OR REPLACE FUNCTION public.log_access(
  patient uuid,
  record_id uuid,
  action text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_hospital_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF action IS DISTINCT FROM 'record_viewed' THEN
    RAISE EXCEPTION 'Invalid audit action';
  END IF;

  SELECT owner_profile_id
  INTO v_owner
  FROM public.medical_records
  WHERE id = record_id;

  IF NOT FOUND OR v_owner <> patient THEN
    RAISE EXCEPTION 'Record not found';
  END IF;

  IF auth.uid() <> v_owner THEN
    IF NOT public.hospital_can_view_record(record_id) THEN
      RAISE EXCEPTION 'Access denied';
    END IF;

    SELECT hs.hospital_id
    INTO v_hospital_id
    FROM public.access_permissions p
    JOIN public.hospital_staff hs
      ON hs.hospital_id = p.hospital_id
    JOIN public.hospitals h
      ON h.id = hs.hospital_id
    JOIN public.medical_records r
      ON r.id = record_id
    WHERE p.patient_profile_id = patient
      AND p.status = 'active'
      AND now() BETWEEN p.starts_at AND p.expires_at
      AND (p.record_ids IS NULL OR record_id = ANY(p.record_ids))
      AND r.category = ANY(p.categories)
      AND hs.profile_id = auth.uid()
      AND hs.is_active
      AND hs.can_view_records
      AND h.status = 'verified'
    LIMIT 1;
  END IF;

  INSERT INTO public.access_logs (
    actor_profile_id,
    hospital_id,
    patient_profile_id,
    record_id,
    action
  )
  VALUES (
    auth.uid(),
    v_hospital_id,
    patient,
    record_id,
    action
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_access(uuid, uuid, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.log_access(uuid, uuid, text)
TO authenticated;

