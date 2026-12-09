CREATE TABLE public.doctor_profiles (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  qualification text NOT NULL DEFAULT '',
  experience_years integer NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  registration_number text NOT NULL UNIQUE,
  specialization text NOT NULL DEFAULT '',
  availability text NOT NULL DEFAULT 'Available'
    CHECK (availability IN ('Available', 'Busy', 'Offline')),
  professional_history text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.medical_records
  ADD COLUMN provider_name text;

CREATE TRIGGER doctor_profiles_updated_at
BEFORE UPDATE ON public.doctor_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.share_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_type text NOT NULL CHECK (token_type IN ('patient', 'doctor')),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX share_tokens_profile_type_idx
  ON public.share_tokens(profile_id, token_type, expires_at DESC);

CREATE TABLE public.doctor_patient_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doctor_profile_id uuid NOT NULL REFERENCES public.doctor_profiles(profile_id) ON DELETE CASCADE,
  categories public.record_category[] NOT NULL DEFAULT '{}',
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_profile_id, doctor_profile_id)
);

CREATE INDEX doctor_patient_permissions_doctor_idx
  ON public.doctor_patient_permissions(doctor_profile_id, patient_profile_id, expires_at);

ALTER TABLE public.doctor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_patient_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY doctor_profiles_owner
  ON public.doctor_profiles FOR ALL
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

CREATE POLICY doctor_profiles_shared_read
  ON public.doctor_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.share_tokens st
      WHERE st.profile_id = doctor_profiles.profile_id
        AND st.token_type = 'doctor'
        AND st.revoked_at IS NULL
        AND st.expires_at > now()
    )
  );

CREATE POLICY doctor_patient_permissions_patient_read
  ON public.doctor_patient_permissions FOR SELECT
  USING (patient_profile_id = auth.uid());

CREATE POLICY doctor_patient_permissions_doctor_read
  ON public.doctor_patient_permissions FOR SELECT
  USING (doctor_profile_id = auth.uid());

CREATE POLICY hospital_staff_own_membership_read
  ON public.hospital_staff FOR SELECT
  USING (profile_id = auth.uid());

CREATE POLICY hospitals_member_read
  ON public.hospitals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      WHERE hs.hospital_id = hospitals.id
        AND hs.profile_id = auth.uid()
        AND hs.is_active
    )
  );

CREATE OR REPLACE FUNCTION public.register_doctor(
  qualification text,
  experience_years integer,
  registration_number text,
  specialization text
)
RETURNS public.doctor_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctor_profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF experience_years < 0 OR length(trim(registration_number)) < 3 THEN
    RAISE EXCEPTION 'Invalid doctor registration details';
  END IF;

  UPDATE public.profiles
  SET role = 'doctor'
  WHERE id = auth.uid()
    AND role IN ('patient', 'doctor');

  INSERT INTO public.doctor_profiles AS dp (
    profile_id, qualification, experience_years,
    registration_number, specialization
  )
  VALUES (
    auth.uid(), trim(register_doctor.qualification),
    register_doctor.experience_years,
    trim(register_doctor.registration_number),
    trim(register_doctor.specialization)
  )
  ON CONFLICT (profile_id) DO UPDATE SET
    qualification = EXCLUDED.qualification,
    experience_years = EXCLUDED.experience_years,
    registration_number = EXCLUDED.registration_number,
    specialization = EXCLUDED.specialization
  RETURNING dp.* INTO result;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_doctor_profile(
  full_name text,
  phone text,
  qualification text,
  experience_years integer,
  specialization text,
  availability text,
  professional_history text
)
RETURNS public.doctor_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctor_profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF availability NOT IN ('Available', 'Busy', 'Offline') THEN
    RAISE EXCEPTION 'Invalid availability';
  END IF;

  UPDATE public.profiles
  SET full_name = trim(save_doctor_profile.full_name),
      phone = NULLIF(trim(save_doctor_profile.phone), '')
  WHERE id = auth.uid() AND role = 'doctor';
  IF NOT FOUND THEN RAISE EXCEPTION 'Doctor profile not found'; END IF;

  UPDATE public.doctor_profiles AS dp
  SET qualification = trim(save_doctor_profile.qualification),
      experience_years = save_doctor_profile.experience_years,
      specialization = trim(save_doctor_profile.specialization),
      availability = save_doctor_profile.availability,
      professional_history = trim(save_doctor_profile.professional_history)
  WHERE dp.profile_id = auth.uid()
  RETURNING dp.* INTO result;
  IF result.profile_id IS NULL THEN RAISE EXCEPTION 'Doctor profile not found'; END IF;
  RETURN result;
