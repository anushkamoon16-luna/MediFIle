ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS days_of_week text[] NOT NULL
  DEFAULT ARRAY['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'medications_days_of_week_valid'
      AND conrelid = 'public.medications'::regclass
  ) THEN
    ALTER TABLE public.medications
      ADD CONSTRAINT medications_days_of_week_valid
      CHECK (
        cardinality(days_of_week) > 0
        AND array_position(days_of_week, NULL) IS NULL
        AND days_of_week <@ ARRAY['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']::text[]
      );
  END IF;
END
$$;
