# Task 21 — Emergency Access (Break-Glass)

**Phase:** Security · **Depends on:** 18, 20

## Goal
Allow restricted, separately authorised access when a patient can't consent — and make it heavily audited.

## Design
- [ ] Separate permission flag `can_emergency_access` (off by default; doctors only, granted by hospital admin)
- [ ] Patient-level setting: **Allow emergency access** (on/off) + which categories (default: allergies, blood group, conditions, current medications, emergency contact)
- [ ] Flow: staff → "Emergency access" → mandatory reason + second staff member confirmation (two-person rule) → `is_emergency = true` permission, **max 4 hours**
- [ ] Immediate notifications: patient, guardian/emergency contact, hospital admin
- [ ] Red banner on every screen during emergency session
- [ ] All actions logged with `emergency` flag; post-event review queue for hospital admin + platform admin
- [ ] Patient can revoke and dispute after the fact

## Acceptance criteria
- Emergency access respects patient opt-out
- Cannot be extended without a new request
- Appears clearly in patient's access history
