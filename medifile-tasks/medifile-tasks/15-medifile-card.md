# Task 15 — Digital MediFile Card + QR

**Phase:** User · **Depends on:** 08

## Goal
A shareable card that identifies the patient but **never exposes records**.

## Card content
- Full name · `@username` · QR code · MediFile logo · (optional) blood group & emergency contact — user toggles what's shown

## QR design
- QR encodes a URL: `${VITE_APP_URL}/h/scan?t=<token>`
- `token` = signed, short payload (`username` + issued_at + HMAC) created by Edge Function; **no medical data**
- Patient can **regenerate** token (invalidates old card)
- Scanning by hospital staff (logged in) → `resolve-qr` → opens patient search result → staff must still send an access request
- Scanning by anyone not logged in as staff → "This is a MediFile card. Hospitals must log in to request access."

## Subtasks
- [ ] `/app/card` page with styled card (credit-card ratio)
- [ ] Generate QR with `qrcode.react`
- [ ] Download as PNG and "Add to phone" (print-friendly view)
- [ ] Regenerate button + confirmation

## Acceptance criteria
- Decoding the QR reveals no record or health data
- Old token fails after regeneration
