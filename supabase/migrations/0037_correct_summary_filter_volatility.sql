CREATE OR REPLACE FUNCTION public.filter_clinical_summary_for_access(
  clinical_summary jsonb,
  allowed_categories public.record_category[],
  has_unscoped_permission boolean
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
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
