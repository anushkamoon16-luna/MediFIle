# MediFile

MediFile is a React, Vite, TypeScript, Supabase, PostgreSQL and Edge Functions healthcare records platform.

## Separate project areas

- `frontend/` — frontend documentation and browser demo data
- `backend/` — backend documentation and server environment variables
- `database/` — database documentation, seed data and DB environment variables
- `src/` — runnable React application
- `supabase/migrations/` — PostgreSQL schema, RLS and RPC migrations
- `supabase/functions/` — server-side Supabase Edge Functions

## Environment files

- Frontend: `frontend/.env.example`
- Backend: `backend/.env.example`
- Database: `database/.env.example`
- Root template: `.env.example`

Never place `SUPABASE_SERVICE_ROLE_KEY`, SMS provider keys or Aadhaar provider keys in `frontend/`, `src/`, or any `VITE_*` variable.

## Run locally

```powershell
npm install
npm run dev
npm run build
npm run test
npm run lint
```

Open `http://localhost:5173`.

## Supabase setup

Start Docker Desktop, then:

```powershell
npx supabase start
npm run db:reset
npm run db:types
npx supabase functions serve
```

## Security

- Hospitals require explicit patient approval for record access.
- Private storage uses short-lived signed URLs.
- Record access and decisions are logged in `access_logs`.
- Full Aadhaar numbers are never stored.
- Dashboard data is browser-local demo data until authentication and database services are connected.
