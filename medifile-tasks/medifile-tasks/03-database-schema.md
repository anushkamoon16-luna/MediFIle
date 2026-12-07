# Task 03 — Database Schema & Migrations

**Phase:** Backend · **Depends on:** 01 · **Blocks:** 04–23

## Goal
Complete PostgreSQL schema in `supabase/migrations/` with UUID PKs, FKs, timestamps, unique constraints and indexes.

## Migration files
```
0001_extensions_enums.sql
0002_core_tables.sql
0003_hospital_tables.sql
0004_access_tables.sql
0005_health_tables.sql
0006_indexes_triggers.sql
0007_rls_policies.sql        (Task 04)
0008_storage.sql             (Task 05)
0009_functions_rpc.sql       (Task 06)
```

## Enums
`app_role` (patient, hospital_staff, platform_admin) · `gender` · `staff_role` (hospital_admin, doctor, nurse, lab_technician, records_officer) · `record_category` (blood_test, prescription, xray, mri, ct_scan, ultrasound, discharge_summary, vaccination, medical_certificate, other) · `request_status` (pending, approved, rejected, cancelled, expired) · `permission_status` (active, revoked, expired) · `hospital_status` (pending, verified, rejected, suspended) · `verification_status` (self_uploaded, hospital_verified, disputed) · `identity_status` (unverified, pending_review, verified)

## Tables
| Table | Key columns | Notes |
|---|---|---|
| `profiles` | id (= auth.users.id), full_name, dob, gender, phone, email, role, identity_status, aadhaar_last4, avatar_path | **No full Aadhaar** |
| `usernames` | id, username (unique, lowercase, citext), profile_id (unique), changed_at, change_count | Regex `^[a-z0-9_.]{3,30}$` |
| `username_change_requests` | id, profile_id, old, new, status, reason | Controlled change process |
| `identity_verifications` | id, profile_id, method (aadhaar_future / document_review), document_path, status, reviewed_by | Alternative verification workflow |
| `family_members` | id, guardian_id → profiles, full_name, dob, gender, relationship, is_minor, own_profile_id (nullable, when dependent becomes adult) | |
| `medical_records` | id, owner_profile_id, family_member_id (nullable), category, title, description, file_path, mime_type, size_bytes, sha256, record_date, uploaded_by, uploaded_by_hospital_id, uploaded_by_staff_id, verification_status, deleted_at | |
| `record_disputes` | id, record_id, raised_by, reason, status, resolution | |
| `medical_history` | id, owner_profile_id, family_member_id, type (illness, condition, allergy, surgery, medication, family_history), title, details, start_date, end_date | |
| `health_profile` | profile_id/family_member_id, blood_group, emergency_contact_name, emergency_contact_phone | |
| `hospitals` | id, name, registration_number (unique), address, phone, email, status, verified_at, verified_by | |
| `hospital_verifications` | id, hospital_id, document_paths[], submitted_at, reviewed_by, decision, notes | |
| `hospital_staff` | id, hospital_id, profile_id, staff_role, is_active, can_request_access, can_upload_records, can_view_records | unique (hospital_id, profile_id) |
| `access_requests` | id, hospital_id, requested_by_staff_id, patient_profile_id, family_member_id, purpose, categories[], requested_duration_hours, status, responded_at, is_emergency | |
| `access_permissions` | id, request_id, hospital_id, patient_profile_id, family_member_id, categories[], record_ids[] (nullable = all in categories), starts_at, expires_at, status, revoked_at | |
| `access_logs` | id, actor_profile_id, hospital_id, patient_profile_id, record_id, action, metadata jsonb, ip, created_at | **Append-only** |
| `notifications` | id, recipient_profile_id, type, title, body, link, read_at | |
| `appointments` | id, owner_profile_id, family_member_id, hospital_name, doctor_name, scheduled_at, notes | |
| `medications` | id, owner_profile_id, family_member_id, name, dosage, frequency, times[], start_date, end_date, active | |
| `prescriptions` | id, record_id, hospital_id, prescribed_by_staff_id, items jsonb | |
| `timeline_events` | id, owner_profile_id, family_member_id, event_type, title, ref_table, ref_id, occurred_at | Populated by triggers |
| `platform_admins` | profile_id | Who can verify hospitals |

## Indexes
`usernames(username)`, `medical_records(owner_profile_id, category, created_at desc)`, `medical_records(owner_profile_id, sha256)`, `access_requests(patient_profile_id, status)`, `access_requests(hospital_id, status)`, `access_permissions(hospital_id, patient_profile_id, status, expires_at)`, `notifications(recipient_profile_id, read_at)`, `access_logs(patient_profile_id, created_at desc)`, `access_logs(hospital_id, created_at desc)`

## Triggers
- `updated_at` auto-update on all mutable tables
- `handle_new_user` on `auth.users` insert → create `profiles` row
- Timeline triggers on `medical_records`, `medical_history`, `access_permissions`
- Block UPDATE/DELETE on `access_logs`

## Acceptance criteria
- `npx supabase db reset` applies all migrations with no errors
- `npm run db:types` generates `src/types/database.ts`
- Inserting a duplicate username (any case) fails
