# MediFile Frontend

The runnable frontend is in `src/`.

## Ownership
- Pages and dashboard routes: `src/pages/`
- Shared components: `src/components/`
- Browser-safe Supabase client: `src/lib/supabase.ts`
- Typed API adapters: `src/services/`
- Public environment variables only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

## Routes
- Public: `/`, `/login`, `/register`, `/hospital/login`, `/hospital/register`
- User dashboard: `/app`, `/app/records`, `/app/medications`, `/app/allergies`, `/app/conditions`, `/app/symptoms`, `/app/history`, `/app/shared-access`, `/app/appointments`, `/app/card`, `/app/notifications`, `/app/profile`

## Data rule
Frontend files must consume API/service functions. They must not contain the Supabase service-role key or direct privileged database operations.
