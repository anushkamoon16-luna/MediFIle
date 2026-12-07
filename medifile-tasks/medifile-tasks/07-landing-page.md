# Task 07 — Landing Page

**Phase:** Frontend · **Depends on:** 02

## Goal
A professional public landing page with separate entry points for users and hospitals.

## Sections (`src/pages/landing/`)
- [ ] **Navbar** — logo, links (How it works, Features, For Hospitals, Security), "Log in" dropdown (User / Hospital), "Get Started"
- [ ] **Hero** — H1 "Your Health. Your Records. Your Control.", short description, Get Started (→ `/register`) + "For Hospitals" (→ `/hospital/register`), product illustration/mock dashboard
- [ ] **How MediFile Works** — 4 steps: Create account → Upload records → Hospital requests access → You approve
- [ ] **Features** — Secure storage, Consent-based sharing, Timeline, Family profiles, MediFile card, Reminders
- [ ] **For Users / For Hospitals** — two side-by-side info blocks with CTAs
- [ ] **Security & Privacy** — private storage, RLS, time-limited access, audit logs, revoke anytime
- [ ] **Footer** — links, privacy, terms, contact

## Routes
`/` · `/login` · `/register` · `/hospital/login` · `/hospital/register` · `/privacy` · `/terms`

## Acceptance criteria
- Fully responsive; Lighthouse accessibility ≥ 90
- No claims of Aadhaar/UIDAI verification being live
- Logged-in users are redirected to their dashboard from auth pages
