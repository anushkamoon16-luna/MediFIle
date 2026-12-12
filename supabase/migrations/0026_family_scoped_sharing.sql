ALTER TABLE public.share_tokens
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.share_tokens
  DROP CONSTRAINT IF EXISTS share_tokens_family_member_type_check;

ALTER TABLE public.share_tokens
  ADD CONSTRAINT share_tokens_family_member_type_check
    CHECK (family_member_id IS NULL OR token_type = 'patient');

ALTER TABLE public.doctor_patient_permissions
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.allergies
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.conditions
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.symptoms
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.symptom_entries
  ADD COLUMN IF NOT EXISTS family_member_id uuid
    REFERENCES public.family_members(id) ON DELETE CASCADE;

ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS medical_history_summary text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS symptoms_summary text NOT NULL DEFAULT '';

ALTER TABLE public.doctor_patient_permissions
  DROP CONSTRAINT IF EXISTS doctor_patient_permissions_patient_profile_id_doctor_profile_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS doctor_patient_permissions_self_unique
  ON public.doctor_patient_permissions(patient_profile_id, doctor_profile_id)
  WHERE family_member_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS doctor_patient_permissions_family_unique
  ON public.doctor_patient_permissions(patient_profile_id, doctor_profile_id, family_member_id)
  WHERE family_member_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.doctor_has_patient_access(patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_patient_permissions dp
    WHERE dp.patient_profile_id = $1
      AND dp.family_member_id IS NULL
      AND dp.doctor_profile_id = auth.uid()
      AND dp.revoked_at IS NULL
      AND dp.expires_at > now()
  );
$$;

