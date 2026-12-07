create unique index if not exists symptoms_owner_recorded_at_unique
  on public.symptoms(owner_profile_id, recorded_at);

create or replace function public.block_access_log_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'access_logs are append-only';
end;
$$;

create trigger access_logs_block_update
before update on public.access_logs
for each row execute function public.block_access_log_mutation();

create trigger access_logs_block_delete
before delete on public.access_logs
for each row execute function public.block_access_log_mutation();

revoke update(role, identity_status, aadhaar_last4) on table public.profiles from authenticated, anon;
revoke update(verification_status) on table public.medical_records from authenticated, anon;
revoke insert, update, delete on table public.access_logs from authenticated, anon;

