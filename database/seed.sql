-- Demo data seed only. Run after auth users and profiles have been created.
-- Replace placeholder UUIDs with auth.user/profile UUIDs in a real environment.

insert into public.medications (owner_profile_id, name, dosage, frequency, times, quantity, active)
select id, 'Lisinopril', '10mg', 'Every day', array['08:00'], '1 tablet', true
from public.profiles
limit 1;
