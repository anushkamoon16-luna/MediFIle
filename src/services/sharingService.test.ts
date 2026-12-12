import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

import { extractShareToken } from '@/services/sharingService'

const token = 'a'.repeat(64)

describe('extractShareToken', () => {
  it('accepts a raw token and a matching MediFile share URL', () => {
    expect(extractShareToken(token, 'patient')).toBe(token)
    expect(extractShareToken(`https://medifile.example/share/patient/${token}`, 'patient')).toBe(token)
  })

  it('rejects a share URL for a different profile type', () => {
    expect(() => extractShareToken(`https://medifile.example/share/doctor/${token}`, 'patient'))
      .toThrow('This QR code is for a different share type.')
  })

  it('rejects malformed or non-hex tokens', () => {
    expect(() => extractShareToken('not-a-token', 'patient'))
      .toThrow('Enter or scan a valid, unexpired MediFile link.')
  })
})
