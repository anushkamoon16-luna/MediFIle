# Task 04 — Hospital Dashboard (Phase 3)

**Depends on:** 03 · **Route:** `/hospital`

Sidebar (five pages): **Dashboard · Patient Directory · Appointments · Staff Management · Hospital Profile**

## A. Statistics cards (all from the database, none hardcoded)
- Today's patient entries (`hospital_visits` today)
- Currently admitted (`admissions` where status = admitted)
- Discharged today
- Today's appointments
- Available doctors (active doctors with availability = available)
- Available beds (total capacity − occupied)

## B. Department capacity
Table: Department · Total · Occupied · Available. Capacity editable by hospital admin/manager (Blood Testing, X-Ray, MRI, Ultrasound, etc. are just department rows, not fixed values).

## C. Recent activity
Recently registered patients · New appointments · Recently admitted · Recent discharges · Emergency cases

## D. Upcoming appointments
Patient name, department, assigned doctor, time, status. Do not show medical history.

## E. Hospital notifications
New appointment requests · Doctor availability updates · Patient access requests · Sharing expiry · Staff linking requests

## F. Analytics (separate section/tab)
Births · Deaths · Monthly patient count · Monthly admissions · Department performance. Use simple SQL views or RPCs, no hardcoded numbers.

## Acceptance criteria
- Every number comes from a query; empty hospital shows zeros and empty states
- Each widget has loading, empty and error states
- Receptionists see operational stats but not clinical details
