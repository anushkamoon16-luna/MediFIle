BEGIN;

CREATE TEMP TABLE doctor_security_fixture (
  doctor_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  reviewer_id uuid NOT NULL,
  hospital_id uuid NOT NULL,
  appointment_id uuid NOT NULL
);
GRANT SELECT ON doctor_security_fixture TO authenticated;

INSERT INTO doctor_security_fixture
VALUES (
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid()
);

INSERT INTO auth.users(id, email)
SELECT doctor_id, 'doctor-security-' || doctor_id || '@example.invalid'
FROM doctor_security_fixture
UNION ALL
SELECT patient_id, 'patient-security-' || patient_id || '@example.invalid'
FROM doctor_security_fixture
UNION ALL
SELECT reviewer_id, 'reviewer-security-' || reviewer_id || '@example.invalid'
FROM doctor_security_fixture;

UPDATE public.profiles
SET role = 'hospital_staff'
WHERE id = (SELECT reviewer_id FROM doctor_security_fixture);

INSERT INTO public.hospitals(id, name, registration_number, status)
SELECT hospital_id, 'Doctor Review Fixture',
       'DOC-REVIEW-' || replace(hospital_id::text, '-', ''), 'verified'
FROM doctor_security_fixture;

INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role, is_active)
SELECT hospital_id, reviewer_id, 'hospital_admin', true
FROM doctor_security_fixture;

SELECT plan(23);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT doctor_id::text FROM doctor_security_fixture),
  true
);

SELECT throws_ok(
  $$UPDATE public.profiles SET role = 'doctor' WHERE id = auth.uid()$$,
  '42501',
  NULL,
  'authenticated users cannot change their profile role directly'
);

SELECT throws_ok(
  $$INSERT INTO public.profiles(id, full_name, email, role)
    VALUES (auth.uid(), 'Escalation Attempt', NULL, 'doctor')
    ON CONFLICT (id) DO NOTHING$$,
  '42501',
  NULL,
  'authenticated users cannot specify a privileged role during profile creation'
);

SELECT lives_ok(
  $$INSERT INTO public.profiles(id, full_name, email)
    VALUES (auth.uid(), 'Profile Bootstrap', NULL)
    ON CONFLICT (id) DO NOTHING$$,
  'profile bootstrap can still insert only safe profile fields'
);

SELECT lives_ok(
  $$SELECT public.register_doctor(
    'MBBS', 2, 'SECURITY-' || auth.uid()::text, 'General Medicine'
  )$$,
  'doctor registration creates a pending application'
);

RESET ROLE;

SELECT is(
  (SELECT p.role::text
   FROM public.profiles p
   JOIN doctor_security_fixture f ON f.doctor_id = p.id),
  'patient',
  'doctor registration does not promote the patient role'
);

INSERT INTO public.doctor_patient_permissions(
  patient_profile_id, doctor_profile_id, expires_at
)
SELECT patient_id, doctor_id, now() + interval '1 hour'
FROM doctor_security_fixture;

UPDATE public.profiles
SET role = 'doctor'
WHERE id = (SELECT doctor_id FROM doctor_security_fixture);
UPDATE public.doctor_profiles
SET verification_status = 'verified',
    verified_at = now(),
    verified_by = (SELECT reviewer_id FROM doctor_security_fixture)
WHERE profile_id = (SELECT doctor_id FROM doctor_security_fixture);
INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role, is_active)
SELECT hospital_id, doctor_id, 'doctor', true
FROM doctor_security_fixture;
INSERT INTO public.hospital_appointments(
  id, hospital_id, patient_name, concern, department,
  doctor_profile_id, doctor_name, scheduled_date, scheduled_time,
  status, created_by
)
SELECT appointment_id, hospital_id, 'Synthetic appointment fixture',
       'Security test only', 'General Medicine', doctor_id, 'Test Doctor',
       current_date, time '10:00', 'Sent', reviewer_id
FROM doctor_security_fixture;
UPDATE public.profiles
SET role = 'patient'
WHERE id = (SELECT doctor_id FROM doctor_security_fixture);
UPDATE public.doctor_profiles
SET verification_status = 'pending', verified_at = NULL, verified_by = NULL
WHERE profile_id = (SELECT doctor_id FROM doctor_security_fixture);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT doctor_id::text FROM doctor_security_fixture),
  true
);

SELECT throws_ok(
  $$UPDATE public.doctor_profiles
    SET verification_status = 'verified', verified_at = now(), verified_by = auth.uid()
    WHERE profile_id = auth.uid()$$,
  '42501',
  NULL,
  'authenticated users cannot change doctor verification fields directly'
);

SELECT throws_ok(
  $$INSERT INTO public.doctor_profiles(
    profile_id, qualification, experience_years, registration_number,
    specialization, verification_status, verified_at, verified_by
  )
  VALUES (
    auth.uid(), 'MBBS', 2, 'DIRECT-' || auth.uid()::text,
    'General Medicine', 'verified', now(), auth.uid()
  )$$,
  '42501',
  NULL,
  'authenticated users cannot insert a verified doctor profile directly'
);

