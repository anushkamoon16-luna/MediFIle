# Task 06 — Edge Functions & Backend RPCs

**Phase:** Backend · **Depends on:** 03, 04, 05

## Goal
Implement all permission-sensitive operations server-side.

## Postgres RPCs (`0009_functions_rpc.sql`)
| Function | Purpose |
|---|---|
| `check_username_available(text)` | Returns bool; normalises case |
| `claim_username(text)` | Inserts into `usernames` for current user |
| `request_username_change(new text, reason text)` | Creates change request (cooldown e.g. 30 days) |
| `search_patient(username text)` | Staff only; returns **minimal** info: masked name (e.g. "Anushka S."), username, birth year, gender. Logs `patient_search` |
| `create_access_request(patient, purpose, categories[], hours, family_member_id)` | Staff with `can_request_access`; verified hospital; rate-limited; notifies patient |
| `respond_access_request(request_id, approve bool, hours int, categories[], record_ids[])` | Patient/guardian only; creates `access_permissions`; notifies hospital; logs |
| `revoke_access(permission_id)` | Patient/guardian; notifies hospital; logs |
| `expire_access_permissions()` | Marks expired + notifies; scheduled via `pg_cron` every 5 min |
| `log_access(...)` | Internal insert into `access_logs` |

## Edge Functions (`supabase/functions/`)
| Function | Why server-side |
|---|---|
| `get-record-url` | Verifies `hospital_can_view_record` or ownership → logs `record_viewed` → returns signed URL |
| `hospital-upload-record` | Validates staff + active permission, stores file, sets hospital metadata & `hospital_verified`, notifies patient |
| `register-hospital` | Creates hospital + admin staff row atomically (status `pending`) |
| `verify-hospital` | Platform admin approves/rejects |
| `manage-staff` | Hospital admin invites/creates staff via `auth.admin.inviteUserByEmail` (needs service role) |
| `resolve-qr` | Decodes signed QR token → username (no records) |
| `aadhaar-verify` | **Stub** returning `501 Not Implemented` with docs on UIDAI/AUA requirements |
| `send-reminders` | Medication & appointment reminders (cron) |

## Shared code (`supabase/functions/_shared/`)
`cors.ts`, `supabaseAdmin.ts` (service role from `Deno.env`), `auth.ts` (get caller from JWT), `validate.ts` (zod), `errors.ts`

## Frontend services (`src/services/`)
`authService`, `usernameService`, `recordsService`, `historyService`, `familyService`, `accessService`, `notificationService`, `hospitalService`, `staffService`, `adminService` — each wraps RPC/Edge calls with typed returns and error mapping.

## Acceptance criteria
- Every function verifies the caller's JWT and role
- Every record read/upload/approve/reject/revoke writes `access_logs`
- `supabase functions serve` runs all functions locally
