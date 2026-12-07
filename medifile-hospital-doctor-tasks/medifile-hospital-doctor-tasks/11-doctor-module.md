# Task 11 — Doctor Dashboard, My Patients, Doctor Profile (Phase 5)

**Depends on:** 10 · Keep it simple: three pages.

## Page 1: Dashboard (`/doctor`)
Stats: today's appointments · pending · accepted · completed consultations · total assigned patients · total surgeries.
Today's appointments list: patient, concern, time, department, status.
Actions: **Accept · Reject · Reschedule (per hospital workflow) · Mark completed**. Accept uses the atomic first-wins function (Task 12).
Hospital filter when linked to several hospitals.

## Page 2: My Patients (`/doctor/patients`)
Only patients assigned through a hospital workflow (accepted appointment or active admission).
Card: name, medical summary (from permitted data), appointment date, ward (if admitted), treatment status.

Patient profile shows only what the patient's **active permission to that hospital** covers. If the permission expires or is revoked, the doctor loses access instantly.

Doctor can add: diagnosis · consultation notes · treatment details · prescriptions · test recommendations · follow-up instructions · patient condition.
Every record stores: patient ID, doctor ID, hospital ID, record date, record type. Saved to `medical_records` / `prescriptions`, added to `timeline_events`, visible to the patient. Edits are audited.

## Page 3: Doctor Profile (`/doctor/profile`)
Full name, photo, qualification, registration number, specialization, experience, professional history, linked hospitals, availability status. Editable: permitted fields only (registration number change requires re-review).

## Acceptance criteria
- Doctor querying an unassigned patient ID gets zero rows
- All doctor reads and writes are logged with hospital context
