# Task 12 — Family Profiles

**Phase:** User · **Depends on:** 10, 11

## Goal
Guardians manage separate records for children and dependants with clear ownership rules.

## Subtasks
- [ ] `/app/family` — list members (name, relation, age, record count)
- [ ] Add/edit member: full name, DOB, gender, relationship (child, parent, spouse, sibling, other), guardian consent checkbox ("I am the legal guardian / authorised caregiver")
- [ ] Per-member view: records, history, timeline (reuse components with `familyMemberId` prop)
- [ ] **Profile switcher** in topbar to act "as" a dependant
- [ ] Hospitals can request access for a dependant (request shows "for *child name*") — guardian approves
- [ ] Deletion requires confirm + removes files

## Ownership & consent rules
- Only the guardian (`family_members.guardian_id`) can view/manage dependant data (RLS)
- Store `consent_recorded_at` and consent text version
- **Minor turns 18** → flag "eligible to claim profile"; dependant can create their own account and accept a transfer; guardian access ends after transfer
- Adult dependants (e.g. elderly parent) require recorded consent; support a future "dependant can revoke guardian" flow
- Every guardian action on a dependant is logged

## Acceptance criteria
- User A cannot read User B's family members by ID (RLS test)
- Transfer of ownership moves records and history to the new profile
