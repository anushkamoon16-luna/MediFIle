# Task 01 — Existing Project Analysis (Phase 1)

**Rule:** read-only. No unnecessary modifications.

## Inspect
- [ ] Folder structure (`src/pages`, `components`, `contexts`, `services`, `hooks`, `types`)
- [ ] Patient Module pages, routes and navigation
- [ ] Supabase client setup and env usage (`VITE_SUPABASE_*`)
- [ ] All files in `supabase/migrations/` (order, naming, which are applied)
- [ ] `src/types/database.ts`
- [ ] Auth: how sign-up, login, session and roles work today (`AuthContext`, `ProtectedRoute`)
- [ ] Existing RLS policies and helper functions
- [ ] Storage buckets and policies
- [ ] Reusable components (Button, Card, Table, Modal, Badge, Sidebar, Toast, etc.)

## Existing tables to examine (do not recreate)
`profiles`, `hospitals`, `medical_records`, `access_requests`, `access_permissions`, `hospital_verifications`, `prescriptions`, `timeline_events` (and `notifications`, `appointments` if present)

For each table record: columns, types, constraints, FKs, indexes, RLS policies.

## Deliverable: `ANALYSIS.md` containing
1. Architecture summary
2. Table inventory (existing vs. missing)
3. How roles are stored today and what must change for Hospital staff and Doctor
4. Existing patient appointment table vs. hospital appointments (conflict check)
5. Existing notification mechanism and whether it can carry hospital/doctor types
6. Reusable components list
7. Gaps and risks (missing relationships, policies that would block new modules)
8. Proposed migration list (feeds Task 02)

## Acceptance criteria
- No files changed except `ANALYSIS.md`
- Every table in the requirements is marked **exists / extend / create**
