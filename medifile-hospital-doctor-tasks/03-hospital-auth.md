# Task 03 — Hospital Authentication & Role Routing (Phase 2)

**Depends on:** 01, 02

## Subtasks
- [ ] **Hospital registration** (`/hospital/register`): name, registration number, address, contact, administrator details, verification documents → creates hospital (`pending`) + admin staff row
- [ ] **Hospital login** (`/hospital/login`) — individual staff accounts, no shared logins
- [ ] **Verification status gate**: Not Submitted / Pending / Verified / Rejected; unverified hospitals see a status screen and cannot use patient features
- [ ] **Hospital administrator account** with permission to manage staff
- [ ] **Role-based routing**: after login, route by role
  - patient → existing patient app (unchanged)
  - hospital staff → `/hospital`
  - doctor → `/doctor`
  - platform admin → existing/new admin area
- [ ] Extend `AuthContext` with `role`, `hospitalMemberships`, `activeHospitalId`
- [ ] `ProtectedRoute` accepts allowed roles and staff types
- [ ] Hospital switcher if staff belongs to more than one hospital

## Rules
- Frontend route guards are convenience only; RLS enforces access
- Status column is not writable by hospital users

## Acceptance criteria
- Patient login still works exactly as before
- Staff of Hospital A cannot see Hospital B data
- Rejected hospital sees the reason and can resubmit documents
