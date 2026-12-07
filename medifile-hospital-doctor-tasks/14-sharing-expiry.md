# Task 14 — Sharing Expiry, Renewal & Revocation (Phase 6)

**Depends on:** 13

## Example flow
Aakriti shares records with Hospital X for 7 days. On **day 6**, both patient and hospital receive an expiry notification. Patient chooses:

**Option 1 — End sharing:** patient confirms → system schedules revocation **after one hour** → then hospital and its doctors lose access.

**Option 2 — Continue sharing:** patient picks a new duration → permission expiry updated → hospital notified of the new expiry.

## Subtasks
- [ ] Scheduled job (pg_cron or Supabase scheduled function) every few minutes: send expiry warnings (e.g. 24h before expiry or per rule above), apply scheduled revocations, mark expired
- [ ] Columns: `scheduled_revoke_at`, `renewed_at`, `renewal_count`
- [ ] RPCs `end_sharing(permission_id)` and `renew_sharing(permission_id, new_expiry)` — patient only
- [ ] Access function treats access as valid only when `status = active AND now() < expires_at AND (scheduled_revoke_at IS NULL OR now() < scheduled_revoke_at)`
- [ ] Patient UI: expiry notification actions (End / Continue)
- [ ] Hospital UI: expiry banner and countdown; locked state after expiry

## Rules
- Hospital and doctors **cannot** extend permissions
- Patient can revoke immediately at any time
- Every permission change is logged
- Expired access never works, even if the cron job is late (checked at query time)
- Long-term extended sharing is a future workflow (out of scope)

## Acceptance criteria
- Expired permission returns zero rows
- One-hour delayed revocation works and is cancellable by the patient before it fires
