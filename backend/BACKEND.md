# MediFile Backend

Backend permission logic lives in `supabase/functions/` and PostgreSQL RPC functions in `supabase/migrations/`.

## Server-only secrets
- `SUPABASE_SERVICE_ROLE_KEY`
- SMS provider keys
- Future UIDAI/AUA provider keys

Never expose these values in `src/`, `VITE_*`, frontend files, logs, or browser storage.

## Rules
- Verify caller JWT and role.
- Do not return signed URLs without a permission and ownership check.
- Log record views and access decisions.
- Hospital upload and access operations must use Edge Functions or RPCs.
- Aadhaar verification must remain unavailable until a licensed UIDAI integration exists.
