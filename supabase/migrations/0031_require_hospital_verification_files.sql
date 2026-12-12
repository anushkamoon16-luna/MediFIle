CREATE OR REPLACE FUNCTION public.validate_hospital_verification_documents()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF NEW.decision IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit verification documents';
  END IF;
  IF coalesce(cardinality(NEW.document_paths), 0) < 1
    OR cardinality(NEW.document_paths) > 5
    OR EXISTS (
      SELECT 1
      FROM unnest(NEW.document_paths) AS paths(path)
      WHERE paths.path IS NULL
        OR paths.path !~ ('^' || actor::text || '/[A-Za-z0-9._-]+$')
        OR NOT EXISTS (
          SELECT 1
          FROM storage.objects AS object
          WHERE object.bucket_id = 'hospital-verification'
            AND object.name = paths.path
            AND object.owner = actor
        )
    ) THEN
    RAISE EXCEPTION 'Upload between one and five owned hospital verification documents';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_hospital_verification_documents()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hospital_verifications_require_documents
ON public.hospital_verifications;
CREATE TRIGGER hospital_verifications_require_documents
BEFORE INSERT ON public.hospital_verifications
FOR EACH ROW EXECUTE FUNCTION public.validate_hospital_verification_documents();
