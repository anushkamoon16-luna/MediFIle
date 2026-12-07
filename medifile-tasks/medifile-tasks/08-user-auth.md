# Task 08 — User Registration & Authentication

**Phase:** User · **Depends on:** 03, 04, 06

## Goal
Real Supabase Auth with OTP, unique usernames and an honest identity-verification flow.

## Registration form (multi-step)
1. **Personal** — Full name, DOB, gender
2. **Contact** — Mobile (E.164, +91 default), email (optional)
3. **Username** — live availability check (debounced 400ms) via `check_username_available`; shows `@username`
4. **Security** — password (min 8, strength meter) — or passwordless OTP
5. **OTP verification** — `supabase.auth.signInWithOtp({ phone })` → `verifyOtp` (requires SMS provider in Supabase dashboard); email OTP fallback

## Subtasks
- [ ] zod schemas for each step; age validation on DOB
- [ ] On successful verification → `claim_username` + update `profiles`
- [ ] `AuthContext` — session, profile, role, staff memberships; `onAuthStateChange` listener
- [ ] `ProtectedRoute` checks role (`patient`, `hospital_staff`, `platform_admin`)
- [ ] Login: phone+OTP or email+password; "Forgot password" via `resetPasswordForEmail`
- [ ] Logout clears session and cached queries
- [ ] Session: auto-refresh tokens; idle timeout (e.g. 30 min) prompt
- [ ] **Username change** — Settings page → `request_username_change` (cooldown, history kept, old handle reserved 90 days)

## Identity verification
- [ ] Page `/app/verify-identity` with two options:
  - **Aadhaar OTP — "Coming soon"** card. Calls `aadhaar-verify` stub; UI explains it needs a licensed UIDAI AUA/KUA partner. Store only `aadhaar_last4` if ever collected.
  - **Alternative: document review** — upload a government ID (PAN, passport, voter ID, driving licence) to `identity-documents` → status `pending_review` → platform admin approves
- [ ] Badge on profile: Unverified / Pending / Verified

## Acceptance criteria
- Duplicate username (any case) blocked in UI and DB
- OTP is real (Supabase); no hard-coded codes outside local dev test numbers documented in README
- Full Aadhaar number never reaches the database
