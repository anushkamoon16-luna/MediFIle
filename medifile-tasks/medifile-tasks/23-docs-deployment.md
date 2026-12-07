# Task 23 — Seed Data, Documentation & Deployment

**Phase:** Release · **Depends on:** all

## A. Seed data (`supabase/seed.sql`)
- [ ] 1 platform admin
- [ ] 2 patients (e.g. `@anushka16`, `@rahul_k`) with a child dependant, history, meds, appointments
- [ ] 1 verified hospital (admin + doctor + nurse + lab tech), 1 pending hospital
- [ ] Sample access request (pending), active permission, expired permission, logs, notifications
- [ ] Clearly marked **demo-only** passwords; local test phone numbers configured in `config.toml` (`[auth.sms.test_otp]`)

## B. README.md
- [ ] Overview & feature list
- [ ] Prerequisites: Node 20+, Supabase CLI, Docker (for local Supabase)
- [ ] Local setup:
  ```bash
  npm install
  cp .env.example .env.local
  npx supabase start          # prints local URL + anon key
  npx supabase db reset       # migrations + seed
  npx supabase functions serve
  npm run dev
  ```
- [ ] Cloud Supabase: create project → `supabase link` → `supabase db push` → `supabase functions deploy` → `supabase secrets set ...`
- [ ] Enable phone auth + SMS provider; set Site URL & redirect URLs
- [ ] Enable `pg_cron` for expiry/reminders
- [ ] Env var table (frontend vs function-only)
- [ ] Architecture & security model explanation
- [ ] **Aadhaar integration note**: not operational; requires licensed AUA/KUA via UIDAI; interface in `aadhaar-verify`
- [ ] Testing instructions; demo accounts

## C. Deployment
- [ ] Vercel: framework Vite, build `npm run build`, output `dist`, env vars `VITE_*` only
- [ ] `vercel.json` SPA rewrite: `{ "rewrites": [{ "source": "/(.*)", "destination": "/" }] }`
- [ ] Security headers (CSP, X-Frame-Options, Referrer-Policy)

## D. Final checklist
- [ ] `npm run build` with zero TS errors
- [ ] No missing imports / broken routes (click through every sidebar link)
- [ ] All table/column names in services match generated types
- [ ] grep for `service_role` / `getPublicUrl` in `src/` returns nothing
- [ ] Loading, empty and error states on every page
- [ ] Mobile layout checked
