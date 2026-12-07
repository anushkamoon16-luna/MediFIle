# Task 12 — Appointment Assignment (Phase 6)

**Depends on:** 07, 10

## Method 1: Automatic (department-based)
1. Appointment created with no doctor
2. System finds active, available doctors of that hospital in the selected department
3. Creates `appointment_offers` and notifies them
4. First doctor to accept wins — atomic SQL:
   ```sql
   update appointments set doctor_id = :me, status = 'accepted'
   where id = :id and doctor_id is null and status = 'pending'
   returning *;
   ```
   Zero rows returned → "Already assigned"
5. Other offers are marked withdrawn; those doctors are notified
6. No doctors available → stays Pending and reception is notified

## Method 2: Manual
Staff picks a doctor; the notification goes directly to that doctor. The doctor can accept or reject; on reject, the appointment returns to Pending and reception is notified.

## Rules
- Doctor must be active at that hospital
- Notifications carry no clinical history
- Assignment events are logged
- Accepting an appointment does **not** itself grant record access; access still depends on the patient's permission (Task 13)

## Acceptance criteria
- Two doctors accepting simultaneously results in exactly one assignment
- A doctor from another hospital cannot accept
