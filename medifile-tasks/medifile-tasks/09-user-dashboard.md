# Task 09 — User Dashboard

**Phase:** User · **Depends on:** 08 (widgets fill in as 10–15 land)

## Goal
A single overview page at `/app` showing the patient's health at a glance.

## Sidebar navigation
Dashboard · Medical Records · Medical History · Timeline · Family · Access Requests · Active Access · Access History · Appointments · Medications · MediFile Card · Notifications · Settings

## Widgets
- [ ] Welcome message (time-of-day greeting + name)
- [ ] Profile overview (avatar, `@username`, blood group, verification badge)
- [ ] StatCards: Total records · Pending requests · Active permissions · Upcoming appointments
- [ ] Recent medical documents (last 5)
- [ ] Pending hospital access requests (approve/reject quick actions → opens review modal)
- [ ] Active access permissions (hospital, expires in …)
- [ ] Upcoming appointments (next 3)
- [ ] Medication reminders (today's doses)
- [ ] Recent activity (from `timeline_events` + `access_logs`)
- [ ] **Quick upload** button → upload modal (Task 10)

## Also build
- [ ] **Appointments** page: CRUD, list upcoming/past
- [ ] **Medications** page: CRUD, schedule times, mark active/inactive

## Acceptance criteria
- Each widget has skeleton, empty and error states
- Data loads in parallel; one failing widget doesn't break the page
