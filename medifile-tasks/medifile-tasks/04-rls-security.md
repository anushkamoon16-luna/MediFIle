# Task 04 — Row Level Security & Role-Based Access Control

**Phase:** Backend · **Depends on:** 03

## Goal
Enforce every permission rule in the database so the frontend can't bypass it.

## Helper functions (`SECURITY DEFINER`, `set search_path = public`)
- `is_platform_admin()` → bool
- `current_staff_hospital_ids()` → setof uuid (active staff only, hospital `verified`)
- `has_staff_permission(hospital_id, perm text)` → bool
- `is_guardian_of(family_member_id)` → bool
- `hospital_can_view_record(record_id)` → bool — true only if an `access_permissions` row is **active**, `now() between starts_at and expires_at`, hospital matches caller's active staff hospital, staff has `can_view_records`, and the record's category is in `categories` (and in `record_ids` when set)

## Policies (summary)
| Table | Patient | Hospital staff | Platform admin |
|---|---|---|---|
| profiles | own row R/W | ❌ (search via RPC only) | R |
| usernames | own R; insert own | ❌ direct | R |
| medical_records | own + dependants CRUD | SELECT only if `hospital_can_view_record`; INSERT only with active permission + `can_upload_records` | ❌ |
| medical_history / health_profile | own + dependants | SELECT with active permission covering `history` | ❌ |
| family_members | guardian CRUD | ❌ | ❌ |
| access_requests | SELECT own; UPDATE status via RPC | INSERT/SELECT own hospital's | R |
| access_permissions | SELECT own; revoke via RPC | SELECT own hospital's | R |
| access_logs | SELECT own | SELECT own hospital's | R |
| notifications | own R + mark read | own R | own |
| hospitals | R verified (name/city only) | own hospital R/W (not status) | R/W status |
| hospital_staff | ❌ | same hospital R; admin W | R |

## Rules to encode
- [ ] Enable RLS on **every** table; default deny
- [ ] Hospital admins have **no** implicit patient access (they need the same permission rows)
- [ ] Disabled staff (`is_active=false`) lose all access immediately
- [ ] Unverified/suspended hospitals cannot request or view anything
- [ ] Status changes (approve/reject/revoke) only through RPCs that also write `access_logs`
- [ ] `access_logs` insert only via `SECURITY DEFINER` functions
- [ ] Patients cannot set `verification_status = 'hospital_verified'` on their own uploads

## Acceptance criteria
- A staff user querying `medical_records` with a guessed `id` gets **0 rows** without permission
- Expired permission (`expires_at < now()`) returns 0 rows with no cron needed
- pgTAP or SQL tests in `supabase/tests/` cover each policy
