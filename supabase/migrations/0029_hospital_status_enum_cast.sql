CREATE OR REPLACE FUNCTION public.decide_hospital_verification(
  target_hospital uuid,
  decision text,
  review_notes text DEFAULT NULL
)
RETURNS public.hospitals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.hospitals;
  verification_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Only a platform administrator can verify hospitals';
  END IF;
  IF decision IS NULL OR decision NOT IN ('verified', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid hospital verification decision';
  END IF;

  UPDATE public.hospitals
  SET status = decision::public.hospital_status,
      verified_at = CASE WHEN decision = 'verified' THEN now() ELSE NULL END,
      verified_by = auth.uid()
  WHERE id = target_hospital
  RETURNING * INTO result;
  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Hospital not found';
  END IF;

  UPDATE public.hospital_staff
  SET can_request_access = decision = 'verified' AND staff_role = 'hospital_admin',
      can_upload_records = decision = 'verified' AND staff_role = 'hospital_admin',
      can_view_records = decision = 'verified' AND staff_role = 'hospital_admin'
  WHERE hospital_id = target_hospital;

  SELECT hv.id INTO verification_id
  FROM public.hospital_verifications hv
  WHERE hv.hospital_id = target_hospital
  ORDER BY hv.submitted_at DESC
  LIMIT 1
  FOR UPDATE;

  IF verification_id IS NULL THEN
    INSERT INTO public.hospital_verifications(hospital_id, reviewed_by, decision, notes)
    VALUES (target_hospital, auth.uid(), decision, NULLIF(trim(review_notes), ''));
  ELSE
    UPDATE public.hospital_verifications
    SET reviewed_by = auth.uid(),
        decision = decide_hospital_verification.decision,
        notes = NULLIF(trim(review_notes), '')
    WHERE id = verification_id;
  END IF;

  RETURN result;
END;
$$;
