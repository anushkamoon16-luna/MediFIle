DO $$
DECLARE
  legacy_constraint text;
BEGIN
  SELECT c.conname
  INTO legacy_constraint
  FROM pg_constraint c
  WHERE c.conrelid = 'public.doctor_patient_permissions'::regclass
    AND c.contype = 'u'
    AND pg_get_constraintdef(c.oid) = 'UNIQUE (patient_profile_id, doctor_profile_id)';

  IF legacy_constraint IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE public.doctor_patient_permissions DROP CONSTRAINT %I',
      legacy_constraint
    );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS doctor_patient_permissions_self_unique
  ON public.doctor_patient_permissions(patient_profile_id, doctor_profile_id)
  WHERE family_member_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS doctor_patient_permissions_family_unique
  ON public.doctor_patient_permissions(patient_profile_id, doctor_profile_id, family_member_id)
  WHERE family_member_id IS NOT NULL;
