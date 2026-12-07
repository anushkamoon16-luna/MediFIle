create type hospital_status as enum ('pending', 'verified', 'rejected', 'suspended');
create type staff_role as enum ('hospital_admin', 'doctor', 'nurse', 'lab_technician', 'records_officer');
create type history_type as enum ('illness', 'condition', 'allergy', 'surgery', 'medication', 'family_history');
create type request_resolution_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create unique index health_profile_profile_unique
  on public.health_profile(profile_id)
  where profile_id is not null;

create table public.username_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  old_username text,
  new_username text not null,
  status request_resolution_status not null default 'pending',
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  registration_number text unique not null,
  address text,
  phone text,
  email text,
  status hospital_status not null default 'pending',
  verified_at timestamptz,
  verified_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.hospital_staff (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  staff_role staff_role not null,
  is_active boolean not null default true,
  can_request_access boolean not null default false,
  can_upload_records boolean not null default false,
  can_view_records boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, profile_id)
);

create table public.medical_history (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id) on delete cascade,
  type history_type not null,
  title text not null,
  details text,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id),
  hospital_name text,
  doctor_name text,
  scheduled_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  family_member_id uuid references public.family_members(id),
  name text not null,
  dosage text,
  frequency text,
  times text[] not null default '{}',
  quantity text,
  start_date date,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.allergies (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  reaction text,
  severity text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conditions (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  diagnosed date,
  status text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.symptoms (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  recorded_at date not null,
  mood text,
  symptom text,
  severity text,
  weight_kg numeric,
  sleep_hours numeric,
  water_ml integer,
  activity text,
  genital_health text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.access_requests add constraint access_requests_hospital_fk foreign key (hospital_id) references public.hospitals(id);
alter table public.access_permissions add constraint access_permissions_hospital_fk foreign key (hospital_id) references public.hospitals(id);

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'platform_admin');
$$;

create or replace function public.current_staff_hospital_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select hs.hospital_id
  from public.hospital_staff hs
  join public.hospitals h on h.id = hs.hospital_id
  where hs.profile_id = auth.uid() and hs.is_active and h.status = 'verified';
$$;

create or replace function public.has_staff_permission(hospital_id uuid, perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hospital_staff hs
    join public.hospitals h on h.id = hs.hospital_id
    where hs.profile_id = auth.uid() and hs.hospital_id = $1 and hs.is_active
      and h.status = 'verified'
      and (perm = 'request' and hs.can_request_access
        or perm = 'upload' and hs.can_upload_records
        or perm = 'view' and hs.can_view_records)
  );
$$;

create or replace function public.hospital_can_view_record(record_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.medical_records r
    join public.access_permissions p on p.patient_profile_id = r.owner_profile_id
      and p.status = 'active'
      and now() between p.starts_at and p.expires_at
      and (p.record_ids is null or r.id = any(p.record_ids))
      and r.category = any(p.categories)
    join public.hospital_staff hs on hs.hospital_id = p.hospital_id
      and hs.profile_id = auth.uid() and hs.is_active and hs.can_view_records
    join public.hospitals h on h.id = hs.hospital_id and h.status = 'verified'
    where r.id = $1
  );
$$;

create or replace function public.check_username_available(candidate text)
returns boolean language sql stable security definer set search_path = public as $$
  select candidate ~ '^[a-z0-9_.]{3,30}$'
    and not exists (select 1 from public.usernames where username = lower(candidate));
$$;

create or replace function public.claim_username(candidate text)
returns public.usernames language plpgsql security definer set search_path = public as $$
declare result public.usernames;
begin
  if not public.check_username_available(candidate) then raise exception 'Username is unavailable'; end if;
  insert into public.usernames(username, profile_id) values (lower(candidate), auth.uid()) returning * into result;
  return result;
end;
$$;

create or replace function public.revoke_access(permission_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.access_permissions set status = 'revoked', revoked_at = now()
  where id = permission_id and patient_profile_id = auth.uid();
  if not found then raise exception 'Permission not found or not owned'; end if;
  insert into public.access_logs(actor_profile_id, patient_profile_id, action, metadata)
  values (auth.uid(), auth.uid(), 'access_revoked', jsonb_build_object('permission_id', permission_id));
end;
$$;

create trigger hospitals_updated_at before update on public.hospitals for each row execute function public.set_updated_at();
create trigger hospital_staff_updated_at before update on public.hospital_staff for each row execute function public.set_updated_at();
create trigger medical_history_updated_at before update on public.medical_history for each row execute function public.set_updated_at();
create trigger appointments_updated_at before update on public.appointments for each row execute function public.set_updated_at();
create trigger medications_updated_at before update on public.medications for each row execute function public.set_updated_at();
create trigger allergies_updated_at before update on public.allergies for each row execute function public.set_updated_at();
create trigger conditions_updated_at before update on public.conditions for each row execute function public.set_updated_at();
create trigger symptoms_updated_at before update on public.symptoms for each row execute function public.set_updated_at();
