-- Safe local seed: add data only where it does not require seeded auth users.
insert into public.hospitals (name, registration_number, address, phone, email, status)
values ('Demo General Hospital', 'DEMO-HOSPITAL-001', 'Demo address', '+91 00000 00000', 'demo@hospital.local', 'pending')
on conflict (registration_number) do nothing;
