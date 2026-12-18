import { describe, expect, it } from 'vitest'
import { medicationIsDue } from '@/lib/medicationSchedule'

describe('medicationIsDue', () => {
  it('matches active reminders by both selected weekday and dose time', () => {
    const medication = { active: true, daysOfWeek: ['Mon', 'Wed'], times: ['08:00', '20:00'] }

    expect(medicationIsDue(medication, 'Wed', '20:00')).toBe(true)
    expect(medicationIsDue(medication, 'Tue', '20:00')).toBe(false)
    expect(medicationIsDue(medication, 'Wed', '12:00')).toBe(false)
  })

  it('defaults legacy schedules to every day and excludes paused medicines', () => {
    expect(medicationIsDue({ active: true, times: '08:00' }, 'Sun', '08:00')).toBe(true)
    expect(medicationIsDue({ active: false, times: '08:00' }, 'Sun', '08:00')).toBe(false)
  })
})