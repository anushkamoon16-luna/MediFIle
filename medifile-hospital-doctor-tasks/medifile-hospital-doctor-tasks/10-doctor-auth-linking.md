# Task 10 — Doctor Registration, Login & Hospital Linking (Phase 5)

**Depends on:** 08

## Doctor registration (`/doctor/register`)
Independent account. Fields: full name, email, phone, qualification, medical registration number (unique), specialization, experience. Optional: photo, professional history.

Doctor login at `/doctor/login`. Role routing sends doctors to `/doctor`.

> Medical council registration is **self-declared** and reviewed by the hospital. Do not claim automatic verification with any medical council unless a real integration exists.

## Linking workflow
1. Doctor searches hospitals (verified only)
2. Doctor sends a link request (`staff_link_requests`)
3. Hospital administrator is notified
4. Administrator reviews the doctor's details
5. Approve or reject
6. On approval: `hospital_staff` row created (`employment_status = active`)

Reverse: hospital invites a doctor; doctor accepts or declines.

## Rules
- A doctor can be linked to **many** hospitals; one employment record per hospital
- Doctor sees data only for hospitals where they are active
- Ending employment at one hospital does not affect others
- No duplicate pending requests

## Acceptance criteria
- Doctor cannot access any hospital data before approval
- Unlinking removes access immediately
