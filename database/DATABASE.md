# MediFile Database

SQL migrations are stored in `supabase/migrations/`.

## Security
- Row Level Security must remain enabled on every table.
- Patient access is owner/dependent-only.
- Hospital access requires active time-limited permissions.
- `access_logs` is append-only.
- No full Aadhaar number is stored.

## Commands
- `npm run db:reset`
- `npm run db:types`

A fresh local database should apply migrations in filename order.
