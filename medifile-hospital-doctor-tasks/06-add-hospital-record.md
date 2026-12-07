# Task 06 — Add Hospital Record (Phase 3)

**Depends on:** 05

## Form fields
Patient · Visit date · Department · Diagnosis · Assigned doctor · Treatment details · Prescribed medicines · Tests conducted · Patient condition · Admission details · Discharge details · Additional notes

## Subtasks
- [ ] Form with validation; only staff with the record-write permission see it (and RLS enforces it)
- [ ] Patient must have an **active permission** that allows hospital uploads
- [ ] Save visit → `hospital_visits`; documents/prescriptions → `medical_records` / `prescriptions` (reuse, no duplicate storage)
- [ ] Admission details → `admissions` (separate from appointments)
- [ ] Discharge details → close the admission, set `discharged_at`
- [ ] Server-set metadata: `hospital_id`, `created_by_staff_id`, timestamp (client cannot forge)
- [ ] Create `timeline_events` row so it appears in the patient's timeline
- [ ] Notify patient (no clinical content in the message)
- [ ] Audit trail: edits create `record_audit` entries; no silent overwrites
- [ ] Patient can view the record in the existing Patient Module

## Acceptance criteria
- Record shows hospital name, staff identity and time to the patient
- Staff without permission or without active patient consent are rejected by RLS
- Patient Module displays the new record without code changes beyond a source label
