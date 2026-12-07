# Task 22 — Testing

**Phase:** QA · **Depends on:** all features

## Layers
- **DB / RLS:** pgTAP in `supabase/tests/*.sql` (`npx supabase test db`)
- **Edge Functions:** Deno tests in `supabase/functions/*/test.ts`
- **Frontend:** Vitest + React Testing Library
- **E2E (optional):** Playwright against local Supabase

## Test scenarios
| # | Scenario | Expected |
|---|---|---|
| 1 | User registration | Profile + username created |
| 2 | Duplicate username (`@Anushka16` vs `@anushka16`) | Rejected |
| 3 | User login (OTP / password) | Session established |
| 4 | Medical document upload | Row + private file; duplicate warning on same hash |
| 5 | Medical record retrieval | Owner gets signed URL |
| 6 | Hospital registration | Status `pending` |
| 7 | Hospital verification | Only platform admin can approve |
| 8 | Patient search | Minimal fields only; logged |
| 9 | Access request creation | Patient notified |
| 10 | Patient approval | Permission active; hospital can view scoped records |
| 11 | Patient rejection | No permission; hospital notified |
| 12 | Temporary access expiration | After `expires_at` → 0 rows |
| 13 | Access revocation | Immediate loss of access |
| 14 | Unauthorised access: change patient ID in URL | 0 rows / 403 |
| 15 | Unauthorised access: change record ID in `get-record-url` | 403 |
| 16 | Out-of-scope category (approved blood tests, request MRI) | 403 |
| 17 | Hospital document upload | Metadata set server-side; patient notified |
| 18 | Roles: nurse uploads / lab tech views / admin views records | All denied per matrix |
| 19 | Disabled staff | All calls denied |
| 20 | Unverified hospital | Cannot search or request |
| 21 | Patient A reads Patient B's records/family | Denied |
| 22 | Direct storage download by hospital | Denied |
| 23 | `access_logs` UPDATE/DELETE | Denied |
| 24 | QR token reveals no health data; old token invalid after regen | Pass |

## Subtasks
- [ ] Seed test users per role in test setup
- [ ] Helper to impersonate a JWT in pgTAP (`set request.jwt.claims`)
- [ ] Document `npm test` and `npx supabase test db` in README
