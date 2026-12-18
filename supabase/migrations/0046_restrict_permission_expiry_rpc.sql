REVOKE ALL ON FUNCTION public.expire_access_permissions() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.expire_access_permissions() TO service_role;
