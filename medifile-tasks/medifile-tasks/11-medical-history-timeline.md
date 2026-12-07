# Task 11 — Medical History & Timeline

**Phase:** User · **Depends on:** 08

## A. Medical History (`/app/history`)
Tabbed or sectioned page with CRUD for:
- [ ] Previous illnesses
- [ ] Existing conditions
- [ ] Allergies (with severity: mild / moderate / severe)
- [ ] Previous surgeries (date, hospital)
- [ ] Medication history (link to `medications`)
- [ ] Blood group (A+, A−, B+, B−, AB+, AB−, O+, O−, Unknown)
- [ ] Family medical history (relation + condition)
- [ ] Emergency contact (name, relation, phone)

Each change writes a `timeline_events` row ("Medical history updated").

## B. Medical Timeline (`/app/timeline`)
- [ ] Vertical chronological feed from `timeline_events`
- [ ] Event types & icons: report uploaded, prescription added, hospital visit, lab report received (hospital upload), history updated, access granted/revoked
- [ ] Group by month; filter by event type and family member
- [ ] Click → navigate to the referenced record

## Acceptance criteria
- Timeline auto-populates via DB triggers (not just frontend)
- Works for self and each dependent profile
