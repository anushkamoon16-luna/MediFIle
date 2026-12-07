# Task 20 — Hospital Staff Management (RBAC)

**Phase:** Hospital · **Depends on:** 16

## Goal
Hospital admins manage individual staff accounts and permissions.

## Roles & default permissions
| Role | Request access | View records | Upload | Manage staff |
|---|---|---|---|---|
| hospital_admin | ❌ by default | ❌ by default | ❌ | ✅ |
| doctor | ✅ | ✅ | ✅ | ❌ |
| nurse | ❌ | ✅ | ❌ | ❌ |
| lab_technician | ❌ | ❌ | ✅ | ❌ |
| records_officer | ✅ | ❌ | ✅ | ❌ |

Admins can toggle flags per staff member. **Admin role never implies patient access.**

## Subtasks (`/hospital/staff`)
- [ ] List staff (name, email, role, status, last active)
- [ ] **Add staff** → `manage-staff` Edge Function → `auth.admin.inviteUserByEmail` (individual account; no shared logins)
- [ ] Assign role + edit permission toggles
- [ ] **Disable / re-enable** (immediate loss of access); cannot disable last admin
- [ ] Staff detail → activity log (searches, requests, views, uploads)
- [ ] Staff onboarding: accept invite → set password → lands on hospital dashboard

## Acceptance criteria
- Non-admin staff cannot call `manage-staff` (403)
- Disabled staff session requests fail immediately
- Admin from Hospital A cannot see/manage Hospital B staff
