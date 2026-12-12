-- Smoke checks for a fresh MediFile database.
-- Run after db reset with: psql $DATABASE_URL -f supabase/tests/database_smoke.sql
BEGIN;

SELECT plan(15);

SELECT ok(to_regclass('public.profiles') is not null, 'profiles table exists');
SELECT ok(to_regclass('public.hospitals') is not null, 'hospitals table exists');
SELECT ok(to_regclass('public.medical_records') is not null, 'medical_records table exists');
SELECT ok(to_regclass('public.access_requests') is not null, 'access_requests table exists');
SELECT ok(to_regclass('public.access_permissions') is not null, 'access_permissions table exists');
SELECT ok(to_regclass('public.access_logs') is not null, 'access_logs table exists');
SELECT ok(to_regclass('public.symptoms') is not null, 'symptoms table exists');
SELECT ok(to_regclass('public.symptom_entries') is not null, 'symptom_entries table exists');
SELECT ok(to_regclass('public.hospital_departments') is not null, 'hospital_departments table exists');
SELECT ok(to_regclass('public.hospital_staff_invitations') is not null, 'hospital_staff_invitations table exists');
SELECT ok(
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'hospital_staff'
      and column_name = 'department'
  ),
  'hospital_staff department column exists'
);
SELECT ok(
  exists(select 1 from storage.buckets where id = 'medical-records' and public = false),
  'private medical-records bucket exists'
);
SELECT ok(
  exists(select 1 from storage.buckets where id = 'hospital-verification' and public = false),
  'private hospital-verification bucket exists'
);
SELECT ok(
  exists(select 1 from pg_trigger where tgname = 'access_logs_block_update')
  and exists(select 1 from pg_trigger where tgname = 'access_logs_block_delete'),
  'access logs are append-only'
);
SELECT ok(
  exists(select 1 from pg_indexes where schemaname = 'public' and indexname = 'symptoms_owner_recorded_at_unique'),
  'symptom daily unique index exists'
);

SELECT * FROM finish();
ROLLBACK;
