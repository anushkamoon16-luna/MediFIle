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

## Migration recovery and deployment
- Migrations 0044, 0045, and 0046 were reconstructed from their stored SQL statements in the isolated staging database's `supabase_migrations.schema_migrations` history.
- The recovered statements have not been executed during recovery. The original file-level comments and formatting are not stored in the migration history.
- Migrations 0047–0051 were applied to the configured hosted project in order after review and explicit approval. Remote migration status was verified afterward.
- No frontend or Edge Function deployment was performed.

## Patient feature schema prerequisites
- `0047_secure_doctor_registration.sql` adds doctor verification metadata and restricts active doctor hospital membership, appointment assignment, and clinical access to verified doctors. Existing active doctor staff rows without verified profiles are deactivated.
- `0048_allow_hospital_registration_without_documents.sql` allows registration without documents but leaves hospitals pending with staff record permissions disabled until approval.
- `0049_expand_daily_symptom_tracking.sql` is empty and has no schema/data effects.
- `0050_expand_daily_symptom_sections.sql` adds the temperature, digestion, and other-activity fields and an authenticated, owner-bound daily-symptom save RPC.
- `0051_medication_weekday_schedules.sql` adds medication weekdays; existing medications default to all seven days.
- These migrations are present in hosted migration history. No medical records or patient profiles were deleted.
