# Task 07 — Appointment Management (Phase 3)

**Depends on:** 05 · **Route:** `/hospital/appointments`

## Categories
All · Today · Upcoming · Pending · Accepted · Completed · Cancelled

## List columns
Patient name · medical concern · department · assigned doctor (or "Unassigned") · date · time · status

## Create appointment
Button **New Appointment** (receptionist, manager, admin). Fields: patient, department, preferred doctor (optional), date, time, reason, priority, notes.

## Status flow
`pending → accepted → completed`, plus `rejected`, `rescheduled`, `cancelled`

## Rules
- **Appointment ≠ Admission.** Separate tables, separate workflows. Admitting a patient from an appointment creates an `admissions` row and links back; it never reuses the appointment row.
- Notifications go to assigned doctor, reception and patient. They contain **no** medical history.
- Creating an appointment alone does **not** grant any record access.
- Reschedule keeps history (old time stored).

## Subtasks
- [ ] Appointments service + RLS-protected queries
- [ ] Create / edit / cancel / reschedule modals
- [ ] Status badges, filters, pagination
- [ ] Hook to Task 12 for assignment logic

## Acceptance criteria
- Staff see only their hospital's appointments
- Patient sees their own appointments in the Patient Module
- Unassigned appointment shows clearly and can be assigned manually or auto
