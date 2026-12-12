CREATE OR REPLACE FUNCTION public.resubmit_hospital_verification(
  target_hospital uuid,
  document_paths text[]
)
RETURNS public.hospitals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospitals;
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF coalesce(cardinality(document_paths), 0) < 1
    OR cardinality(document_paths) > 5
    OR EXISTS (
      SELECT 1 FROM unnest(document_paths) AS paths(path)
      WHERE paths.path IS NULL
        OR paths.path !~ ('^' || actor::text || '/[A-Za-z0-9._-]+$')
    ) THEN
    RAISE EXCEPTION 'Upload between one and five valid verification documents';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = actor
      AND hs.staff_role = 'hospital_admin'
      AND hs.is_active
      AND h.status = 'rejected'
  ) THEN
    RAISE EXCEPTION 'Only an administrator of a rejected hospital can resubmit documents';
  END IF;

  UPDATE public.hospitals
  SET status = 'pending',
      verified_at = NULL,
      verified_by = NULL
  WHERE id = target_hospital
  RETURNING * INTO result;

  UPDATE public.hospital_staff
  SET can_request_access = false,
      can_upload_records = false,
      can_view_records = false
  WHERE hospital_id = target_hospital;

  INSERT INTO public.hospital_verifications(hospital_id, document_paths)
  VALUES (target_hospital, document_paths);

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_hospital_verification(uuid, text[])
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_hospital_verification(uuid, text[])
TO authenticated;
