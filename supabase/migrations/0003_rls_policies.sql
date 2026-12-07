alter table public.profiles enable row level security;
alter table public.usernames enable row level security;
alter table public.family_members enable row level security;
alter table public.health_profile enable row level security;
alter table public.medical_records enable row level security;
alter table public.medical_history enable row level security;
alter table public.appointments enable row level security;
alter table public.medications enable row level security;
alter table public.allergies enable row level security;
alter table public.conditions enable row level security;
alter table public.symptoms enable row level security;
alter table public.hospitals enable row level security;
alter table public.hospital_staff enable row level security;
alter table public.access_requests enable row level security;
alter table public.access_permissions enable row level security;
alter table public.access_logs enable row level security;
alter table public.notifications enable row level security;

create policy profiles_own on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_read on public.profiles for select using (public.is_platform_admin());

create policy usernames_own on public.usernames for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy usernames_admin_read on public.usernames for select using (public.is_platform_admin());

create policy family_owner on public.family_members for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());
create policy health_owner on public.health_profile for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy records_owner on public.medical_records for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy records_hospital_view on public.medical_records for select using (public.hospital_can_view_record(id));

create policy history_owner on public.medical_history for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy appointments_owner on public.appointments for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy medications_owner on public.medications for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy allergies_owner on public.allergies for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy conditions_owner on public.conditions for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());
create policy symptoms_owner on public.symptoms for all using (owner_profile_id = auth.uid()) with check (owner_profile_id = auth.uid());

create policy hospitals_verified_read on public.hospitals for select using (status = 'verified');
create policy hospitals_platform_all on public.hospitals for all using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy staff_same_hospital on public.hospital_staff for select using (hospital_id in (select public.current_staff_hospital_ids()));
create policy staff_admin_write on public.hospital_staff for all using (
  exists (
    select 1 from public.hospital_staff admin_staff
    join public.hospitals h on h.id = admin_staff.hospital_id
    where admin_staff.profile_id = auth.uid()
      and admin_staff.hospital_id = hospital_staff.hospital_id
      and admin_staff.is_active
      and admin_staff.staff_role = 'hospital_admin'
      and h.status = 'verified'
  )
) with check (
  exists (
    select 1 from public.hospital_staff admin_staff
    join public.hospitals h on h.id = admin_staff.hospital_id
    where admin_staff.profile_id = auth.uid()
      and admin_staff.hospital_id = hospital_staff.hospital_id
      and admin_staff.is_active
      and admin_staff.staff_role = 'hospital_admin'
      and h.status = 'verified'
  )
);

create policy access_requests_patient on public.access_requests for select using (patient_profile_id = auth.uid());
create policy access_requests_hospital on public.access_requests for all using (hospital_id in (select public.current_staff_hospital_ids()));

create policy permissions_patient on public.access_permissions for select using (patient_profile_id = auth.uid());
create policy permissions_hospital on public.access_permissions for select using (hospital_id in (select public.current_staff_hospital_ids()));

create policy logs_owner on public.access_logs for select using (actor_profile_id = auth.uid() or patient_profile_id = auth.uid());
create policy logs_hospital on public.access_logs for select using (hospital_id in (select public.current_staff_hospital_ids()));

create policy notifications_owner on public.notifications for all using (recipient_profile_id = auth.uid()) with check (recipient_profile_id = auth.uid());