END;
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

  UPDATE public.share_tokens AS st
  SET revoked_at = now()
  WHERE st.profile_id = auth.uid()
    AND st.token_type = create_share_token.token_type
    AND st.revoked_at IS NULL;

  expiry := now() + make_interval(mins => lifetime_minutes);
  INSERT INTO public.share_tokens(token_hash, profile_id, token_type, expires_at)
  VALUES (token_hash, auth.uid(), token_type, expiry);
  RETURN expiry;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_share_token(token_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.share_tokens
  SET revoked_at = now()
  WHERE share_tokens.token_hash = revoke_share_token.token_hash
    AND profile_id = auth.uid()
    AND revoked_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.doctor_has_patient_access(patient_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_patient_permissions dp
    WHERE dp.patient_profile_id = $1
      AND dp.doctor_profile_id = auth.uid()
      AND dp.revoked_at IS NULL
      AND dp.expires_at > now()
  );
$$;

CREATE OR REPLACE FUNCTION public.doctor_can_view_record(record_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.medical_records r
    JOIN public.doctor_patient_permissions dp
      ON dp.patient_profile_id = r.owner_profile_id
     AND dp.doctor_profile_id = auth.uid()
     AND dp.revoked_at IS NULL
     AND dp.expires_at > now()
     AND (cardinality(dp.categories) = 0 OR r.category = ANY(dp.categories))
    WHERE r.id = $1 AND r.deleted_at IS NULL
  );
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

  INSERT INTO public.doctor_patient_permissions AS dp (
    patient_profile_id, doctor_profile_id, expires_at, revoked_at
  )
  VALUES (auth.uid(), token.profile_id, now() + make_interval(hours => lifetime_hours), NULL)
  ON CONFLICT (patient_profile_id, doctor_profile_id) DO UPDATE SET
    expires_at = EXCLUDED.expires_at,
    revoked_at = NULL
  RETURNING dp.* INTO result;

  INSERT INTO public.notifications(recipient_profile_id, type, title, body, link)
  VALUES (token.profile_id, 'patient_access_granted', 'Patient access granted',
    'A patient granted you time-limited access to their shared medical records.', '/doctor/patients');
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_doctor_access(permission_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.doctor_patient_permissions
  SET revoked_at = now()
  WHERE id = permission_id
    AND patient_profile_id = auth.uid()
    AND revoked_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permission not found or already revoked'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_doctor_permissions()
RETURNS TABLE(
  id uuid,
  doctor_profile_id uuid,
  doctor_name text,
  expires_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dp.id, dp.doctor_profile_id, p.full_name, dp.expires_at, dp.revoked_at
  FROM public.doctor_patient_permissions dp
  JOIN public.profiles p ON p.id = dp.doctor_profile_id
  WHERE dp.patient_profile_id = auth.uid()
  ORDER BY dp.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_doctor_patient_summary(patient_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.doctor_has_patient_access(patient_id) THEN
    RAISE EXCEPTION 'Patient consent is required';
  END IF;
  SELECT jsonb_build_object(
    'profile', jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'dob', p.dob,
      'phone', p.phone, 'blood_group', hp.blood_group
    ),
    'allergies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', a.name, 'reaction', a.reaction, 'severity', a.severity))
      FROM public.allergies a WHERE a.owner_profile_id = p.id
    ), '[]'::jsonb),
    'medications', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', m.name, 'dosage', m.dosage, 'frequency', m.frequency))
      FROM public.medications m WHERE m.owner_profile_id = p.id AND m.active
    ), '[]'::jsonb),
    'conditions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', c.name, 'status', c.status, 'notes', c.notes))
      FROM public.conditions c WHERE c.owner_profile_id = p.id
    ), '[]'::jsonb)
  ) INTO result
  FROM public.profiles p
  LEFT JOIN public.health_profile hp ON hp.profile_id = p.id
  WHERE p.id = patient_id;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_doctor_patients()
