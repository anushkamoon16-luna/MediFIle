BEGIN;

SELECT plan(1);

SELECT lives_ok($test$
DO $body$
DECLARE
  guardian_id uuid := gen_random_uuid();
  other_guardian_id uuid := gen_random_uuid();
  doctor_id uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  test_hospital_id uuid := gen_random_uuid();
  other_hospital_id uuid := gen_random_uuid();
  family_id uuid := gen_random_uuid();
  other_family_id uuid := gen_random_uuid();
  hospital_request_id uuid := gen_random_uuid();
  appointment_id uuid := gen_random_uuid();
  family_record_id uuid := gen_random_uuid();
  out_of_scope_family_record_id uuid := gen_random_uuid();
  owner_record_id uuid := gen_random_uuid();
  family_token_hash text := encode(gen_random_bytes(32), 'hex');
  owner_token_hash text := encode(gen_random_bytes(32), 'hex');
  family_summary jsonb;
  hospital_summary jsonb;
  update_rejected boolean;
BEGIN
  INSERT INTO auth.users(id, email) VALUES
    (guardian_id, 'guardian-' || guardian_id || '@example.invalid'),
    (other_guardian_id, 'other-guardian-' || other_guardian_id || '@example.invalid'),
    (doctor_id, 'doctor-' || doctor_id || '@example.invalid'),
    (staff_id, 'staff-' || staff_id || '@example.invalid');

  INSERT INTO public.family_members(
    id, guardian_id, full_name, dob, relationship, is_minor,
    allergies_summary, medications_summary, medical_history_summary, symptoms_summary
  )
  VALUES (
    family_id, guardian_id, 'Fixture Family Member', '2018-01-01', 'Child', true,
    'Peanuts', 'Inhaler as needed', 'Asthma', 'Occasional wheezing'
  );
  INSERT INTO public.family_members(
    id, guardian_id, full_name, dob, relationship, is_minor
  )
  VALUES (
    other_family_id, other_guardian_id, 'Other Fixture Family Member',
    '2017-01-01', 'Child', true
  );
  UPDATE public.profiles SET role = 'doctor' WHERE id = doctor_id;
  INSERT INTO public.doctor_profiles(
    profile_id, registration_number, specialization,
    verification_status, verified_at, verified_by
  )
  VALUES (
    doctor_id, 'FAMILY-TEST-' || replace(doctor_id::text, '-', ''),
    'Pediatrics', 'verified', now(), staff_id
  );
  INSERT INTO public.doctor_patient_permissions(
    patient_profile_id, doctor_profile_id, family_member_id, expires_at
  )
  VALUES (guardian_id, doctor_id, family_id, now() + interval '1 hour');

  INSERT INTO public.medical_records(id, owner_profile_id, family_member_id, category, title, record_date)
  VALUES
    (family_record_id, guardian_id, family_id, 'other', 'Family record', current_date),
    (out_of_scope_family_record_id, guardian_id, family_id, 'other', 'Other family record', current_date),
    (owner_record_id, guardian_id, NULL, 'other', 'Guardian record', current_date);
  INSERT INTO public.allergies(owner_profile_id, family_member_id, name, severity)
  VALUES (guardian_id, NULL, 'Guardian-only allergy', 'moderate');

  PERFORM set_config('request.jwt.claim.sub', doctor_id::text, true);
  IF public.doctor_has_patient_access(guardian_id) THEN
    RAISE EXCEPTION 'Family consent incorrectly granted access to the guardian profile';
  END IF;
  IF NOT public.doctor_has_family_member_access(guardian_id, family_id) THEN
    RAISE EXCEPTION 'Family-specific doctor consent was not recognized';
  END IF;
  IF NOT public.doctor_can_view_record(family_record_id)
    OR public.doctor_can_view_record(owner_record_id) THEN
    RAISE EXCEPTION 'Doctor record access was not limited to the selected family member';
  END IF;

  family_summary := public.get_doctor_patient_summary(guardian_id, family_id);
  IF family_summary #>> '{profile,full_name}' <> 'Fixture Family Member'
    OR family_summary #>> '{allergies_summary}' <> 'Peanuts'
    OR family_summary #>> '{medications_summary}' <> 'Inhaler as needed'
    OR family_summary #>> '{history,0,details}' <> 'Asthma'
    OR family_summary #>> '{symptoms,0,symptom}' <> 'Occasional wheezing'
    OR family_summary::text LIKE '%Guardian-only allergy%' THEN
    RAISE EXCEPTION 'Family summary contains incorrect or unrelated health data';
  END IF;
  UPDATE public.doctor_patient_permissions
  SET revoked_at = now()
  WHERE patient_profile_id = guardian_id
    AND doctor_profile_id = doctor_id
    AND family_member_id = family_id;

  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (test_hospital_id, 'Family Sharing Test', 'FAMILY-' || replace(test_hospital_id::text, '-', ''), 'verified');
  INSERT INTO public.hospital_staff(
    hospital_id, profile_id, staff_role, can_request_access, can_view_records
  )
  VALUES (test_hospital_id, staff_id, 'hospital_admin', true, true);
  INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role)
  VALUES (test_hospital_id, doctor_id, 'doctor');
  INSERT INTO public.hospitals(id, name, registration_number, status)
  VALUES (
    other_hospital_id, 'Other Linked Hospital',
    'OTHER-' || replace(other_hospital_id::text, '-', ''), 'verified'
  );
  INSERT INTO public.hospital_staff(hospital_id, profile_id, staff_role)
  VALUES (other_hospital_id, doctor_id, 'doctor');
  INSERT INTO public.access_requests(
    id, hospital_id, requested_by_staff_id, patient_profile_id, family_member_id,
    purpose, categories, requested_duration_hours
  )
  VALUES (hospital_request_id, test_hospital_id, staff_id, guardian_id, family_id, 'Family care', ARRAY['other']::public.record_category[], 24);
  INSERT INTO public.access_permissions(
    request_id, hospital_id, patient_profile_id, family_member_id, categories, expires_at
  )
  VALUES (hospital_request_id, test_hospital_id, guardian_id, family_id, ARRAY['other']::public.record_category[], now() + interval '1 hour');

  INSERT INTO public.hospital_appointments(
    id, hospital_id, patient_profile_id, family_member_id, patient_name,
    concern, department, doctor_profile_id, doctor_name, scheduled_date,
    scheduled_time, status
  )
  VALUES (
    appointment_id, test_hospital_id, guardian_id, family_id, 'Fixture Family Member',
    'Pediatric review', 'Pediatrics', doctor_id, 'Fixture Doctor',
    current_date, '10:00', 'Sent'
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
    WHERE recipient_profile_id = doctor_id
      AND type = 'appointment_request'
      AND link = '/doctor'
  ) THEN
    RAISE EXCEPTION 'Sending an appointment did not create a doctor notification';
  END IF;
  BEGIN
    INSERT INTO public.hospital_appointments(
      hospital_id, patient_profile_id, family_member_id, patient_name,
      concern, department, doctor_profile_id, doctor_name,
      scheduled_date, scheduled_time, status
    )
    VALUES (
      test_hospital_id, guardian_id, family_id, 'Fixture Family Member',
      'Cardiology review', 'Cardiology', doctor_id, 'Fixture Doctor',
      current_date, '11:00', 'Pending'
    );
    RAISE EXCEPTION 'A doctor was assigned outside their linked specialty';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'A doctor was assigned outside their linked specialty' THEN
      RAISE;
    END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', doctor_id::text, true);
  update_rejected := false;
  BEGIN
    UPDATE public.hospital_appointments
    SET patient_profile_id = other_guardian_id,
        family_member_id = NULL
    WHERE id = appointment_id;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Doctors cannot modify protected appointment details' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor changed the patient on an assigned appointment';
  END IF;

  update_rejected := false;
  BEGIN
    UPDATE public.hospital_appointments
    SET concern = 'Changed by doctor'
    WHERE id = appointment_id;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Doctors cannot modify protected appointment details' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor changed protected appointment details';
  END IF;

  update_rejected := false;
  BEGIN
    UPDATE public.hospital_appointments
    SET hospital_id = gen_random_uuid(),
        family_member_id = NULL
    WHERE id = appointment_id;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Doctors cannot modify protected appointment details' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor changed the hospital or family member on an appointment';
  END IF;

  update_rejected := false;
  BEGIN
    UPDATE public.hospital_appointments
    SET id = gen_random_uuid(),
        updated_at = now() + interval '1 day'
    WHERE id = appointment_id;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Doctors cannot modify protected appointment details' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor changed an appointment identity or audit timestamp';
  END IF;

  UPDATE public.hospital_staff
  SET is_active = false
  WHERE hospital_id = test_hospital_id AND profile_id = doctor_id;
  update_rejected := false;
  BEGIN
    PERFORM public.respond_to_hospital_appointment(appointment_id, 'Accepted');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Appointment not found for this doctor' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor responded at a hospital where they were no longer active';
  END IF;
  UPDATE public.hospital_staff
  SET is_active = true
  WHERE hospital_id = test_hospital_id AND profile_id = doctor_id;

  BEGIN
    PERFORM public.get_doctor_appointment_patient_summary(appointment_id);
    RAISE EXCEPTION 'History was returned before the doctor accepted the appointment';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'History was returned before the doctor accepted the appointment' THEN
      RAISE;
    END IF;
  END;
  PERFORM public.respond_to_hospital_appointment(appointment_id, 'Accepted');
  IF NOT public.doctor_can_view_record(family_record_id)
    OR NOT public.doctor_can_view_record(out_of_scope_family_record_id) THEN
    RAISE EXCEPTION 'Category-scoped appointment consent did not grant matching records';
  END IF;

  UPDATE public.access_permissions
  SET categories = ARRAY[]::public.record_category[],
      record_ids = NULL
  WHERE access_permissions.request_id = hospital_request_id;
  IF public.doctor_can_view_record(family_record_id) THEN
    RAISE EXCEPTION 'Empty appointment consent categories granted record access';
  END IF;

  UPDATE public.access_permissions
  SET categories = ARRAY['other']::public.record_category[],
      record_ids = ARRAY[family_record_id]
  WHERE access_permissions.request_id = hospital_request_id;
  IF NOT public.doctor_can_view_record(family_record_id)
    OR public.doctor_can_view_record(out_of_scope_family_record_id) THEN
    RAISE EXCEPTION 'Record-ID-scoped appointment consent exposed another record';
  END IF;

  UPDATE public.access_permissions
  SET record_ids = NULL
  WHERE access_permissions.request_id = hospital_request_id;
  family_summary := public.get_doctor_appointment_patient_summary(appointment_id);
  IF family_summary #>> '{profile,full_name}' <> 'Fixture Family Member'
    OR jsonb_array_length(family_summary -> 'history') <> 0
    OR jsonb_array_length(family_summary -> 'symptoms') <> 0
    OR jsonb_array_length(family_summary -> 'allergies') <> 0
    OR jsonb_array_length(family_summary -> 'medications') <> 0
    OR jsonb_array_length(family_summary -> 'conditions') <> 0
    OR family_summary #>> '{allergies_summary}' <> ''
    OR family_summary #>> '{medications_summary}' <> ''
    OR public.doctor_can_view_record(owner_record_id)
    OR NOT public.doctor_can_view_record(family_record_id) THEN
    RAISE EXCEPTION 'Restricted-category appointment consent exposed clinical summary data';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', staff_id::text, true);
  hospital_summary := public.get_hospital_patient_summary(
    test_hospital_id, guardian_id, family_id
  );
  IF hospital_summary #>> '{profile,full_name}' <> 'Fixture Family Member'
    OR jsonb_array_length(hospital_summary -> 'history') <> 0
    OR jsonb_array_length(hospital_summary -> 'symptoms') <> 0
    OR jsonb_array_length(hospital_summary -> 'allergies') <> 0
    OR jsonb_array_length(hospital_summary -> 'medications') <> 0
    OR jsonb_array_length(hospital_summary -> 'conditions') <> 0
    OR hospital_summary #>> '{allergies_summary}' <> ''
    OR hospital_summary #>> '{medications_summary}' <> '' THEN
    RAISE EXCEPTION 'Restricted-category hospital consent exposed clinical summary data';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', doctor_id::text, true);
  UPDATE public.access_permissions
  SET categories = enum_range(NULL::public.record_category),
      record_ids = ARRAY[family_record_id]
  WHERE access_permissions.request_id = hospital_request_id;
  family_summary := public.get_doctor_appointment_patient_summary(appointment_id);
  IF family_summary #>> '{allergies_summary}' <> ''
    OR jsonb_array_length(family_summary -> 'history') <> 0 THEN
    RAISE EXCEPTION 'Record-ID-scoped consent exposed the full clinical summary';
  END IF;

  UPDATE public.access_permissions
  SET record_ids = NULL
  WHERE access_permissions.request_id = hospital_request_id;
  family_summary := public.get_doctor_appointment_patient_summary(appointment_id);
  IF family_summary #>> '{profile,full_name}' <> 'Fixture Family Member'
    OR family_summary #>> '{allergies_summary}' <> 'Peanuts'
    OR family_summary #>> '{medications_summary}' <> 'Inhaler as needed'
    OR family_summary #>> '{history,0,details}' <> 'Asthma'
    OR family_summary #>> '{symptoms,0,symptom}' <> 'Occasional wheezing' THEN
    RAISE EXCEPTION 'Full unscoped consent did not return the existing clinical summary';
  END IF;

  UPDATE public.hospital_staff
  SET is_active = false
  WHERE hospital_id = test_hospital_id AND profile_id = doctor_id;
  update_rejected := false;
  BEGIN
    PERFORM public.reschedule_hospital_appointment(
      appointment_id, current_date + 2, '12:30'
    );
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Only the assigned doctor can reschedule an accepted appointment' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'A doctor rescheduled an appointment at a hospital where they were no longer active';
  END IF;
  UPDATE public.hospital_staff
  SET is_active = true
  WHERE hospital_id = test_hospital_id AND profile_id = doctor_id;

  PERFORM public.reschedule_hospital_appointment(
    appointment_id, current_date + 1, '11:30'
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.hospital_appointments a
    WHERE a.id = appointment_id
      AND a.scheduled_date = current_date + 1
      AND a.scheduled_time = '11:30'
      AND a.patient_profile_id = guardian_id
      AND a.hospital_id = test_hospital_id
  ) THEN
    RAISE EXCEPTION 'Doctor rescheduling changed protected appointment data';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', staff_id::text, true);
  update_rejected := false;
  BEGIN
    INSERT INTO public.hospital_appointments(
      hospital_id, patient_profile_id, family_member_id, patient_name,
      concern, department, doctor_name, scheduled_date, scheduled_time, status
    )
    VALUES (
      test_hospital_id, guardian_id, other_family_id, 'Fixture Patient',
      'Invalid family link', 'Pediatrics', 'Unassigned',
      current_date, '12:00', 'Pending'
    );
    RAISE EXCEPTION 'An unassigned appointment accepted a family member from another patient';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'An unassigned appointment accepted a family member from another patient' THEN
      RAISE;
    END IF;
    IF SQLERRM <> 'The selected family member does not belong to this patient profile' THEN
      RAISE;
    END IF;
    update_rejected := true;
  END;
  IF NOT update_rejected THEN
    RAISE EXCEPTION 'An unassigned appointment bypassed family ownership validation';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', staff_id::text, true);
  IF NOT public.hospital_can_view_record(family_record_id)
    OR public.hospital_can_view_record(owner_record_id) THEN
    RAISE EXCEPTION 'Hospital record access was not limited to the selected family member';
  END IF;
  hospital_summary := public.get_hospital_patient_summary(test_hospital_id, guardian_id, family_id);
  IF hospital_summary #>> '{profile,full_name}' <> 'Fixture Family Member'
    OR hospital_summary #>> '{allergies_summary}' <> 'Peanuts' THEN
    RAISE EXCEPTION 'Hospital full unscoped consent did not return the selected family summary';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', guardian_id::text, true);
  PERFORM public.create_family_member_share_token(family_token_hash, family_id, 5);
  PERFORM public.create_share_token(owner_token_hash, 'patient', 5);
  IF NOT EXISTS (
    SELECT 1 FROM public.share_tokens
    WHERE token_hash = family_token_hash
      AND family_member_id = family_id
      AND revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Family share token was not stored for its selected member';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.share_tokens
    WHERE token_hash = family_token_hash AND revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Creating an owner share code revoked the family member code';
  END IF;
END
$body$;
$test$, 'family consent exposes only the selected member to doctors and hospitals');

SELECT * FROM finish();

ROLLBACK;
