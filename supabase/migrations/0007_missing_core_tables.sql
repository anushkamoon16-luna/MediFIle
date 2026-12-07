create type identity_verification_status as enum ('unverified', 'pending_review', 'verified');
create type verification_status as enum ('self_uploaded', 'hospital_verified', 'disputed');

alter table public.health_profile
  add column if not exists height_cm numeric,
  add column if not exists weight_kg numeric;

create unique index if not exists health_profile_profile_unique
  on public.health_profile(profile_id)
  where profile_id is not null;

create table if not exists public.username_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  old_username text,
  new_username text not null,
  status request_resolution_status not null default 'pending',
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  method text not null,
  document_path text,
  status identity_verification_status not null default 'pending_review',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hospital_verifications (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  document_paths text[] not null default '{}',
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  decision text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.record_disputes (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.medical_records(id) on delete cascade,
  raised_by uuid not null references public.profiles(id),
  reason text not null,
  status text not null default 'pending',
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.medical_records(id) on delete cascade,
  hospital_id uuid references public.hospitals(id),
  prescribed_by_staff_id uuid references public.profiles(id),
  items jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id),
  event_type text not null,
  title text not null,
  ref_table text,
  ref_id uuid,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.platform_admins (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.medical_records
  add column if not exists uploaded_by_hospital_id uuid references public.hospitals(id),
  add column if not exists uploaded_by_staff_id uuid references public.profiles(id);

create trigger username_change_requests_updated_at before update on public.username_change_requests for each row execute function public.set_updated_at();
create trigger identity_verifications_updated_at before update on public.identity_verifications for each row execute function public.set_updated_at();
create trigger hospital_verifications_updated_at before update on public.hospital_verifications for each row execute function public.set_updated_at();
create trigger record_disputes_updated_at before update on public.record_disputes for each row execute function public.set_updated_at();
create trigger prescriptions_updated_at before update on public.prescriptions for each row execute function public.set_updated_at();

alter table public.username_change_requests enable row level security;
alter table public.identity_verifications enable row level security;
alter table public.hospital_verifications enable row level security;
alter table public.record_disputes enable row level security;
alter table public.prescriptions enable row level security;
alter table public.timeline_events enable row level security;
alter table public.platform_admins enable row level security;

create policy username_change_owner on public.username_change_requests for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy identity_owner on public.identity_verifications for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy hospital_verification_admin on public.hospital_verifications for all using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy record_dispute_owner on public.record_disputes for all using (raised_by = auth.uid()) with check (raised_by = auth.uid());
create policy prescriptions_owner on public.prescriptions for select using (exists (select 1 from public.medical_records r where r.id = record_id and r.owner_profile_id = auth.uid()));
create policy timeline_owner on public.timeline_events for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy platform_admin_read on public.platform_admins for select using (profile_id = auth.uid());
