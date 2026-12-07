# Task 18 — Patient Access Requests (Hospital Side)

**Phase:** Hospital · **Depends on:** 13, 17

## Workflow
1. Hospital searches patient (Task 17)
2. Selects patient (or dependant listed under guardian)
3. Chooses **purpose** (Consultation, Emergency follow-up, Surgery planning, Lab review, Insurance/discharge, Other + note)
4. Selects **document categories** (+ "Medical history")
5. Specifies **duration** requested
6. Sends request → `create_access_request`
7. Patient notified (Task 14)
8. Patient approves/rejects (Task 13)
9. Hospital gets access **only after approval**

## Pages
- [ ] `/hospital/requests` — tabs: Pending · Approved · Rejected · Expired · Cancelled; cancel a pending request
- [ ] `/hospital/access` — active sessions; patient view `/hospital/patients/:id`:
  - Shows only permitted categories/records
  - Each preview/download → `get-record-url` (logged, patient notified)
  - Countdown to expiry; page locks automatically when expired
- [ ] Block duplicate pending requests for same patient + hospital

## Acceptance criteria
- Changing `:id` in the URL to another patient returns "No access" (RLS)
- Changing a record ID in the request to `get-record-url` returns 403
- Only staff with `can_request_access` can send; only `can_view_records` can view
