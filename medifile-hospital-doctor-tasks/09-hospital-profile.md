# Task 09 — Hospital Profile & Verification (Phase 4)

**Depends on:** 03 · **Route:** `/hospital/profile`

## A. Basic information
Name · logo · registration number · address · phone · email · website · hospital type · establishment year (editable by admin; registration number locked after verification)

## B. Verification
- [ ] Upload registration certificate, government registration documents, other required docs (private bucket)
- [ ] Status badge: Not Submitted / Pending Verification / Verified / Rejected (show rejection reason)
- [ ] **Verified badge** shown on profile and to patients
- [ ] Platform administrator reviews and decides (existing or new admin screen); hospital cannot change its own status
- [ ] Notify hospital admin on decision

## C. Settings
Update hospital info · manage departments · manage staff (link to Task 08) · manage capacity · notification settings

## Acceptance criteria
- Documents are never publicly accessible
- Status transitions are logged
- Changing hospital A's profile as hospital B is blocked by RLS
