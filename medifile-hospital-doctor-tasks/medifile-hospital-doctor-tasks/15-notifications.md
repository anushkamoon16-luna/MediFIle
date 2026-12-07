# Task 15 — Notifications (Phase 6)

**Depends on:** 07, 10, 14

## Types
| Type | Recipient |
|---|---|
| new_appointment | Doctor / hospital reception |
| appointment_accepted | Reception, patient |
| appointment_rejected | Reception |
| appointment_cancelled | Doctor, patient |
| appointment_already_assigned | Other offered doctors |
| new_patient_assignment | Doctor |
| new_patient_access | Patient (hospital opened records) |
| sharing_expiry | Patient, hospital |
| sharing_renewed | Hospital |
| staff_link_request | Hospital admin |
| staff_link_approved | Doctor |

## Subtasks
- [ ] Extend the existing `notifications` table/mechanism (check Task 01 findings) with role/hospital scoping
- [ ] Insert notifications only from backend functions/triggers
- [ ] Bell + dropdown in hospital and doctor layouts; mark read
- [ ] Realtime subscription, filtered to the recipient
- [ ] Hospital notifications go to the right staff types (reception for appointments, admin for linking)

## Rules
- Messages must **not** contain sensitive patient information (no diagnoses, no history). Use e.g. "New appointment request" with a link, not the reason for visit
- Users only see their own notifications (RLS)

## Acceptance criteria
- Each workflow above produces the right notification for the right role
- No clinical text appears in any notification row
