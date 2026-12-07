# Task 13 — Hospital Access Management (Patient Side)

**Phase:** User · **Depends on:** 06, 10

## Goal
Patients control exactly who sees what, and for how long.

## Pages
### `/app/access/requests` — Pending
- [ ] List: hospital name, verified badge, requesting staff role, purpose, categories, requested duration, for whom (self/dependant), received time
- [ ] **Review modal**:
  - Hospital details (name, address, registration number, verified date)
  - Requested categories (pre-checked, can untick)
  - **Select specific records** (optional) within those categories
  - **Set duration**: 1h, 6h, 24h, 3d, 7d, 30d, custom (max 90d)
  - Approve / Reject (optional reason)
- [ ] Calls `respond_access_request` RPC

### `/app/access/active` — Active permissions
- [ ] Cards: hospital, categories/records, granted at, expires in (countdown)
- [ ] **Revoke** → confirm → `revoke_access`

### `/app/access/history` — Full history
- [ ] Table of all requests + permissions + every `access_logs` entry (viewed record X at time, by staff role, from hospital)
- [ ] Filter by hospital, action, date range; export CSV

## Acceptance criteria
- Approve/reject/revoke only via backend RPC (RLS blocks direct UPDATE)
- After revoke, hospital loses access instantly (verified by test)
- Expired permissions move to history automatically
