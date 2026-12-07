create or replace function public.search_patient(search_username text)
returns table(profile_id uuid, masked_name text, username text, birth_year integer, gender gender)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1
    from public.hospital_staff hs
    join public.hospitals h on h.id = hs.hospital_id
    where hs.profile_id = auth.uid()
      and hs.is_active
      and hs.can_request_access
      and h.status = 'verified'
  ) then
    raise exception 'Not authorized to search patients';
  end if;

  insert into public.access_logs(actor_profile_id, action, metadata)
  values (auth.uid(), 'patient_search', jsonb_build_object('username', lower(search_username)));

  return query
  select p.id,
         split_part(p.full_name, ' ', 1) || ' ' || left(coalesce(split_part(p.full_name, ' ', 2), ''), 1) || '.',
         u.username::text,
         extract(year from p.dob)::integer,
         p.gender
  from public.usernames u
  join public.profiles p on p.id = u.profile_id
  where u.username = lower(search_username);
end;
$$;

create or replace function public.request_username_change(new_username text, reason text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  current_username text;
  request_id uuid;
begin
  if not public.check_username_available(new_username) then
    raise exception 'Username is unavailable';
  end if;

  select u.username::text into current_username
  from public.usernames u
  where u.profile_id = auth.uid();

  if current_username is not null and exists (
    select 1 from public.usernames u
    where u.profile_id = auth.uid()
      and u.changed_at is not null
      and u.changed_at > now() - interval '30 days'
  ) then
    raise exception 'Username change cooldown is active';
  end if;

  insert into public.username_change_requests(profile_id, old_username, new_username, status, reason)
  values (auth.uid(), current_username, lower(new_username), 'pending', reason)
  returning id into request_id;

  return request_id;
end;
$$;

create or replace function public.save_profile(
  full_name text,
  dob date default null,
  gender gender default null,
  phone text default null,
  email text default null,
  blood_group text default null,
  height_cm numeric default null,
  weight_kg numeric default null
)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare
  result public.profiles;
begin
  update public.profiles
  set full_name = nullif(save_profile.full_name, ''), dob = save_profile.dob,
      gender = save_profile.gender, phone = save_profile.phone, email = save_profile.email
  where id = auth.uid()
  returning * into result;

  insert into public.health_profile(profile_id, blood_group, height_cm, weight_kg)
  values (auth.uid(), blood_group, height_cm, weight_kg)
  on conflict (profile_id) do update
  set blood_group = excluded.blood_group,
      height_cm = excluded.height_cm,
      weight_kg = excluded.weight_kg;

  return result;
end;
$$;

create or replace function public.save_symptom(
  recorded_at date,
  mood text default null,
  symptom text default null,
  severity text default null,
  weight_kg numeric default null,
  sleep_hours numeric default null,
  water_ml integer default null,
  activity text default null,
  genital_health text default null,
  notes text default null
)
returns public.symptoms language plpgsql security definer set search_path = public as $$
declare
  result public.symptoms;
begin
  insert into public.symptoms(
    owner_profile_id, recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  ) values (
    auth.uid(), recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  )
  on conflict (owner_profile_id, recorded_at) do update
  set mood = excluded.mood,
      symptom = excluded.symptom,
      severity = excluded.severity,
      weight_kg = excluded.weight_kg,
      sleep_hours = excluded.sleep_hours,
      water_ml = excluded.water_ml,
      activity = excluded.activity,
      genital_health = excluded.genital_health,
      notes = excluded.notes
  returning * into result;

  return result;
end;
$$;

create or replace function public.expire_access_permissions()
returns integer language plpgsql security definer set search_path = public as $$
declare
  changed integer;
begin
  update public.access_permissions
  set status = 'expired'
  where status = 'active' and expires_at <= now();

  get diagnostics changed = row_count;
  return changed;
end;
$$;
