# Task 19 — Hospital Document Upload & Disputes

**Phase:** Hospital · **Depends on:** 18

## Goal
Verified staff add documents to a patient's file, with full provenance.

## Upload (`/hospital/upload`)
- [ ] Select patient from those with an **active permission** (upload scope = approved categories, or a separate "allow uploads" toggle in the approval)
- [ ] Categories: Prescription · Blood test · X-ray · MRI · CT · Discharge summary · Other
- [ ] Prescription form option: structured items (drug, dose, frequency, duration) → `prescriptions` table + optional PDF
- [ ] Submit via Edge Function `hospital-upload-record`

## Mandatory metadata on every hospital upload
| Field | Source |
|---|---|
| Hospital name | `uploaded_by_hospital_id` |
| Uploading staff identity | `uploaded_by_staff_id` (name + role) |
| Upload timestamp | `created_at` (server) |
| Document category | form |
| Verification status | `hospital_verified` (server-set) |

- [ ] Patient notified + timeline event "Lab report received / Prescription added"
- [ ] Shown in patient records with a "From *Hospital*" badge

## Disputes
- [ ] Patient clicks "Report incorrect" → reason → `record_disputes` (status `open`), record status → `disputed`
- [ ] Hospital sees disputes in `/hospital/disputes`; can respond, correct (upload replacement) or withdraw
- [ ] Notifications both ways; all actions logged

## Acceptance criteria
- Staff without `can_upload_records` or without active permission get 403
- Metadata cannot be forged by the client (set server-side)
