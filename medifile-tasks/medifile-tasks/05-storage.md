# Task 05 — Private Storage Buckets

**Phase:** Backend · **Depends on:** 03, 04

## Goal
Store files privately and serve them only through short-lived signed URLs after a permission check.

## Buckets (`0008_storage.sql`)
| Bucket | Public | Path convention | Limits |
|---|---|---|---|
| `medical-records` | **false** | `{owner_profile_id}/{family_member_id or 'self'}/{record_id}.{ext}` | 10 MB; pdf, jpeg, png, webp |
| `hospital-verification` | **false** | `{hospital_id}/{uuid}.{ext}` | 10 MB; pdf, jpeg, png |
| `identity-documents` | **false** | `{profile_id}/{uuid}.{ext}` | 5 MB |
| `avatars` | **false** | `{profile_id}.{ext}` | 2 MB; images |

## Subtasks
- [ ] Create buckets with `file_size_limit` and `allowed_mime_types`
- [ ] `storage.objects` policies:
  - Patient: read/write/delete under own folder prefix
  - Hospital: **no direct read** — files fetched via Edge Function `get-record-url`
  - Platform admin: read `hospital-verification` and `identity-documents`
- [ ] Client-side validation (type, size) **plus** server-side check in bucket config
- [ ] Compute SHA-256 in browser (`crypto.subtle.digest`) before upload for duplicate detection
- [ ] Signed URL expiry: 60–300 seconds

## Acceptance criteria
- No `getPublicUrl` used anywhere in the codebase
- Uploading a `.exe` or a 20 MB file is rejected by both client and server
- A hospital user calling `storage.from('medical-records').download()` directly is denied
