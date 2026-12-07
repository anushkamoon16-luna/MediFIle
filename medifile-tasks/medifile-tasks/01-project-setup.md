# Task 01 — Project Setup & Folder Structure

**Phase:** Foundation · **Depends on:** — · **Blocks:** everything

## Goal
Scaffold a runnable React + Vite + TypeScript project wired to Supabase via environment variables.

## Subtasks
- [ ] `npm create vite@latest medifile -- --template react-ts`
- [ ] Install deps:
  ```bash
  npm i react-router-dom @supabase/supabase-js lucide-react framer-motion qrcode.react html5-qrcode zod react-hook-form @hookform/resolvers date-fns clsx
  npm i -D tailwindcss postcss autoprefixer @types/node vitest @testing-library/react @testing-library/jest-dom jsdom
  npx tailwindcss init -p --ts
  ```
- [ ] Install Supabase CLI (`npm i -D supabase`) and run `npx supabase init`
- [ ] Configure path alias `@/` → `src/` in `tsconfig.json` and `vite.config.ts`
- [ ] Create `src/lib/supabase.ts` — single client using `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`; throw a clear error if missing
- [ ] Create `.env.example`
- [ ] Add `.gitignore` entries for `.env`, `.env.local`, `supabase/.temp`
- [ ] Set up router skeleton in `App.tsx` with public, user, hospital and platform-admin route groups + 404 page
- [ ] Add `npm` scripts: `dev`, `build`, `preview`, `test`, `lint`, `db:reset`, `db:types` (`supabase gen types typescript --local > src/types/database.ts`)

## Folder structure
```
medifile/
├── public/ (logo.svg, assets/)
├── src/
│   ├── components/ {common, dashboard, forms, layout}
│   ├── pages/ {landing, auth, user, hospital, admin}
│   ├── hooks/ contexts/ services/ lib/ types/ utils/
│   ├── App.tsx  main.tsx  index.css
├── supabase/
│   ├── migrations/  functions/  seed.sql  config.toml
├── tests/
├── .env.example  package.json  tsconfig.json  vite.config.ts  tailwind.config.ts  vercel.json  README.md
```

## `.env.example`
```env
# Frontend (public — safe for browser)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_APP_URL=http://localhost:5173

# Edge Functions only — NEVER prefix with VITE_
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SMS_PROVIDER_API_KEY=            # for phone OTP (Twilio / MSG91 etc.)
AADHAAR_PROVIDER_API_KEY=        # future integration — not operational
```

## Acceptance criteria
- `npm run dev` serves a blank app with working routes
- Missing env vars produce a readable error, not a white screen
- No secret appears in any file under `src/`
