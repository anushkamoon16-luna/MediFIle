# Task 05 — Patient Directory & Patient Profile (Phase 3)

**Depends on:** 04 · **Route:** `/hospital/patients`

## A. Category navigation (WhatsApp-style concept, not a copy)
Horizontal filter chips: **All · Today · Tomorrow · Yesterday · Admitted · Discharged · Shared but Never Visited**

## B. List item
Profile picture · name · short medical summary · last updated time · ward/room (if admitted) · admission status

The medical summary shows **only** what the patient's active permission covers; otherwise show "Access required" with no clinical text.

## C. Search
By patient name, MediFile code, patient ID. Search only within patients the hospital has a relationship with (visit, appointment, admission, or active permission). New patients are found through the QR / code flow (Task 13).

## D. Patient profile (tabs or sections)
1. Personal information (name, DOB, gender, contact)
2. Medical summary (diseases, allergies, current/previous medications, recent symptoms, conditions)
3. Medical history (chronological, authorized only)
4. Hospital visit history (date, diagnosis, doctor, treatment, discharge date)
5. Current admission (admission date, ward, doctor, reason, condition, expected discharge)
6. Medical reports (blood tests, X-ray, MRI, prescriptions, other)

Each section is hidden or locked unless the matching permission category is active. Contact details need explicit permission.

## F. Shared but never visited
Patients with an active permission to this hospital and **no** visit/appointment/admission record. Only permitted records are visible.

## Rules
- Every profile open and every report preview/download is logged to `access_logs` and the patient is notified (batched)
- Record downloads use short-lived signed URLs from private storage
- Changing the patient ID in the URL must return "No access"

## Acceptance criteria
- Filters return correct lists; counts match the database
- Expired or revoked permission instantly removes the clinical data
- Staff role limits apply (e.g. receptionist sees no clinical sections)
