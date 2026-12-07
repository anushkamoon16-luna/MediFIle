# MediFile — Hospital & Doctor Module Tasks

**Context:** The Patient Module is already built (React, Vite, TypeScript, Tailwind, Supabase, RLS, React Router). These tasks add the **Hospital Module** and **Doctor Module** to the same app. Do not create a new app and do not replace the Patient Module.

> This folder is separate from `medifile-tasks/`. Where the two overlap (hospital registration, access, staff), this folder wins because the Patient Module is already done.

## How to use
Work **one phase at a time**. Do not start the next phase until the current one passes its acceptance criteria. Explain every migration before applying it.

| # | Task | Phase | Depends on |
|---|------|-------|-----------|
| 01 | [Existing project analysis](01-phase1-project-analysis.md) | 1 | — |
| 02 | [Database migrations plan](02-database-migrations.md) | 1–2 | 01 |
| 03 | [Hospital authentication & role routing](03-hospital-auth.md) | 2 | 01, 02 |
| 04 | [Hospital dashboard](04-hospital-dashboard.md) | 3 | 03 |
| 05 | [Patient directory & patient profile](05-patient-directory.md) | 3 | 04 |
| 06 | [Add hospital record](06-add-hospital-record.md) | 3 | 05 |
| 07 | [Appointment management](07-appointments.md) | 3 | 05 |
| 08 | [Staff management (doctors, nurses, paramedical)](08-staff-management.md) | 4 | 03 |
| 09 | [Hospital profile & verification](09-hospital-profile.md) | 4 | 03 |
| 10 | [Doctor registration, login & hospital linking](10-doctor-auth-linking.md) | 5 | 08 |
| 11 | [Doctor dashboard, My Patients, Doctor profile](11-doctor-module.md) | 5 | 10 |
| 12 | [Appointment assignment (auto and manual)](12-appointment-assignment.md) | 6 | 07, 10 |
| 13 | [QR / access code & patient consent](13-qr-and-consent.md) | 6 | 05 |
| 14 | [Sharing expiry, renewal & revocation](14-sharing-expiry.md) | 6 | 13 |
| 15 | [Notifications](15-notifications.md) | 6 | 07, 10, 14 |
| 16 | [Testing & RLS verification](16-testing.md) | 7 | All |

## Roles
| Role | Scope |
|---|---|
| Patient | Existing. Own records and sharing permissions |
| Hospital staff | Admin, Manager, Receptionist, Nurse, Paramedical. Individual accounts, permissions by role |
| Doctor | Independent account, can link to multiple hospitals |

## Global rules (every task)
1. Never expose service-role / secret keys in frontend code; only the anon/publishable key.
2. Inspect existing migrations and `database.ts` types **before** changing tables. Never recreate existing tables.
3. Never overwrite an applied migration. Add new, numbered migrations.
4. RLS on every table with sensitive data. Check: user, role, hospital membership, staff permission, patient consent, active duration, ownership.
5. Hospital and doctor access to patient records requires an **active patient permission**. QR scan alone grants nothing.
6. Doctors see only patients assigned to them through a hospital workflow.
7. Log every record access and permission change.
8. No hardcoded dashboard statistics. No fake data as production data.
9. Keep the existing visual identity. Reuse components. Keep code beginner-friendly.
10. No unrelated UI or database changes.