CREATE OR REPLACE FUNCTION public.create_share_token(
  token_hash text,
  token_type text,
  lifetime_minutes integer DEFAULT 5
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  expiry timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF token_hash !~ '^[0-9a-f]{64}$'
    OR token_type NOT IN ('patient', 'doctor')
    OR lifetime_minutes < 1 OR lifetime_minutes > 30 THEN
    RAISE EXCEPTION 'Invalid share token';
  END IF;
  IF token_type = 'doctor' AND NOT EXISTS (
    SELECT 1 FROM public.doctor_profiles WHERE profile_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Doctor profile required';
  END IF;

  UPDATE public.share_tokens st
  SET revoked_at = now()
  WHERE st.profile_id = auth.uid()
    AND st.token_type = create_share_token.token_type
    AND st.family_member_id IS NULL
    AND st.revoked_at IS NULL;

  expiry := now() + make_interval(mins => lifetime_minutes);
  INSERT INTO public.share_tokens(token_hash, profile_id, token_type, expires_at)
  VALUES (token_hash, auth.uid(), token_type, expiry);
  RETURN expiry;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_family_member_share_token(
  token_hash text,
  family_member uuid,
  lifetime_minutes integer DEFAULT 5
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  expiry timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF token_hash !~ '^[0-9a-f]{64}$'
    OR lifetime_minutes < 1 OR lifetime_minutes > 30 THEN
    RAISE EXCEPTION 'Invalid family share token';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.family_members fm
    WHERE fm.id = family_member AND fm.guardian_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Family profile not found or not managed by this account';
  END IF;

  UPDATE public.share_tokens st
  SET revoked_at = now()
  WHERE st.profile_id = auth.uid()
    AND st.token_type = 'patient'
    AND st.family_member_id = create_family_member_share_token.family_member
    AND st.revoked_at IS NULL;

  expiry := now() + make_interval(mins => lifetime_minutes);
  INSERT INTO public.share_tokens(token_hash, profile_id, token_type, family_member_id, expires_at)
  VALUES (token_hash, auth.uid(), 'patient', family_member, expiry);
  RETURN expiry;
END;
$$;

DROP FUNCTION IF EXISTS public.create_hospital_access_request(uuid, text, public.record_category[], integer, uuid);

CREATE FUNCTION public.create_hospital_access_request(
  patient uuid,
  purpose text,
  categories public.record_category[],
  hours integer,
  hospital uuid,
  family_member uuid DEFAULT NULL
)
RETURNS public.access_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.access_requests;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_staff_permission(hospital, 'request') THEN
    RAISE EXCEPTION 'Not authorized to request patient access at this hospital';
  END IF;
  IF hours < 1 OR hours > 720 OR length(trim(purpose)) = 0 THEN
    RAISE EXCEPTION 'Invalid access request';
  END IF;
  IF coalesce(cardinality(categories), 0) = 0 THEN
    RAISE EXCEPTION 'At least one access category is required';
  END IF;
  IF family_member IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.family_members fm
    WHERE fm.id = family_member AND fm.guardian_id = patient
  ) THEN
    RAISE EXCEPTION 'Family profile does not belong to this patient account';
  END IF;

  INSERT INTO public.access_requests(
    hospital_id, requested_by_staff_id, patient_profile_id, family_member_id,
    purpose, categories, requested_duration_hours
  )
  VALUES (
    hospital, auth.uid(), patient, family_member, trim(purpose), categories, hours
  )
  RETURNING * INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    patient, 'access_request', 'Hospital access request',
    CASE WHEN family_member IS NULL
      THEN 'A hospital has requested access to your medical records.'
      ELSE 'A hospital has requested access to a family member profile you manage.'
    END,
    '/app/shared-access'
  );
  INSERT INTO public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
  VALUES (
    auth.uid(), hospital, patient, 'access_requested',
    jsonb_build_object('request_id', result.id, 'family_member_id', family_member)
  );

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_family_member_share_token(text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_member_share_token(text, uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.create_hospital_access_request(uuid, text, public.record_category[], integer, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_hospital_access_request(uuid, text, public.record_category[], integer, uuid, uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.list_hospital_patient_requests();

CREATE FUNCTION public.list_hospital_patient_requests()
RETURNS TABLE(
  hospital_id uuid,
  request_id uuid,
  patient_profile_id uuid,
  patient_name text,
  purpose text,
  categories public.record_category[],
  request_status public.request_status,
  requested_duration_hours integer,
  created_at timestamptz,
  permission_expires_at timestamptz,
  family_member_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ar.hospital_id, ar.id, ar.patient_profile_id,
         COALESCE(fm.full_name, p.full_name), ar.purpose, ar.categories,
         ar.status, ar.requested_duration_hours, ar.created_at, ap.expires_at,
         ar.family_member_id
  FROM public.access_requests ar
  JOIN public.profiles p ON p.id = ar.patient_profile_id
  LEFT JOIN public.family_members fm ON fm.id = ar.family_member_id
    AND fm.guardian_id = ar.patient_profile_id
  JOIN public.hospitals h ON h.id = ar.hospital_id AND h.status = 'verified'
  JOIN public.hospital_staff hs ON hs.hospital_id = ar.hospital_id
    AND hs.profile_id = auth.uid() AND hs.is_active
  LEFT JOIN public.access_permissions ap ON ap.request_id = ar.id
    AND ap.status = 'active' AND ap.expires_at > now()
  WHERE auth.uid() IS NOT NULL
    AND (
      (
        ar.status = 'pending'
        AND public.has_staff_permission(ar.hospital_id, 'request')
      )
      OR (
        ap.id IS NOT NULL
        AND public.has_staff_permission(ar.hospital_id, 'view')
      )
    )
  ORDER BY ar.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_hospital_patient_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_hospital_patient_requests() TO authenticated;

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
      AND now() BETWEEN p.starts_at AND p.expires_at
      AND (p.record_ids IS NULL OR r.id = ANY(p.record_ids))
      AND r.category = ANY(p.categories)
    JOIN public.hospital_staff hs ON hs.hospital_id = p.hospital_id
      AND hs.profile_id = auth.uid() AND hs.is_active AND hs.can_view_records
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    WHERE r.id = $1 AND r.deleted_at IS NULL
  ) OR public.doctor_can_view_record($1);
$$;

CREATE OR REPLACE FUNCTION public.doctor_has_family_member_access(
  patient_id uuid,
  family_member_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_patient_permissions dp
    JOIN public.family_members fm ON fm.id = dp.family_member_id
      AND fm.guardian_id = dp.patient_profile_id
    WHERE dp.patient_profile_id = $1
      AND dp.family_member_id = $2
      AND dp.doctor_profile_id = auth.uid()
      AND dp.revoked_at IS NULL
      AND dp.expires_at > now()
  );
$$;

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
  );
$$;

CREATE OR REPLACE FUNCTION public.grant_doctor_family_access(
  token_hash text,
  family_member uuid,
  lifetime_hours integer DEFAULT 24
)
RETURNS public.doctor_patient_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token public.share_tokens;
  result public.doctor_patient_permissions;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF lifetime_hours < 1 OR lifetime_hours > 720 THEN
    RAISE EXCEPTION 'Invalid access duration';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.family_members fm
    WHERE fm.id = family_member AND fm.guardian_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Family profile not found or not managed by this account';
  END IF;

  SELECT * INTO token FROM public.share_tokens st
  WHERE st.token_hash = grant_doctor_family_access.token_hash
    AND st.token_type = 'doctor'
    AND st.revoked_at IS NULL
    AND st.expires_at > now();
  IF token.profile_id IS NULL THEN RAISE EXCEPTION 'Doctor share token expired or invalid'; END IF;

  INSERT INTO public.doctor_patient_permissions AS dp(
    patient_profile_id, doctor_profile_id, family_member_id, expires_at, revoked_at
  )
  VALUES (
    auth.uid(), token.profile_id, family_member, now() + make_interval(hours => lifetime_hours), NULL
  )
  ON CONFLICT (patient_profile_id, doctor_profile_id, family_member_id)
    WHERE family_member_id IS NOT NULL
    DO UPDATE SET expires_at = EXCLUDED.expires_at, revoked_at = NULL
  RETURNING dp.* INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    token.profile_id, 'patient_access_granted', 'Family profile access granted',
    'A guardian granted you time-limited access to a family member profile.', '/doctor/patients'
  );
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_doctor_access(
  token_hash text,
  lifetime_hours integer DEFAULT 24
)
RETURNS public.doctor_patient_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token public.share_tokens;
  result public.doctor_patient_permissions;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF lifetime_hours < 1 OR lifetime_hours > 720 THEN
    RAISE EXCEPTION 'Invalid access duration';
  END IF;

  SELECT * INTO token FROM public.share_tokens st
  WHERE st.token_hash = grant_doctor_access.token_hash
    AND st.token_type = 'doctor'
    AND st.revoked_at IS NULL
    AND st.expires_at > now();
  IF token.profile_id IS NULL THEN RAISE EXCEPTION 'Doctor share token expired or invalid'; END IF;

  INSERT INTO public.doctor_patient_permissions AS dp(
    patient_profile_id, doctor_profile_id, family_member_id, expires_at, revoked_at
  )
  VALUES (
    auth.uid(), token.profile_id, NULL, now() + make_interval(hours => lifetime_hours), NULL
  )
  ON CONFLICT (patient_profile_id, doctor_profile_id)
    WHERE family_member_id IS NULL
    DO UPDATE SET expires_at = EXCLUDED.expires_at, revoked_at = NULL
  RETURNING dp.* INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (
    token.profile_id, 'patient_access_granted', 'Patient access granted',
    'A patient granted you time-limited access to their medical summary and records.', '/doctor/patients'
  );
  RETURN result;
END;
$$;

DROP FUNCTION IF EXISTS public.list_doctor_patients();

CREATE FUNCTION public.list_doctor_patients()
RETURNS TABLE(
  patient_profile_id uuid,
  full_name text,
  expires_at timestamptz,
  family_member_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dp.patient_profile_id, COALESCE(fm.full_name, p.full_name),
         dp.expires_at, dp.family_member_id
  FROM public.doctor_patient_permissions dp
  JOIN public.profiles p ON p.id = dp.patient_profile_id
  LEFT JOIN public.family_members fm ON fm.id = dp.family_member_id
    AND fm.guardian_id = dp.patient_profile_id
  WHERE dp.doctor_profile_id = auth.uid()
    AND dp.revoked_at IS NULL
    AND dp.expires_at > now()
  ORDER BY COALESCE(fm.full_name, p.full_name);
$$;

DROP FUNCTION IF EXISTS public.list_doctor_permissions();

CREATE FUNCTION public.list_doctor_permissions()
RETURNS TABLE(
  id uuid,
  doctor_profile_id uuid,
  doctor_name text,
  expires_at timestamptz,
  revoked_at timestamptz,
  family_member_id uuid,
  family_member_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dp.id, dp.doctor_profile_id, p.full_name, dp.expires_at,
         dp.revoked_at, dp.family_member_id, fm.full_name
  FROM public.doctor_patient_permissions dp
  JOIN public.profiles p ON p.id = dp.doctor_profile_id
  LEFT JOIN public.family_members fm ON fm.id = dp.family_member_id
    AND fm.guardian_id = dp.patient_profile_id
  WHERE dp.patient_profile_id = auth.uid()
  ORDER BY dp.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_patient_clinical_summary_internal(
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
  result jsonb;
BEGIN
  IF family_member_id IS NULL THEN
    SELECT jsonb_build_object(
      'profile', jsonb_build_object(
        'id', p.id, 'full_name', p.full_name, 'dob', p.dob,
        'phone', p.phone, 'blood_group', hp.blood_group
      ),
      'history', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'type', h.type, 'title', h.title, 'details', h.details,
          'start_date', h.start_date, 'end_date', h.end_date
        ) ORDER BY h.start_date DESC NULLS LAST)
        FROM public.medical_history h
        WHERE h.owner_profile_id = patient_id AND h.family_member_id IS NULL
      ), '[]'::jsonb),
      'symptoms', COALESCE((
        SELECT jsonb_agg(s.symptom_row ORDER BY s.recorded_at DESC)
        FROM (
          SELECT jsonb_build_object(
            'recorded_at', s.recorded_at, 'symptom', s.symptom,
            'severity', s.severity, 'notes', s.notes
          ) AS symptom_row, s.recorded_at
          FROM public.symptoms s
          WHERE s.owner_profile_id = patient_id AND s.family_member_id IS NULL
          UNION ALL
          SELECT jsonb_build_object(
            'recorded_at', se.recorded_at, 'symptom', se.symptom,
            'severity', se.severity, 'notes', se.notes
          ), se.recorded_at
          FROM public.symptom_entries se
          WHERE se.owner_profile_id = patient_id AND se.family_member_id IS NULL
        ) s
      ), '[]'::jsonb),
      'allergies', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', a.name, 'reaction', a.reaction, 'severity', a.severity
        ))
        FROM public.allergies a
        WHERE a.owner_profile_id = patient_id AND a.family_member_id IS NULL
      ), '[]'::jsonb),
      'allergies_summary', '',
      'medications', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', m.name, 'dosage', m.dosage, 'frequency', m.frequency
        ))
        FROM public.medications m
        WHERE m.owner_profile_id = patient_id AND m.family_member_id IS NULL AND m.active
      ), '[]'::jsonb),
      'medications_summary', '',
      'conditions', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', c.name, 'status', c.status, 'notes', c.notes
        ))
        FROM public.conditions c
        WHERE c.owner_profile_id = patient_id AND c.family_member_id IS NULL
      ), '[]'::jsonb),
      'conditions_summary', ''
    ) INTO result
    FROM public.profiles p
    LEFT JOIN public.health_profile hp ON hp.profile_id = p.id
    WHERE p.id = patient_id;
  ELSE
    SELECT jsonb_build_object(
      'profile', jsonb_build_object(
        'id', fm.id, 'full_name', fm.full_name, 'dob', fm.dob,
        'phone', NULL, 'blood_group', hp.blood_group
      ),
      'history', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'type', h.type, 'title', h.title, 'details', h.details,
          'start_date', h.start_date, 'end_date', h.end_date
        ) ORDER BY h.start_date DESC NULLS LAST)
        FROM public.medical_history h
        WHERE h.owner_profile_id = patient_id AND h.family_member_id = fm.id
      ), '[]'::jsonb) || CASE WHEN NULLIF(fm.medical_history_summary, '') IS NULL
        THEN '[]'::jsonb
        ELSE jsonb_build_array(jsonb_build_object(
          'type', 'history', 'title', 'Medical history',
          'details', fm.medical_history_summary, 'start_date', NULL, 'end_date', NULL
        ))
      END,
      'symptoms', COALESCE((
        SELECT jsonb_agg(s.symptom_row ORDER BY s.recorded_at DESC)
        FROM (
          SELECT jsonb_build_object(
            'recorded_at', s.recorded_at, 'symptom', s.symptom,
            'severity', s.severity, 'notes', s.notes
          ) AS symptom_row, s.recorded_at
          FROM public.symptoms s
          WHERE s.owner_profile_id = patient_id AND s.family_member_id = fm.id
          UNION ALL
          SELECT jsonb_build_object(
            'recorded_at', se.recorded_at, 'symptom', se.symptom,
            'severity', se.severity, 'notes', se.notes
          ), se.recorded_at
          FROM public.symptom_entries se
          WHERE se.owner_profile_id = patient_id AND se.family_member_id = fm.id
        ) s
      ), '[]'::jsonb) || CASE WHEN NULLIF(fm.symptoms_summary, '') IS NULL
        THEN '[]'::jsonb
        ELSE jsonb_build_array(jsonb_build_object(
          'recorded_at', 'Current', 'symptom', fm.symptoms_summary,
          'severity', NULL, 'notes', NULL
        ))
      END,
      'allergies', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', a.name, 'reaction', a.reaction, 'severity', a.severity
        ))
        FROM public.allergies a
        WHERE a.owner_profile_id = patient_id AND a.family_member_id = fm.id
      ), '[]'::jsonb),
      'allergies_summary', COALESCE(fm.allergies_summary, ''),
      'medications', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', m.name, 'dosage', m.dosage, 'frequency', m.frequency
        ))
        FROM public.medications m
        WHERE m.owner_profile_id = patient_id AND m.family_member_id = fm.id AND m.active
      ), '[]'::jsonb),
      'medications_summary', COALESCE(fm.medications_summary, ''),
      'conditions', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'name', c.name, 'status', c.status, 'notes', c.notes
        ))
        FROM public.conditions c
        WHERE c.owner_profile_id = patient_id AND c.family_member_id = fm.id
      ), '[]'::jsonb),
      'conditions_summary', COALESCE(fm.conditions_summary, '')
    ) INTO result
    FROM public.family_members fm
    LEFT JOIN public.health_profile hp ON hp.family_member_id = fm.id
    WHERE fm.id = get_patient_clinical_summary_internal.family_member_id AND fm.guardian_id = patient_id;
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_patient_clinical_summary_internal(uuid, uuid) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.get_doctor_patient_summary(uuid);

