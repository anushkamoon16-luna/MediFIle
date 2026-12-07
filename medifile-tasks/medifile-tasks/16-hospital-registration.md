# Task 16 — Hospital Registration & Platform Admin Verification

**Phase:** Hospital · **Depends on:** 05, 06

## A. Hospital Registration (`/hospital/register`)
Multi-step form:
1. **Hospital** — name, registration number (unique), address (line, city, state, PIN), contact number, email
2. **Administrator** — full name, designation, email, mobile, password
3. **Verification documents** — registration certificate, licence, admin ID (PDF/image) → `hospital-verification` bucket
4. Review & submit → Edge Function `register-hospital`

- [ ] Hospital status = `pending`; admin becomes `hospital_staff` with role `hospital_admin`
- [ ] `/hospital/pending` screen: "Under review" with submitted details; can re-upload documents if rejected
- [ ] Pending/rejected/suspended hospitals cannot reach any patient feature (RLS + route guard)

## B. Platform Admin Console (`/admin`)
- [ ] Only `platform_admins` (seeded via SQL — no public signup)
- [ ] Queue of pending hospitals; view documents via signed URLs
- [ ] Approve / Reject (reason required) / Suspend → `verify-hospital`
- [ ] Identity-verification review queue (from Task 08 alternative flow)
- [ ] Username change request queue (if manual approval enabled)
- [ ] Every admin action logged; notifications sent to hospital admin

## Acceptance criteria
- A hospital cannot self-verify (status column not writable by hospital)
- Rejected hospital sees reason and can resubmit
