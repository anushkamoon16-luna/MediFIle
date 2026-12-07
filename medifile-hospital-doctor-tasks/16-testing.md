# Task 16 — Testing & RLS Verification (Phase 7)

**Depends on:** all phases. Each phase is also tested when it is built.

## Scenarios
| # | Scenario | Expected |
|---|---|---|
| 1 | Patient login (existing) | Unchanged behaviour |
| 2 | Hospital registration and login | Status pending, limited access |
| 3 | Hospital verification by platform admin | Status verified, badge appears, hospital cannot self-verify |
| 4 | Doctor registration and login | Routed to `/doctor` |
| 5 | Staff linking: request, approve, reject, invite | Employment row created only on approval |
| 6 | Doctor linked to two hospitals | Two separate employment records, data isolated |
| 7 | Appointment creation by receptionist | Pending, notifications sent, no clinical data |
| 8 | Auto assignment, two doctors accept at once | Exactly one wins; others notified |
| 9 | Manual assignment, accept and reject | Correct status and notifications |
| 10 | Admission separate from appointment | Separate rows and workflows |
| 11 | QR scan without permission | Identifies patient only; no records |
| 12 | Patient grants access; hospital views permitted categories only | Out-of-scope category denied |
| 13 | Doctor access: assigned vs unassigned patient | Unassigned returns zero rows |
| 14 | Hospital adds record | Metadata server-set; patient sees it on timeline |
| 15 | Permission expiry | Zero rows after expiry; warning sent beforehand |
| 16 | Revocation: immediate and 1-hour scheduled | Access lost at the right time |
| 17 | Hospital/doctor tries to extend permission | Denied |
| 18 | Cross-hospital isolation: staff A reads hospital B data | Denied everywhere |
| 19 | Change patient/record ID in URL or API | Denied |
| 20 | Role matrix: receptionist, nurse, paramedical, manager, admin | Each limited to their rights; admin has no automatic patient access |
| 21 | Disabled staff / unlinked doctor | All calls denied immediately |
| 22 | Audit log completeness | Every access and permission change logged |
| 23 | Dashboard numbers | Match database; zero state for new hospital |
| 24 | Notifications | Role-specific, no sensitive data |

## How
- SQL/pgTAP tests impersonating JWTs for each role
- Vitest for services and components
- Manual end-to-end checklist across patient, hospital and doctor accounts
- Final: `npm run build` has no TypeScript errors; no `service_role` in `src/`; every sidebar link works