SELECT is(
  public.is_verified_doctor(),
  false,
  'a newly registered patient is not a verified doctor'
);

SELECT is(
  public.doctor_has_patient_access(
    (SELECT patient_id FROM doctor_security_fixture)
  ),
  false,
  'existing consent does not grant records access to an unverified doctor'
);

SELECT is(
  (SELECT count(*)::integer
   FROM public.hospital_appointments
   WHERE id = (SELECT appointment_id FROM doctor_security_fixture)),
  0,
  'an unverified doctor cannot read an appointment despite a legacy active membership'
);

SELECT is(
  (SELECT count(*)::integer
   FROM public.notifications
   WHERE recipient_profile_id = auth.uid()
     AND type = 'appointment_request'),
  0,
  'an unverified doctor cannot read existing appointment notifications'
);

SELECT throws_ok(
  $$SELECT public.respond_to_hospital_appointment(
    (SELECT appointment_id FROM doctor_security_fixture), 'Accepted'
  )$$,
  'P0001',
  'A verified doctor account is required',
  'an unverified doctor cannot respond to a hospital appointment'
);

SELECT throws_ok(
  $$SELECT public.reschedule_hospital_appointment(
    (SELECT appointment_id FROM doctor_security_fixture),
    current_date + 1, time '11:00'
  )$$,
  'P0001',
  'A verified doctor account is required',
  'an unverified doctor cannot reschedule a hospital appointment'
);

SELECT throws_ok(
  $$SELECT public.get_doctor_appointment_patient_summary(
    (SELECT appointment_id FROM doctor_security_fixture)
  )$$,
  'P0001',
  'A verified doctor account is required',
  'an unverified doctor cannot read an appointment patient summary'
);

SELECT lives_ok(
  $$SELECT public.create_share_token(repeat('a', 64), 'doctor')$$,
  'a pending applicant can create a temporary hospital review token'
);

RESET ROLE;

UPDATE public.hospital_staff hs
SET is_active = false
WHERE hs.staff_role = 'doctor'
  AND hs.is_active
  AND hs.profile_id = (SELECT doctor_id FROM doctor_security_fixture)
  AND NOT public.is_verified_doctor_for(hs.profile_id);

SELECT is(
  (SELECT hs.is_active
   FROM public.hospital_staff hs
   JOIN doctor_security_fixture f ON f.doctor_id = hs.profile_id
   WHERE hs.hospital_id = (SELECT hospital_id FROM doctor_security_fixture)
     AND hs.staff_role = 'doctor'),
  false,
  'legacy unverified doctor memberships are deactivated without deleting the membership'
);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT patient_id::text FROM doctor_security_fixture),
  true
);

SELECT throws_ok(
  $$SELECT public.grant_doctor_access(repeat('a', 64), 24)$$,
  'P0001',
  'Doctor share token is invalid, expired, or not verified',
  'a patient cannot grant record access to an unverified doctor'
);

SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT reviewer_id::text FROM doctor_security_fixture),
  true
);

SELECT throws_ok(
  $$INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role, is_active)
    SELECT hospital_id, doctor_id, 'doctor', true
    FROM doctor_security_fixture$$,
  'P0001',
  'Only verified doctor profiles can have active doctor hospital membership',
  'hospital admins cannot activate unverified doctors through direct table writes'
);

SELECT lives_ok(
  $$SELECT public.link_doctor_to_hospital(
    repeat('a', 64), hospital_id
  ) FROM doctor_security_fixture$$,
  'an active administrator at a verified hospital can approve and link the doctor'
);

RESET ROLE;

SELECT is(
  (SELECT p.role::text
   FROM public.profiles p
   JOIN doctor_security_fixture f ON f.doctor_id = p.id),
  'doctor',
  'the trusted hospital review assigns the doctor role'
);

SELECT is(
  (SELECT dp.verification_status
   FROM public.doctor_profiles dp
   JOIN doctor_security_fixture f ON f.doctor_id = dp.profile_id),
  'verified',
  'the trusted hospital review marks the profile verified'
);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT patient_id::text FROM doctor_security_fixture),
  true
);

SELECT lives_ok(
  $$SELECT public.grant_doctor_access(repeat('a', 64), 24)$$,
  'a patient can grant consent after doctor verification'
);

SELECT set_config(
  'request.jwt.claim.sub',
  (SELECT doctor_id::text FROM doctor_security_fixture),
  true
);

SELECT is(
  public.doctor_has_patient_access(
    (SELECT patient_id FROM doctor_security_fixture)
  ),
  true,
  'verified doctors can use patient consent through the existing access helper'
);

RESET ROLE;
SELECT * FROM finish();

ROLLBACK;
