-- Smoke checks for a fresh MediFile database.
-- Run after db reset with: psql $DATABASE_URL -f supabase/tests/database_smoke.sql

select 'profiles' as table_name, to_regclass('public.profiles') is not null as exists
union all select 'hospitals', to_regclass('public.hospitals') is not null
union all select 'medical_records', to_regclass('public.medical_records') is not null
union all select 'access_requests', to_regclass('public.access_requests') is not null
union all select 'access_permissions', to_regclass('public.access_permissions') is not null
union all select 'access_logs', to_regclass('public.access_logs') is not null
union all select 'symptoms', to_regclass('public.symptoms') is not null;

select 'private_medical_records_bucket' as check_name,
       exists(select 1 from storage.buckets where id = 'medical-records' and public = false) as passed;

select 'private_hospital_verification_bucket' as check_name,
       exists(select 1 from storage.buckets where id = 'hospital-verification' and public = false) as passed;

select 'append_only_access_logs' as check_name,
       exists(select 1 from pg_trigger where tgname = 'access_logs_block_update')
       and exists(select 1 from pg_trigger where tgname = 'access_logs_block_delete') as passed;

select 'symptom_daily_unique_index' as check_name,
       exists(select 1 from pg_indexes where schemaname = 'public' and indexname = 'symptoms_owner_recorded_at_unique') as passed;
