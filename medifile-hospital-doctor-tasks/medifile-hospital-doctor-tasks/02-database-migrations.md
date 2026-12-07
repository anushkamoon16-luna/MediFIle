# Task 02 — Database Migrations Plan

**Depends on:** 01. Adjust everything below to what the analysis found.

## Principles
- New numbered migration files only; never edit applied ones
- Use `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` to extend existing tables
- UUID PKs, FKs, `created_at` / `updated_at`, indexes on lookup columns
- Reuse `medical_records` and `timeline_events`; do not duplicate patient medical data
- Explain each migration (what, why, risk, rollback) **before** applying

## Tables (create only if missing, otherwise extend)
| Table | Purpose | Key columns |
|---|---|---|
| `hospital_staff` | Hospital–employee link | hospital_id, profile_id, staff_type (admin, manager, receptionist, doctor, nurse, paramedical), employment_status, joined_at; **unique (hospital_id, profile_id)**; one row per hospital so doctors can have many |
| `doctor_profiles` | Professional info | profile_id (unique), qualification, medical_registration_number (unique), specialization, experience_years, bio, professional_history, photo_path, availability_status |
| `hospital_departments` | Departments | hospital_id, name, type, capacity, is_active; unique (hospital_id, name) |
| `staff_departments` | Staff ↔ department | staff_id, department_id |
| `staff_link_requests` | Linking workflow | doctor_profile_id, hospital_id, direction (doctor_to_hospital / hospital_invite), status, message, reviewed_by |
| `appointments` | Consultations | hospital_id, patient_id, department_id, doctor_id (nullable), scheduled_at, reason, priority, notes, status (pending, accepted, rejected, rescheduled, completed, cancelled), created_by |
| `appointment_offers` | Auto-assignment fan-out | appointment_id, doctor_id, status (offered, accepted, withdrawn) |
| `hospital_visits` | Visit history | hospital_id, patient_id, appointment_id, department_id, doctor_id, visit_date, diagnosis, treatment, created_by_staff_id |
| `admissions` | **Separate from appointments** | hospital_id, patient_id, department_id, doctor_id, ward_number, admitted_at, reason, condition, expected_discharge_at, discharged_at, discharge_notes, status |
| `diagnostic_resources` | Capacity per service | hospital_id, department_id, total_capacity, occupied |
| `notifications` | Extend with role-specific types | recipient_profile_id, hospital_id (nullable), type, payload (no sensitive data) |
| `record_audit` | Audit trail for record changes | table_name, record_id, action, actor, old/new (non-sensitive diff), at |

## Extend existing
- `profiles`: add role support for `hospital_staff` and `doctor` if missing
- `hospitals`: logo_path, website, hospital_type, established_year, verification_status
- `medical_records`: hospital_id, doctor_id, visit_id, record_type (if missing)
- `access_permissions`: `scheduled_revoke_at`, `renewed_at`, `renewal_count`

## Helper SQL functions (`SECURITY DEFINER`, fixed `search_path`)
- `my_hospital_ids()` — active staff memberships
- `has_hospital_role(hospital_id, roles[])`
- `has_active_patient_access(patient_id, hospital_id, category)` — active, not expired, not scheduled-revoked
- `is_assigned_doctor(patient_id)` — doctor has an accepted appointment / active admission at a hospital with active access
- `accept_appointment(appointment_id)` — atomic first-accept-wins (`UPDATE ... WHERE doctor_id IS NULL RETURNING`)
- `log_access(...)`

## RLS summary
| Table | Policy |
|---|---|
| hospital_staff, departments, resources | Same-hospital members read; admin/manager write |
| appointments | Hospital staff (receptionist/admin/manager) of that hospital; assigned or offered doctor; the patient reads own |
| admissions, hospital_visits | Staff of that hospital **and** active patient permission; patient reads own |
| doctor_profiles | Owner R/W; hospital admins read doctors linked to them |
| medical_records (hospital rows) | Insert only with permission + staff right; read via `has_active_patient_access` |

## Acceptance criteria
- Migrations apply cleanly on top of existing schema; `database.ts` regenerated
- A written explanation exists for each migration
- No existing table recreated
