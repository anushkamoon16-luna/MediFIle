# MediFile — Task Breakdown

> **Your Health. Your Records. Your Control.**

This folder breaks the MediFile spec into ordered tasks you can build one at a time. Each file has the **goal, dependencies, subtasks (checklist), files to create and acceptance criteria**.

## Stack

React + Vite + TypeScript · Tailwind CSS · React Router DOM · Lucide React · Framer Motion · Supabase (PostgreSQL, Auth, Storage, Edge Functions) · Vercel

## Task order

| # | Task | Phase | Depends on |
|---|------|-------|-----------|
| 01 | [Project setup & folder structure](01-project-setup.md) | Foundation | — |
| 02 | [Design system & reusable components](02-design-system.md) | Foundation | 01 |
| 03 | [Database schema & migrations](03-database-schema.md) | Backend | 01 |
| 04 | [Row Level Security & RBAC](04-rls-security.md) | Backend | 03 |
| 05 | [Private storage buckets](05-storage.md) | Backend | 03, 04 |
| 06 | [Edge Functions (server-side operations)](06-edge-functions.md) | Backend | 03, 04, 05 |
| 07 | [Landing page](07-landing-page.md) | Frontend | 02 |
| 08 | [User registration & authentication](08-user-auth.md) | User | 03, 04, 06 |
| 09 | [User dashboard](09-user-dashboard.md) | User | 08 |
| 10 | [Medical records management](10-medical-records.md) | User | 05, 08 |
| 11 | [Medical history & timeline](11-medical-history-timeline.md) | User | 08 |
| 12 | [Family profiles](12-family-profiles.md) | User | 10, 11 |
| 13 | [Hospital access management (patient side)](13-user-access-management.md) | User | 06, 10 |
| 14 | [Notifications](14-notifications.md) | Shared | 03, 06 |
| 15 | [Digital MediFile card + QR](15-medifile-card.md) | User | 08 |
| 16 | [Hospital registration & platform admin verification](16-hospital-registration.md) | Hospital | 05, 06 |
| 17 | [Hospital dashboard & patient search](17-hospital-dashboard-search.md) | Hospital | 16 |
| 18 | [Patient access requests (hospital side)](18-hospital-access-requests.md) | Hospital | 13, 17 |
| 19 | [Hospital document upload & disputes](19-hospital-uploads.md) | Hospital | 18 |
| 20 | [Hospital staff management (RBAC)](20-staff-management.md) | Hospital | 16 |
| 21 | [Emergency access](21-emergency-access.md) | Security | 18, 20 |
| 22 | [Testing](22-testing.md) | QA | All |
| 23 | [Seed data, docs & deployment](23-docs-deployment.md) | Release | All |

## Non-negotiable rules (apply to every task)

- A **username never grants access** to medical records.
- Hospitals never see records without **patient approval**, enforced in **RLS / backend**, not by hiding buttons.
- Storage files are **private**; access only via short-lived **signed URLs**.
- **Service-role key never in the frontend.**
- **Every record access is logged** in `access_logs`.
- Hospital staff use **individual accounts**; hospital admins do **not** get automatic patient access.
- **No fake Aadhaar / UIDAI verification.** Build a clearly labelled integration interface only. Never store full Aadhaar numbers.
- No placeholder buttons. Handle **loading, empty and error** states everywhere.

## Definition of done (whole project)

- [ ] `npm install && npm run dev` runs locally
- [ ] All migrations apply cleanly to a fresh Supabase project
- [ ] All test scenarios in Task 22 pass
- [ ] README covers Supabase setup, env vars and run commands
- [ ] No missing imports, broken routes or wrong table references
