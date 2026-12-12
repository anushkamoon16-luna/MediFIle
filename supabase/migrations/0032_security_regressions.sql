CREATE OR REPLACE FUNCTION public.filter_clinical_summary_for_access(
  clinical_summary jsonb,
  allowed_categories public.record_category[],
  has_unscoped_permission boolean
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF clinical_summary IS NULL THEN
    RETURN NULL;
  END IF;

  IF has_unscoped_permission
    AND enum_range(NULL::public.record_category)
      <@ coalesce(allowed_categories, ARRAY[]::public.record_category[]) THEN
    RETURN clinical_summary;
  END IF;

  RETURN jsonb_build_object(
    'profile', jsonb_build_object(
      'id', clinical_summary #> '{profile,id}',
      'full_name', clinical_summary #> '{profile,full_name}'
    ),
    'history', '[]'::jsonb,
    'symptoms', '[]'::jsonb,
    'allergies', '[]'::jsonb,
    'allergies_summary', '',
    'medications', '[]'::jsonb,
    'medications_summary', '',
    'conditions', '[]'::jsonb,
    'conditions_summary', ''
  );
END;
$$;

REVOKE ALL ON FUNCTION public.filter_clinical_summary_for_access(
  jsonb, public.record_category[], boolean
) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_hospital_patient_summary(
  target_hospital uuid,
  patient_id uuid,
  family_member_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  allowed_categories public.record_category[];
  has_unscoped_permission boolean;
  clinical_summary jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_staff_permission(target_hospital, 'view') THEN
    RAISE EXCEPTION 'Hospital record-view permission is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = target_hospital
      AND ap.patient_profile_id = patient_id
      AND ap.family_member_id IS NOT DISTINCT FROM get_hospital_patient_summary.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND now() BETWEEN ap.starts_at AND ap.expires_at
  ) THEN
    RAISE EXCEPTION 'Active patient consent is required';
  END IF;

  SELECT coalesce(
    array_agg(DISTINCT granted.category),
    ARRAY[]::public.record_category[]
  )
  INTO allowed_categories
  FROM public.access_permissions ap
  CROSS JOIN LATERAL unnest(ap.categories) AS granted(category)
  WHERE ap.hospital_id = target_hospital
    AND ap.patient_profile_id = patient_id
    AND ap.family_member_id IS NOT DISTINCT FROM get_hospital_patient_summary.family_member_id
    AND ap.status = 'active'
    AND ap.revoked_at IS NULL
    AND now() BETWEEN ap.starts_at AND ap.expires_at
    AND ap.record_ids IS NULL;

  SELECT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = target_hospital
      AND ap.patient_profile_id = patient_id
      AND ap.family_member_id IS NOT DISTINCT FROM get_hospital_patient_summary.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND now() BETWEEN ap.starts_at AND ap.expires_at
      AND ap.record_ids IS NULL
  )
  INTO has_unscoped_permission;

  clinical_summary := public.get_patient_clinical_summary_internal(
    patient_id,
    family_member_id
  );

  RETURN public.filter_clinical_summary_for_access(
    clinical_summary,
    allowed_categories,
    has_unscoped_permission
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_hospital_appointment_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  department_key text := regexp_replace(lower(trim(NEW.department)), '[^a-z0-9]', '', 'g');
  doctor_name text;
BEGIN
  IF NEW.family_member_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.family_members fm
    WHERE fm.id = NEW.family_member_id
      AND fm.guardian_id = NEW.patient_profile_id
  ) THEN
    RAISE EXCEPTION 'The selected family member does not belong to this patient profile';
  END IF;

  IF TG_OP = 'UPDATE'
    AND OLD.doctor_profile_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h
        ON h.id = hs.hospital_id
       AND h.status = 'verified'
      WHERE hs.hospital_id = OLD.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    )
  THEN
    IF ROW(
      NEW.hospital_id,
      NEW.patient_profile_id,
      NEW.family_member_id,
      NEW.patient_name,
      NEW.concern,
      NEW.department,
      NEW.doctor_profile_id,
      NEW.doctor_name,
      NEW.priority,
      NEW.requested_by,
      NEW.notes,
      NEW.created_by,
      NEW.created_at
    ) IS DISTINCT FROM ROW(
      OLD.hospital_id,
      OLD.patient_profile_id,
      OLD.family_member_id,
      OLD.patient_name,
      OLD.concern,
      OLD.department,
      OLD.doctor_profile_id,
      OLD.doctor_name,
      OLD.priority,
      OLD.requested_by,
      OLD.notes,
      OLD.created_by,
      OLD.created_at
    ) THEN
      RAISE EXCEPTION 'Doctors cannot modify protected appointment details';
    END IF;

    IF (NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
        OR NEW.scheduled_time IS DISTINCT FROM OLD.scheduled_time)
      AND (OLD.status <> 'Accepted' OR NEW.status <> 'Accepted') THEN
      RAISE EXCEPTION 'Doctors may only reschedule accepted appointments';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF OLD.status = 'Sent' AND NEW.status = 'Accepted' THEN
        SELECT p.full_name INTO doctor_name
        FROM public.profiles p
        WHERE p.id = auth.uid();
        IF doctor_name IS NULL OR NEW.accepted_by IS DISTINCT FROM doctor_name THEN
          RAISE EXCEPTION 'The accepting doctor must match the signed-in profile';
        END IF;
      ELSIF OLD.status = 'Sent' AND NEW.status = 'Rejected' THEN
        IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
          RAISE EXCEPTION 'Rejecting an appointment cannot change its accepted-by value';
        END IF;
      ELSIF OLD.status = 'Accepted' AND NEW.status = 'Completed' THEN
        IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
          RAISE EXCEPTION 'Completing an appointment cannot change its accepted-by value';
        END IF;
      ELSE
        RAISE EXCEPTION 'Invalid doctor appointment status transition';
      END IF;
    ELSIF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
      RAISE EXCEPTION 'Doctors cannot modify accepted-by without responding';
    END IF;
  END IF;

  IF NEW.doctor_profile_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF department_key = '' THEN
    RAISE EXCEPTION 'An appointment department is required when assigning a doctor';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    JOIN public.doctor_profiles dp ON dp.profile_id = hs.profile_id
    WHERE hs.hospital_id = NEW.hospital_id
      AND hs.profile_id = NEW.doctor_profile_id
      AND hs.staff_role = 'doctor'
      AND hs.is_active
      AND dp.availability = 'Available'
      AND regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') <> ''
      AND (
        regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') IN ('general', 'generalmedicine')
        OR regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') = department_key
        OR regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') LIKE '%' || department_key || '%'
        OR department_key LIKE '%' || regexp_replace(lower(trim(dp.specialization)), '[^a-z0-9]', '', 'g') || '%'
      )
  ) THEN
    RAISE EXCEPTION 'The selected doctor must be active, linked to this hospital, available, and matched to the appointment department';
  END IF;

  IF NEW.patient_profile_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = NEW.hospital_id
      AND ap.patient_profile_id = NEW.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM NEW.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'The patient must have active hospital sharing consent before assigning a doctor';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_doctor_appointment_patient_summary(appointment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
  allowed_categories public.record_category[];
  has_unscoped_permission boolean;
  clinical_summary jsonb;
BEGIN
  SELECT * INTO appointment
  FROM public.hospital_appointments a
  WHERE a.id = get_doctor_appointment_patient_summary.appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND a.status IN ('Accepted', 'Completed')
    AND EXISTS (
      SELECT 1
      FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
      WHERE hs.hospital_id = a.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role = 'doctor'
        AND hs.is_active
    );

  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Only the assigned doctor can view history after accepting this appointment';
  END IF;
  IF appointment.patient_profile_id IS NULL THEN
    RAISE EXCEPTION 'This appointment is not linked to a patient profile';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = appointment.hospital_id
      AND ap.patient_profile_id = appointment.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Active patient consent for this hospital is required to view medical history';
  END IF;

  SELECT coalesce(
    array_agg(DISTINCT granted.category),
    ARRAY[]::public.record_category[]
  )
  INTO allowed_categories
  FROM public.access_permissions ap
  CROSS JOIN LATERAL unnest(ap.categories) AS granted(category)
  WHERE ap.hospital_id = appointment.hospital_id
    AND ap.patient_profile_id = appointment.patient_profile_id
    AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
    AND ap.status = 'active'
    AND ap.revoked_at IS NULL
    AND ap.starts_at <= now()
    AND ap.expires_at > now()
    AND ap.record_ids IS NULL;

  SELECT EXISTS (
    SELECT 1
    FROM public.access_permissions ap
    WHERE ap.hospital_id = appointment.hospital_id
      AND ap.patient_profile_id = appointment.patient_profile_id
      AND ap.family_member_id IS NOT DISTINCT FROM appointment.family_member_id
      AND ap.status = 'active'
      AND ap.revoked_at IS NULL
      AND ap.starts_at <= now()
      AND ap.expires_at > now()
      AND ap.record_ids IS NULL
  )
  INTO has_unscoped_permission;

  clinical_summary := public.get_patient_clinical_summary_internal(
    appointment.patient_profile_id,
    appointment.family_member_id
  );

  RETURN public.filter_clinical_summary_for_access(
    clinical_summary,
    allowed_categories,
    has_unscoped_permission
  );
END;
$$;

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

  UPDATE public.hospital_appointments
  SET status = response,
      accepted_by = CASE WHEN response = 'Accepted' THEN doctor_name ELSE accepted_by END
  WHERE id = appointment.id
  RETURNING * INTO appointment;

  RETURN appointment;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_hospital_appointment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_hospital_appointment(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reschedule_hospital_appointment(
  appointment_id uuid,
  scheduled_date date,
  scheduled_time time
)
RETURNS public.hospital_appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  appointment public.hospital_appointments;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    WHERE hs.profile_id = auth.uid()
      AND hs.staff_role = 'doctor'
      AND hs.is_active
  ) THEN
    RAISE EXCEPTION 'An active linked hospital doctor is required';
  END IF;

  UPDATE public.hospital_appointments a
  SET scheduled_date = reschedule_hospital_appointment.scheduled_date,
      scheduled_time = reschedule_hospital_appointment.scheduled_time
  WHERE a.id = reschedule_hospital_appointment.appointment_id
    AND a.doctor_profile_id = auth.uid()
    AND a.status = 'Accepted'
  RETURNING a.* INTO appointment;

  IF appointment.id IS NULL THEN
    RAISE EXCEPTION 'Only the assigned doctor can reschedule an accepted appointment';
  END IF;
  RETURN appointment;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_hospital_appointment(uuid, date, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_hospital_appointment(uuid, date, time) TO authenticated;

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
  verification public.hospital_verifications;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Only a platform administrator can verify hospitals';
  END IF;
  IF decision IS NULL OR decision NOT IN ('verified', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid hospital verification decision';
  END IF;

  SELECT h.* INTO result
  FROM public.hospitals h
  WHERE h.id = target_hospital
  FOR UPDATE;
  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Hospital not found';
  END IF;

  SELECT hv.* INTO verification
  FROM public.hospital_verifications hv
  WHERE hv.hospital_id = target_hospital
  ORDER BY hv.submitted_at DESC, hv.id DESC
  LIMIT 1
  FOR UPDATE;

  IF decision = 'verified' THEN
    IF result.status <> 'pending' THEN
      RAISE EXCEPTION 'Only a pending hospital can be approved';
    END IF;
    IF verification.id IS NULL OR verification.decision IS NOT NULL THEN
      RAISE EXCEPTION 'A current, unreviewed verification submission is required';
    END IF;
    IF coalesce(cardinality(verification.document_paths), 0) < 1
      OR cardinality(verification.document_paths) > 5
      OR cardinality(verification.document_paths) <> (
        SELECT count(DISTINCT path)::integer
        FROM unnest(verification.document_paths) AS submitted(path)
      )
      OR EXISTS (
        SELECT 1
        FROM unnest(verification.document_paths) AS submitted(path)
        WHERE submitted.path IS NULL
          OR submitted.path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+$'
          OR NOT EXISTS (
            SELECT 1
            FROM storage.objects object
            JOIN public.hospital_staff hs
              ON hs.profile_id = object.owner
             AND hs.hospital_id = target_hospital
             AND hs.staff_role = 'hospital_admin'
             AND hs.is_active
            WHERE object.bucket_id = 'hospital-verification'
              AND object.name = submitted.path
              AND object.owner::text = split_part(submitted.path, '/', 1)
          )
          OR EXISTS (
            SELECT 1
            FROM public.hospital_verifications previous
            CROSS JOIN LATERAL unnest(previous.document_paths) AS prior(path)
            WHERE previous.id <> verification.id
              AND prior.path = submitted.path
          )
      ) THEN
      RAISE EXCEPTION 'The current submission must contain one to five new, owned, available verification documents';
    END IF;
  END IF;

  UPDATE public.hospitals
  SET status = decision::public.hospital_status,
      verified_at = CASE WHEN decision = 'verified' THEN now() ELSE NULL END,
      verified_by = auth.uid()
  WHERE id = target_hospital
  RETURNING * INTO result;

  UPDATE public.hospital_staff
  SET can_request_access = decision = 'verified' AND staff_role = 'hospital_admin',
      can_upload_records = decision = 'verified' AND staff_role = 'hospital_admin',
      can_view_records = decision = 'verified' AND staff_role = 'hospital_admin'
  WHERE hospital_id = target_hospital;

  IF verification.id IS NULL THEN
    INSERT INTO public.hospital_verifications(hospital_id, reviewed_by, decision, notes)
    VALUES (target_hospital, auth.uid(), decision, NULLIF(trim(review_notes), ''));
  ELSE
    UPDATE public.hospital_verifications
    SET reviewed_by = auth.uid(),
        decision = decide_hospital_verification.decision,
        notes = NULLIF(trim(review_notes), '')
    WHERE id = verification.id;
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_hospital_verification(uuid, text, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_hospital_verification(uuid, text, text)
TO authenticated;
