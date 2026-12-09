ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS health_status text,
  ADD COLUMN IF NOT EXISTS allergies_summary text,
  ADD COLUMN IF NOT EXISTS medications_summary text,
  ADD COLUMN IF NOT EXISTS conditions_summary text;

ALTER TYPE public.history_type ADD VALUE IF NOT EXISTS 'symptom';
ALTER TYPE public.history_type ADD VALUE IF NOT EXISTS 'visit';
ALTER TYPE public.history_type ADD VALUE IF NOT EXISTS 'other';

CREATE TABLE IF NOT EXISTS public.symptom_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recorded_at date NOT NULL,
  symptom text NOT NULL,
  severity text NOT NULL,
  activity text,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  water_ml integer CHECK (water_ml IS NULL OR water_ml >= 0),
  notes text,
  file_path text,
  file_name text,
  mime_type text,
  size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS symptom_entries_owner_date_idx
  ON public.symptom_entries(owner_profile_id, recorded_at DESC);

CREATE TRIGGER symptom_entries_updated_at
BEFORE UPDATE ON public.symptom_entries
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.symptom_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY symptom_entries_owner
  ON public.symptom_entries FOR ALL
  USING (owner_profile_id = auth.uid())
  WITH CHECK (owner_profile_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.hospital_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  name text NOT NULL,
  bed_count integer NOT NULL DEFAULT 0 CHECK (bed_count >= 0),
  occupied_beds integer NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0 AND occupied_beds <= bed_count),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, name)
);

CREATE TRIGGER hospital_departments_updated_at
BEFORE UPDATE ON public.hospital_departments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.hospital_departments ENABLE ROW LEVEL SECURITY;
CREATE POLICY hospital_departments_member_read
  ON public.hospital_departments FOR SELECT
  USING (hospital_id IN (SELECT public.current_staff_hospital_ids()));
CREATE POLICY hospital_departments_admin_write
  ON public.hospital_departments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_departments.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role IN ('hospital_admin', 'manager')
        AND hs.is_active
        AND h.status = 'verified'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.hospital_staff hs
      JOIN public.hospitals h ON h.id = hs.hospital_id
      WHERE hs.hospital_id = hospital_departments.hospital_id
        AND hs.profile_id = auth.uid()
        AND hs.staff_role IN ('hospital_admin', 'manager')
        AND hs.is_active
        AND h.status = 'verified'
    )
  );

CREATE OR REPLACE FUNCTION public.create_hospital_admission(
  target_hospital uuid,
  patient_name text,
  department text,
  room text,
  expected_discharge_date date DEFAULT NULL
)
RETURNS public.hospital_admissions
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_department public.hospital_departments;
  result public.hospital_admissions;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = target_hospital
      AND hs.profile_id = auth.uid()
      AND hs.staff_role IN ('hospital_admin', 'manager', 'receptionist')
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Not authorized to create hospital admissions';
  END IF;
  IF length(trim(patient_name)) = 0 OR length(trim(department)) = 0 THEN
    RAISE EXCEPTION 'Patient name and department are required';
  END IF;

  SELECT * INTO selected_department
  FROM public.hospital_departments hd
  WHERE hd.hospital_id = target_hospital AND hd.name = trim(department)
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Department not found'; END IF;
  IF selected_department.occupied_beds >= selected_department.bed_count THEN
    RAISE EXCEPTION 'Department has no available beds';
  END IF;

  UPDATE public.hospital_departments
  SET occupied_beds = occupied_beds + 1
  WHERE id = selected_department.id;

  INSERT INTO public.hospital_admissions(
    hospital_id, patient_name, department, room,
    expected_discharge_date, created_by
  )
  VALUES (
    target_hospital, trim(patient_name), trim(department),
    COALESCE(NULLIF(trim(room), ''), trim(department)),
    expected_discharge_date, auth.uid()
  )
  RETURNING * INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_hospital_admission_status(
  admission uuid,
  target_status text,
  target_room text DEFAULT NULL
)
RETURNS public.hospital_admissions
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_admission public.hospital_admissions;
  selected_department public.hospital_departments;
  result public.hospital_admissions;
BEGIN
  IF auth.uid() IS NULL OR target_status NOT IN ('Admitted', 'Outpatient', 'Discharged', 'Scheduled') THEN
    RAISE EXCEPTION 'Invalid admission status';
  END IF;

  SELECT * INTO current_admission
  FROM public.hospital_admissions ha
  WHERE ha.id = set_hospital_admission_status.admission
  FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.hospital_staff hs
    JOIN public.hospitals h ON h.id = hs.hospital_id
    WHERE hs.hospital_id = current_admission.hospital_id
      AND hs.profile_id = auth.uid()
      AND hs.staff_role IN ('hospital_admin', 'manager', 'receptionist')
      AND hs.is_active
      AND h.status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Admission not found or access denied';
  END IF;

  IF current_admission.status = 'Admitted' AND target_status <> 'Admitted' THEN
    UPDATE public.hospital_departments
    SET occupied_beds = greatest(0, occupied_beds - 1)
    WHERE hospital_id = current_admission.hospital_id
      AND name = current_admission.department;
  ELSIF current_admission.status <> 'Admitted' AND target_status = 'Admitted' THEN
    SELECT * INTO selected_department
    FROM public.hospital_departments hd
    WHERE hd.hospital_id = current_admission.hospital_id
      AND hd.name = current_admission.department
    FOR UPDATE;
    IF NOT FOUND OR selected_department.occupied_beds >= selected_department.bed_count THEN
      RAISE EXCEPTION 'Department has no available beds';
    END IF;
    UPDATE public.hospital_departments
    SET occupied_beds = occupied_beds + 1
    WHERE id = selected_department.id;
  END IF;

  UPDATE public.hospital_admissions
  SET status = target_status,
      room = COALESCE(NULLIF(trim(target_room), ''), room)
  WHERE id = current_admission.id
  RETURNING * INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_hospital_admission(uuid, text, text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_hospital_admission(uuid, text, text, text, date) TO authenticated;
REVOKE ALL ON FUNCTION public.set_hospital_admission_status(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_hospital_admission_status(uuid, text, text) TO authenticated;
