-- Task 02/03: extend existing role and verification support for hospital authentication.
-- Risk: enum values can be referenced by existing role data. Rejected-verification
-- data becomes readable only to active hospital admins/managers of that hospital.
-- Rollback: drop the verification policy and stop using new enum values. PostgreSQL
-- enum values should not be removed unless a dedicated rollback migration is run.

alter type public.app_role add value if not exists 'doctor';
alter type public.staff_role add value if not exists 'manager';
alter type public.staff_role add value if not exists 'receptionist';
alter type public.staff_role add value if not exists 'paramedical';

drop policy if exists hospital_verification_staff_read on public.hospital_verifications;
create policy hospital_verification_staff_read
  on public.hospital_verifications
  for select
  using (
    exists (
      select 1
      from public.hospital_staff staff
      where staff.hospital_id = hospital_verifications.hospital_id
        and staff.profile_id = auth.uid()
        and staff.is_active
        and staff.staff_role in ('hospital_admin', 'manager')
    )
  );
