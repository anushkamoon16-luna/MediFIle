# Task 10 — Medical Records Management

**Phase:** User · **Depends on:** 05, 08

## Goal
Upload, organise, preview, download and delete medical documents.

## Categories
Blood test · Prescription · X-ray · MRI · CT scan · Ultrasound · Discharge summary · Vaccination · Medical certificate · Other

## Subtasks
- [ ] **Upload modal** — dropzone (PDF/JPG/PNG/WebP ≤ 10 MB), category, title, description, record date, owner (self or family member), progress bar
- [ ] **Duplicate detection** — compute SHA-256; if a record with same hash exists for the owner, warn "Possible duplicate of *X* uploaded on *date*" with Continue/Cancel
- [ ] Insert `medical_records` row → upload to `medical-records/{owner}/{member|self}/{id}.{ext}`; roll back row if upload fails
- [ ] **Records list** `/app/records` — grid/list toggle; shows category badge, upload date, source (Self / Hospital name), verification status
- [ ] **Search** (title, description), **filter** by category & family member, **sort** by upload date asc/desc
- [ ] **Preview** — PDF in `<iframe>`/`<object>` and images inline using signed URL
- [ ] **Download** — signed URL with `download` option
- [ ] **Delete** — confirm dialog; soft delete (`deleted_at`) + remove storage object; hospital-uploaded records can be hidden but are flagged in audit
- [ ] **Edit metadata** (title, description, category)
- [ ] **Report issue** on hospital-uploaded records → `record_disputes` (Task 19)
- [ ] Timeline event + notification on upload

## Acceptance criteria
- No public URLs; signed URLs expire
- Search/filter/sort run server-side with pagination
- Wrong file type/size shows a clear error
