CREATE OR REPLACE FUNCTION public.save_profile(
  full_name text,
  dob date DEFAULT NULL,
  gender public.gender DEFAULT NULL,
  phone text DEFAULT NULL,
  email text DEFAULT NULL,
  blood_group text DEFAULT NULL,
  height_cm numeric DEFAULT NULL,
  weight_kg numeric DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  result public.profiles;
BEGIN
  UPDATE public.profiles AS p
  SET
    full_name = NULLIF(save_profile.full_name, ''),
    dob = save_profile.dob,
    gender = save_profile.gender,
    phone = save_profile.phone,
    email = save_profile.email
  WHERE p.id = auth.uid()
  RETURNING p.* INTO result;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Authenticated profile not found';
  END IF;

  INSERT INTO public.health_profile AS hp
    (profile_id, blood_group, height_cm, weight_kg)
  VALUES
    (auth.uid(), save_profile.blood_group,
     save_profile.height_cm, save_profile.weight_kg)
  ON CONFLICT (profile_id) WHERE profile_id IS NOT NULL
  DO UPDATE SET
    blood_group = EXCLUDED.blood_group,
    height_cm = EXCLUDED.height_cm,
    weight_kg = EXCLUDED.weight_kg;

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_symptom(
  recorded_at date,
  mood text DEFAULT NULL,
  symptom text DEFAULT NULL,
  severity text DEFAULT NULL,
  weight_kg numeric DEFAULT NULL,
  sleep_hours numeric DEFAULT NULL,
  water_ml integer DEFAULT NULL,
  activity text DEFAULT NULL,
  genital_health text DEFAULT NULL,
  notes text DEFAULT NULL
)
RETURNS public.symptoms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  result public.symptoms;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.symptoms AS s (
    owner_profile_id, recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  )
  VALUES (
    auth.uid(), save_symptom.recorded_at, save_symptom.mood,
    save_symptom.symptom, save_symptom.severity,
    save_symptom.weight_kg, save_symptom.sleep_hours,
    save_symptom.water_ml, save_symptom.activity,
    save_symptom.genital_health, save_symptom.notes
  )
  ON CONFLICT (owner_profile_id, recorded_at)
  DO UPDATE SET
    mood = EXCLUDED.mood,
    symptom = EXCLUDED.symptom,
    severity = EXCLUDED.severity,
    weight_kg = EXCLUDED.weight_kg,
    sleep_hours = EXCLUDED.sleep_hours,
    water_ml = EXCLUDED.water_ml,
    activity = EXCLUDED.activity,
    genital_health = EXCLUDED.genital_health,
    notes = EXCLUDED.notes
  RETURNING s.* INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_profile(
  text, date, public.gender, text, text, text, numeric, numeric
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_profile(
  text, date, public.gender, text, text, text, numeric, numeric
) TO authenticated;

REVOKE ALL ON FUNCTION public.save_symptom(
  date, text, text, text, numeric, numeric, integer, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_symptom(
  date, text, text, text, numeric, numeric, integer, text, text, text
) TO authenticated;
