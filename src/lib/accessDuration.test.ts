import { afterEach, describe, expect, it, vi } from 'vitest'
import { hoursThroughLocalDate } from '@/lib/accessDuration'

describe('hoursThroughLocalDate', () => {
  afterEach(() => vi.useRealTimers())

  it('converts the chosen local end date into a bounded duration', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 18, 12))

    expect(hoursThroughLocalDate('2026-12-19')).toBe(36)
    expect(hoursThroughLocalDate('2026-12-18')).toBe(12)
  })

  it('rejects invalid or more than 30-day access durations', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 18, 12))

    expect(() => hoursThroughLocalDate('not-a-date')).toThrow('Choose an access end date within the next 30 days.')
    expect(() => hoursThroughLocalDate('2027-01-17')).toThrow('Choose an access end date within the next 30 days.')
  })
})