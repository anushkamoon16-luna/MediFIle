# Database setup checklist

## Completed locally
- Docker and the local Supabase stack are running.
- All migrations 0001 through 0008 apply successfully.
- Local seed data has been applied.
- Supabase TypeScript types were generated at `src/types/database.ts`.
- Core tables exist.
- All private storage buckets have `public=false`.
- Append-only access log triggers exist.
- A daily symptom unique index exists.
- The login page loads with the local Supabase public configuration.

## For future restart
```powershell
cd C:\Users\ANUSHKA\Downloads\medifile-tasks\medifile
npx supabase start
npm run dev
```

Open:
- Studio: `http://127.0.0.1:54323`
- API: `http://127.0.0.1:54321`
- App: `http://localhost:5173`

## Hosted Supabase
For hosted use, create a Supabase project and provide:
- Project URL
- Anon/publishable key
- Service-role key only for server/Edge Functions

Never place the service-role key in `VITE_*` variables or `src/`.
