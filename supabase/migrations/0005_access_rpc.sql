create or replace function public.create_access_request(
  patient uuid,
  purpose text,
  categories record_category[],
  hours integer,
  family_member_id uuid default null
)
returns public.access_requests language plpgsql security definer set search_path = public as $$
declare
  request_hospital uuid;
  result public.access_requests;
begin
  select hs.hospital_id into request_hospital
  from public.hospital_staff hs
  join public.hospitals h on h.id = hs.hospital_id
  where hs.profile_id = auth.uid()
    and hs.is_active
    and hs.can_request_access
    and h.status = 'verified'
  limit 1;

  if request_hospital is null then
    raise exception 'Not authorized to request patient access';
  end if;
  if hours < 1 or hours > 720 then
    raise exception 'Invalid access duration';
  end if;

  insert into public.access_requests(
    hospital_id, requested_by_staff_id, patient_profile_id,
    family_member_id, purpose, categories, requested_duration_hours
  ) values (
    request_hospital, auth.uid(), patient, family_member_id,
    purpose, coalesce(categories, '{}'), hours
  ) returning * into result;

  insert into public.notifications(recipient_profile_id, type, title, body, link)
  values (patient, 'access_request', 'Hospital access request', 'A hospital has requested access to your medical records.', '/app/shared-access');

  insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
  values (auth.uid(), request_hospital, patient, 'access_requested', jsonb_build_object('request_id', result.id));

  return result;
end;
$$;

create or replace function public.respond_access_request(
  request_id uuid,
  approve boolean,
  hours integer,
  categories record_category[] default null,
  record_ids uuid[] default null
)
returns public.access_requests language plpgsql security definer set search_path = public as $$
declare
  request public.access_requests;
  permission public.access_permissions;
begin
  select * into request
  from public.access_requests
  where id = request_id and patient_profile_id = auth.uid();

  if request.id is null then raise exception 'Access request not found'; end if;
  if request.status <> 'pending' then raise exception 'Access request already resolved'; end if;

  if approve then
    if hours < 1 or hours > 720 then raise exception 'Invalid access duration'; end if;

    insert into public.access_permissions(
      request_id, hospital_id, patient_profile_id, family_member_id,
      categories, record_ids, expires_at
    ) values (
      request.id, request.hospital_id, request.patient_profile_id, request.family_member_id,
      coalesce(categories, request.categories), record_ids, now() + make_interval(hours => hours)
    ) returning * into permission;

    update public.access_requests set status = 'approved', responded_at = now() where id = request.id;
    insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
    values (auth.uid(), request.hospital_id, auth.uid(), 'access_approved', jsonb_build_object('request_id', request.id, 'permission_id', permission.id));
  else
    update public.access_requests set status = 'rejected', responded_at = now() where id = request.id;
    insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
    values (auth.uid(), request.hospital_id, auth.uid(), 'access_rejected', jsonb_build_object('request_id', request.id));
  end if;

  select * into request from public.access_requests where id = request_id;
  return request;
end;
$$;

create or replace function public.expire_access_permissions()
returns integer language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  update public.access_permissions set status = 'expired'
  where status = 'active' and expires_at <= now();
  get diagnostics changed = row_count;
  return changed;
end;
$$;
