create extension if not exists "pgcrypto";
create extension if not exists citext;

create type app_role as enum ('patient', 'hospital_staff', 'platform_admin');
create type gender as enum ('male', 'female', 'other', 'prefer_not_to_say');
create type record_category as enum ('blood_test', 'prescription', 'xray', 'mri', 'ct_scan', 'ultrasound', 'discharge_summary', 'vaccination', 'medical_certificate', 'other');
create type request_status as enum ('pending', 'approved', 'rejected', 'cancelled', 'expired');
create type permission_status as enum ('active', 'revoked', 'expired');
create type identity_status as enum ('unverified', 'pending_review', 'verified');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  dob date,
  gender gender,
  phone text,
  email text,
  role app_role not null default 'patient',
  identity_status identity_status not null default 'unverified',
  aadhaar_last4 char(4),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aadhaar_last4_digits check (aadhaar_last4 is null or aadhaar_last4 ~ '^\d{4}$')
);

create table public.usernames (
  id uuid primary key default gen_random_uuid(),
  username citext unique not null,
  profile_id uuid unique not null references public.profiles(id) on delete cascade,
  changed_at timestamptz,
  change_count integer not null default 0,
  constraint username_format check (username::text ~ '^[a-z0-9_.]{3,30}$')
);

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null,
  dob date not null,
  gender gender,
  relationship text not null,
  is_minor boolean not null default false,
  own_profile_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.health_profile (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id) on delete cascade,
  blood_group text,
  emergency_contact_name text,
  emergency_contact_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(profile_id, family_member_id) = 1)
);

create table public.medical_records (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id),
  category record_category not null,
  title text not null,
  description text,
  file_path text,
  mime_type text,
  size_bytes bigint,
  sha256 text,
  record_date date not null,
  uploaded_by uuid references public.profiles(id),
  verification_status text not null default 'self_uploaded',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  requested_by_staff_id uuid not null,
  patient_profile_id uuid not null references public.profiles(id),
  family_member_id uuid references public.family_members(id),
  purpose text not null,
  categories record_category[] not null default '{}',
  requested_duration_hours integer not null check (requested_duration_hours > 0),
  status request_status not null default 'pending',
  responded_at timestamptz,
  is_emergency boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.access_permissions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.access_requests(id) on delete cascade,
  hospital_id uuid not null,
  patient_profile_id uuid not null references public.profiles(id),
  family_member_id uuid references public.family_members(id),
  categories record_category[] not null default '{}',
  record_ids uuid[],
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status permission_status not null default 'active',
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.access_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles(id),
  hospital_id uuid,
  patient_profile_id uuid references public.profiles(id),
  record_id uuid references public.medical_records(id),
  action text not null,
  metadata jsonb not null default '{}',
  ip inet,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index usernames_username_idx on public.usernames (username);
create index medical_records_owner_category_created_idx on public.medical_records (owner_profile_id, category, created_at desc);
create index medical_records_owner_sha_idx on public.medical_records (owner_profile_id, sha256);
create index access_requests_patient_status_idx on public.access_requests (patient_profile_id, status);
create index access_logs_patient_created_idx on public.access_logs (patient_profile_id, created_at desc);
create index notifications_recipient_read_idx on public.notifications (recipient_profile_id, read_at);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger family_members_updated_at before update on public.family_members for each row execute function public.set_updated_at();
create trigger health_profile_updated_at before update on public.health_profile for each row execute function public.set_updated_at();
create trigger medical_records_updated_at before update on public.medical_records for each row execute function public.set_updated_at();
create trigger access_requests_updated_at before update on public.access_requests for each row execute function public.set_updated_at();
create trigger access_permissions_updated_at before update on public.access_permissions for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

revoke update, delete on public.access_logs from public;
