import { beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, invoke } = vi.hoisted(() => ({
  rpc: vi.fn(),
  invoke: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { rpc, functions: { invoke } } }))

import { createFamilyMemberShareToken, createShareToken, extractShareToken, resolveShare } from '@/services/sharingService'

const token = 'a'.repeat(64)

beforeEach(() => {
  vi.clearAllMocks()
})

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

describe('share token creation and resolution', () => {
  it('creates only one active token when the same share is requested concurrently', async () => {
    let finishCreation!: (value: { data: string; error: null }) => void
    rpc.mockImplementation(() => new Promise((resolve) => { finishCreation = resolve }))

    const first = createShareToken('patient')
    const second = createShareToken('patient')
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1))

    finishCreation({ data: '2026-12-18T12:05:00.000Z', error: null })
    const [firstResult, secondResult] = await Promise.all([first, second])

    expect(firstResult).toEqual(secondResult)
    expect(firstResult.token).toMatch(/^[0-9a-f]{64}$/)
    expect(firstResult.expiresAt).toBe(new Date('2026-12-18T12:05:00.000Z').getTime())
  })

  it('creates separate tokens for different family profiles', async () => {
    rpc.mockImplementation(async () => ({ data: '2026-12-18T12:05:00.000Z', error: null }))

    const [first, second] = await Promise.all([
      createFamilyMemberShareToken('family-one'),
      createFamilyMemberShareToken('family-two'),
    ])

    expect(rpc).toHaveBeenCalledTimes(2)
    expect(first.token).not.toBe(second.token)
  })

  it('resolves a QR share URL using the expected type and token', async () => {
    invoke.mockResolvedValue({ data: { type: 'patient' }, error: null })

    await resolveShare(`https://medifile.example/share/patient/${token}`, 'patient')

    expect(invoke).toHaveBeenCalledWith('resolve-qr', { body: { token, type: 'patient' } })
  })
})