RETURNS TABLE(patient_profile_id uuid, full_name text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dp.patient_profile_id, p.full_name, dp.expires_at
  FROM public.doctor_patient_permissions dp
  JOIN public.profiles p ON p.id = dp.patient_profile_id
  WHERE dp.doctor_profile_id = auth.uid()
    AND dp.revoked_at IS NULL
    AND dp.expires_at > now()
  ORDER BY p.full_name;
$$;

CREATE OR REPLACE FUNCTION public.create_doctor_record(
  patient_id uuid,
  category public.record_category,
  title text,
  description text,
  record_date date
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
  IF auth.uid() IS NULL OR NOT public.doctor_has_patient_access(patient_id) THEN
    RAISE EXCEPTION 'Active patient consent is required';
  END IF;

  SELECT full_name INTO doctor_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.medical_records (
    owner_profile_id, category, title, description, provider_name,
    record_date, uploaded_by, verification_status
  )
  VALUES (
    patient_id, create_doctor_record.category, trim(create_doctor_record.title),
    NULLIF(trim(create_doctor_record.description), ''), doctor_name,
    create_doctor_record.record_date, auth.uid(), 'self_uploaded'
  )
  RETURNING * INTO result;
  RETURN result;
END;
$$;

CREATE POLICY profiles_consented_doctor_read
  ON public.profiles FOR SELECT
  USING (public.doctor_has_patient_access(id));

CREATE POLICY health_profile_consented_doctor_read
  ON public.health_profile FOR SELECT
  USING (profile_id IS NOT NULL AND public.doctor_has_patient_access(profile_id));

CREATE POLICY medical_records_consented_doctor_read
  ON public.medical_records FOR SELECT
  USING (public.doctor_can_view_record(id));

CREATE POLICY allergies_consented_doctor_read
  ON public.allergies FOR SELECT
  USING (public.doctor_has_patient_access(owner_profile_id));

CREATE POLICY medications_consented_doctor_read
  ON public.medications FOR SELECT
  USING (public.doctor_has_patient_access(owner_profile_id));

CREATE POLICY conditions_consented_doctor_read
  ON public.conditions FOR SELECT
  USING (public.doctor_has_patient_access(owner_profile_id));

CREATE OR REPLACE FUNCTION public.hospital_can_view_record(record_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.medical_records r
    JOIN public.access_permissions p
      ON p.patient_profile_id = r.owner_profile_id
     AND p.status = 'active'
     AND now() BETWEEN p.starts_at AND p.expires_at
     AND (p.record_ids IS NULL OR r.id = ANY(p.record_ids))
     AND r.category = ANY(p.categories)
    JOIN public.hospital_staff hs
      ON hs.hospital_id = p.hospital_id
     AND hs.profile_id = auth.uid()
     AND hs.is_active
     AND hs.can_view_records
    JOIN public.hospitals h ON h.id = hs.hospital_id AND h.status = 'verified'
    WHERE r.id = $1 AND r.deleted_at IS NULL
  ) OR public.doctor_can_view_record($1);
$$;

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
  owner_id uuid;
  actor_hospital_id uuid;
BEGIN
  IF auth.uid() IS NULL OR action IS DISTINCT FROM 'record_viewed' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT owner_profile_id INTO owner_id
  FROM public.medical_records WHERE id = record_id AND deleted_at IS NULL;
  IF owner_id IS DISTINCT FROM patient THEN RAISE EXCEPTION 'Record not found'; END IF;

  IF auth.uid() <> owner_id AND NOT public.hospital_can_view_record(record_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT p.hospital_id INTO actor_hospital_id
  FROM public.access_permissions p
  JOIN public.hospital_staff hs ON hs.hospital_id = p.hospital_id
  WHERE p.patient_profile_id = patient
    AND p.status = 'active'
    AND p.expires_at > now()
    AND hs.profile_id = auth.uid()
    AND hs.is_active
  LIMIT 1;

  INSERT INTO public.access_logs(actor_profile_id, hospital_id, patient_profile_id, record_id, action)
  VALUES (auth.uid(), actor_hospital_id, patient, record_id, action);
END;
$$;

REVOKE ALL ON FUNCTION public.register_doctor(text, integer, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_doctor_profile(text, text, text, integer, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_share_token(text, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_share_token(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grant_doctor_access(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_doctor_access(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_doctor_permissions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_doctor_patient_summary(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_doctor_patients() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_doctor_record(uuid, public.record_category, text, text, date) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_doctor(text, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_doctor_profile(text, text, text, integer, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_share_token(text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_share_token(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grant_doctor_access(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_doctor_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_doctor_permissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_doctor_patient_summary(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_doctor_patients() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_doctor_record(uuid, public.record_category, text, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.doctor_has_patient_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.doctor_can_view_record(uuid) TO authenticated;
