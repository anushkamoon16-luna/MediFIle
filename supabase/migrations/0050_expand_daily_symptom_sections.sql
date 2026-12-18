ALTER TABLE public.symptoms
  ADD COLUMN IF NOT EXISTS body_temperature_c numeric,
  ADD COLUMN IF NOT EXISTS digestive_symptoms text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS other_activities text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.save_daily_symptom_v2(
  p_recorded_at date,
  p_mood text DEFAULT NULL,
  p_symptom text DEFAULT NULL,
  p_weight_kg numeric DEFAULT NULL,
  p_sleep_hours numeric DEFAULT NULL,
  p_water_ml integer DEFAULT NULL,
  p_activity text DEFAULT NULL,
  p_genital_health text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_body_temperature_c numeric DEFAULT NULL,
  p_digestive_symptoms text[] DEFAULT '{}',
  p_other_activities text[] DEFAULT '{}'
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
    owner_profile_id, recorded_at, mood, symptom,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes,
    body_temperature_c, digestive_symptoms, other_activities
  )
  VALUES (
    auth.uid(), p_recorded_at, p_mood, p_symptom,
    p_weight_kg, p_sleep_hours, p_water_ml, p_activity, p_genital_health, p_notes,
    p_body_temperature_c, coalesce(p_digestive_symptoms, '{}'), coalesce(p_other_activities, '{}')
  )
  ON CONFLICT (owner_profile_id, recorded_at)
  DO UPDATE SET
    mood = EXCLUDED.mood,
    symptom = EXCLUDED.symptom,
    weight_kg = EXCLUDED.weight_kg,
    sleep_hours = EXCLUDED.sleep_hours,
    water_ml = EXCLUDED.water_ml,
    activity = EXCLUDED.activity,
    genital_health = EXCLUDED.genital_health,
    notes = EXCLUDED.notes,
    body_temperature_c = EXCLUDED.body_temperature_c,
    digestive_symptoms = EXCLUDED.digestive_symptoms,
    other_activities = EXCLUDED.other_activities
  RETURNING s.* INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_daily_symptom_v2(
  date, text, text, numeric, numeric, integer, text, text, text, numeric, text[], text[]
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_daily_symptom_v2(
  date, text, text, numeric, numeric, integer, text, text, text, numeric, text[], text[]
) TO authenticated;
