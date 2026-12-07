# Task 14 — Notifications

**Phase:** Shared · **Depends on:** 03, 06

## Goal
In-app real-time notifications for both patients and hospital staff.

## Notification types
| Type | Recipient | Trigger |
|---|---|---|
| `access_request_new` | Patient / guardian | `create_access_request` |
| `access_approved` | Requesting staff + hospital admins | `respond_access_request` |
| `access_rejected` | Requesting staff | `respond_access_request` |
| `record_uploaded` | Patient | Own or hospital upload |
| `record_accessed` | Patient | `get-record-url` by hospital |
| `access_expired` | Patient + hospital | `expire_access_permissions` cron |
| `medication_reminder` | Patient | `send-reminders` cron |
| `appointment_reminder` | Patient | `send-reminders` cron (24h & 1h before) |
| `security_alert` | Patient | New device login, username change, password change, failed OTP spikes |

## Subtasks
- [ ] Insert notifications **only** in backend functions/triggers
- [ ] Bell icon with unread count in Topbar
- [ ] Dropdown (latest 10) + full `/app/notifications` page; mark read / mark all read
- [ ] **Supabase Realtime** subscription on `notifications` filtered by `recipient_profile_id`
- [ ] Toast on new notification
- [ ] Settings: per-type preferences (in-app always on; email/SMS hooks documented as optional)
- [ ] Batch `record_accessed` (e.g. one notification per session per hour) to avoid spam

## Acceptance criteria
- Users only ever see their own notifications (RLS)
- Notifications appear without page refresh