CREATE FUNCTION public.get_doctor_patient_summary(
  patient_id uuid,
  family_member_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF family_member_id IS NULL THEN
    IF NOT public.doctor_has_patient_access(patient_id) THEN
      RAISE EXCEPTION 'Patient consent is required';
    END IF;
  ELSIF NOT public.doctor_has_family_member_access(patient_id, family_member_id) THEN
    RAISE EXCEPTION 'Family member consent is required';
  END IF;
  RETURN public.get_patient_clinical_summary_internal(patient_id, family_member_id);
END;
$$;

DROP FUNCTION IF EXISTS public.create_doctor_record(uuid, public.record_category, text, text, date);

CREATE FUNCTION public.create_doctor_record(
  patient_id uuid,
  category public.record_category,
  title text,
  description text,
  record_date date,
  family_member_id uuid DEFAULT NULL
)
RETURNS public.medical_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.medical_records;
  doctor_name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF family_member_id IS NULL THEN
    IF NOT public.doctor_has_patient_access(patient_id) THEN
      RAISE EXCEPTION 'Active patient consent is required';
    END IF;
  ELSIF NOT public.doctor_has_family_member_access(patient_id, family_member_id) THEN
    RAISE EXCEPTION 'Active family member consent is required';
  END IF;

  SELECT full_name INTO doctor_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.medical_records (
    owner_profile_id, family_member_id, category, title, description,
    provider_name, record_date, uploaded_by, verification_status
  )
  VALUES (
    patient_id, family_member_id, create_doctor_record.category,
    trim(create_doctor_record.title),
    NULLIF(trim(create_doctor_record.description), ''), doctor_name,
    create_doctor_record.record_date, auth.uid(), 'self_uploaded'
  )
  RETURNING * INTO result;
  RETURN result;
END;
$$;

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
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_staff_permission(target_hospital, 'view') THEN
    RAISE EXCEPTION 'Hospital record-view permission is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.access_permissions ap
    WHERE ap.hospital_id = target_hospital
      AND ap.patient_profile_id = patient_id
      AND ap.family_member_id IS NOT DISTINCT FROM get_hospital_patient_summary.family_member_id
      AND ap.status = 'active'
      AND now() BETWEEN ap.starts_at AND ap.expires_at
  ) THEN
    RAISE EXCEPTION 'Active patient consent is required';
  END IF;

  RETURN public.get_patient_clinical_summary_internal(patient_id, family_member_id);
END;
$$;

REVOKE ALL ON FUNCTION public.doctor_has_family_member_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_has_family_member_access(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.grant_doctor_family_access(text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_doctor_family_access(text, uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.get_doctor_patient_summary(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_doctor_patient_summary(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_patient_clinical_summary_internal(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_hospital_patient_summary(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_hospital_patient_summary(uuid, uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.create_doctor_record(uuid, public.record_category, text, text, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_doctor_record(uuid, public.record_category, text, text, date, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.list_doctor_patients() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_doctor_patients() TO authenticated;
REVOKE ALL ON FUNCTION public.list_doctor_permissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_doctor_permissions() TO authenticated;
