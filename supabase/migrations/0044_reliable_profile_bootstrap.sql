CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
      'MediFile user'
    ),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.ensure_my_profile()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  result public.profiles;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.profiles (id, full_name, email)
  SELECT
    auth_user.id,
    COALESCE(
      NULLIF(BTRIM(auth_user.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(SPLIT_PART(COALESCE(auth_user.email, ''), '@', 1), ''),
      'MediFile user'
    ),
    auth_user.email
  FROM auth.users AS auth_user
  WHERE auth_user.id = current_user_id
  ON CONFLICT (id) DO NOTHING;

  SELECT profile.*
  INTO result
  FROM public.profiles AS profile
  WHERE profile.id = current_user_id;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Authenticated account could not be found';
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_my_profile() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.ensure_my_profile() TO authenticated;

NOTIFY pgrst, 'reload schema';
