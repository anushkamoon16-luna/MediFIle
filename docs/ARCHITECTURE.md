# MediFile frontend architecture

## Routes

- `/` public landing page
- `/login` and `/register` patient authentication
- `/hospital/login` and `/hospital/register` hospital entry flows
- `/app` dashboard overview
- `/app/records` medical records table
- `/app/medications`, `/app/allergies`, `/app/conditions`, `/app/history` health pages
- `/app/shared-access` access management
- `/app/profile` patient profile

## Frontend boundaries

- `src/pages` contains route pages.
- `src/components` contains reusable UI.
- `src/services` contains data-access adapters.
- `src/lib/supabase.ts` is the only browser Supabase client.
- `src/types/database.ts` should be generated from the active Supabase project.

## Demo state

The dashboard currently uses frontend demo records. It is intentionally independent of Supabase until credentials and migrations are configured. Replace `src/services/medicalRecords.ts` with authenticated queries and signed-storage requests before production use.

## Security

- The browser must use only `VITE_SUPABASE_ANON_KEY`.
- Never import `SUPABASE_SERVICE_ROLE_KEY` or provider secrets into `src`.
- Medical records remain private and access must be enforced through RLS and short-lived signed URLs.
- Username changes and Aadhaar workflows require the server functions defined in the task files.
- Every record access must insert an append-only `access_logs` row.
