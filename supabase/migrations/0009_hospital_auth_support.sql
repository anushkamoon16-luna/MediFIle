-- Add role values required for hospital authentication.
-- Policy creation is intentionally handled in a separate migration.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'doctor';
ALTER TYPE public.staff_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.staff_role ADD VALUE IF NOT EXISTS 'receptionist';
ALTER TYPE public.staff_role ADD VALUE IF NOT EXISTS 'paramedical';
