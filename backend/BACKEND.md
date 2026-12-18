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
- Doctor registration remains pending with the patient role until an active administrator at a verified hospital approves and links the doctor through the `link_doctor_to_hospital` RPC. Clients cannot write doctor verification fields or assign account roles directly.
- Doctor appointment access requires a verified doctor profile; patient medical-record access additionally requires active consent.
- Aadhaar verification must remain unavailable until a licensed UIDAI integration exists.
