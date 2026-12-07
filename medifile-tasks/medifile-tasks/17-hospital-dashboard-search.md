# Task 17 — Hospital Dashboard & Patient Search

**Phase:** Hospital · **Depends on:** 16

## A. Hospital Dashboard (`/hospital`)
Sidebar: Dashboard · Patient Search · Access Requests · Active Access · Upload Records · Staff · Activity Logs · Settings
(Items hidden by role, but enforced by RLS anyway.)

Widgets:
- [ ] Total patient interactions (distinct patients with requests)
- [ ] Pending access requests (sent, awaiting patient)
- [ ] Approved access sessions (active now)
- [ ] Recent medical uploads by this hospital
- [ ] Staff activity (admin only)
- [ ] Hospital activity log (latest `access_logs` for this hospital)

## B. Patient Search (`/hospital/search`)
- [ ] **Username search** — exact match only (`@anushka16`), no partial/fuzzy listing → `search_patient` RPC
- [ ] **QR scan** — camera via `html5-qrcode` or upload a QR image → `resolve-qr`
- [ ] Result card shows **minimal info only**: masked name, `@username`, birth year, gender, verified badge, and existing access status (none / pending / active until X)
- [ ] CTA: "Request access" (Task 18) — **no records shown**
- [ ] Rate limit searches per staff (e.g. 30/hour) to prevent enumeration; log every search

## Acceptance criteria
- Search never returns record data, DOB, phone or email
- Non-existent username returns a generic "No patient found"
- Searches by disabled staff or unverified hospitals are rejected
