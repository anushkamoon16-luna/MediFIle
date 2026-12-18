// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { ensureAccountProfile, requestPasswordReset, requestSignInEmailChange, signUpWithPassword, updatePassword } from '@/services/authService'

const { from, auth } = vi.hoisted(() => ({
  from: vi.fn(),
  auth: {
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
  },
}))
vi.mock('@/lib/supabase', () => ({ supabase: { from, auth } }))

function makeProfileQuery(responses: Array<{ data: { id: string; role: string } | null; error: Error | null }>) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    upsert: vi.fn().mockResolvedValue({ error: null }),
  }
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.maybeSingle.mockImplementation(async () => responses.shift())
  return query
}

function testUser(overrides: Partial<User> = {}) {
  return {
    id: 'auth-user-id',
    email: 'patient@example.test',
    user_metadata: { full_name: 'Test Patient' },
    ...overrides,
  } as User
}

describe('ensureAccountProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.signUp.mockResolvedValue({
      data: { user: { id: 'new-user-id' }, session: { access_token: 'session-token' } },
      error: null,
    })
    auth.resetPasswordForEmail.mockResolvedValue({ error: null })
    auth.updateUser.mockResolvedValue({ error: null })
  })

  it('creates a patient display name from the email when signup does not ask for a name', async () => {
    await signUpWithPassword({ email: ' Ada@Example.test ', password: 'test-password' })

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'ada@example.test',
      password: 'test-password',
      options: { data: { full_name: 'ada' } },
    })
  })

  it('sends recovery to the active app without requiring a current password', async () => {
    await requestPasswordReset(' Patient@Example.test ', '/hospital/login')

    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('patient@example.test', {
      redirectTo: `${window.location.origin}/reset-password?returnTo=%2Fhospital%2Flogin`,
    })
  })

  it('does not allow a reset redirect to an arbitrary destination', async () => {
    await requestPasswordReset('patient@example.test', 'https://attacker.example')

    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('patient@example.test', {
      redirectTo: `${window.location.origin}/reset-password?returnTo=%2Flogin`,
    })
  })

  it('sets the new password using only the verified recovery session', async () => {
    await updatePassword('new-secure-password')

    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-secure-password' })
  })

  it('requests a sign-in email change and redirects confirmation to the profile page', async () => {
    await requestSignInEmailChange(' New@Example.test ')

    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: 'new@example.test' },
      { emailRedirectTo: `${window.location.origin}/app/profile` },
    )
  })

  it('returns an existing profile without overwriting its role', async () => {
    const profileQuery = makeProfileQuery([
      { data: { id: 'auth-user-id', role: 'doctor' }, error: null },
    ])
    from.mockReturnValue(profileQuery)

    await expect(ensureAccountProfile(testUser())).resolves.toEqual({
      id: 'auth-user-id',
      role: 'doctor',
    })
    expect(profileQuery.upsert).not.toHaveBeenCalled()
  })

  it('creates a missing own profile idempotently and reloads its database role', async () => {
    const profileQuery = makeProfileQuery([
      { data: null, error: null },
      { data: { id: 'auth-user-id', role: 'patient' }, error: null },
    ])
    from.mockReturnValue(profileQuery)

    await expect(ensureAccountProfile(testUser())).resolves.toEqual({
      id: 'auth-user-id',
      role: 'patient',
    })
    expect(profileQuery.upsert).toHaveBeenCalledWith({
      id: 'auth-user-id',
      full_name: 'Test Patient',
      email: 'patient@example.test',
    }, {
      onConflict: 'id',
      ignoreDuplicates: true,
    })
    expect(profileQuery.upsert.mock.calls[0][0]).not.toHaveProperty('role')
  })

  it('surfaces profile bootstrap errors instead of reporting success', async () => {
    const bootstrapError = new Error('row-level security policy denied insert')
    const profileQuery = makeProfileQuery([{ data: null, error: null }])
    profileQuery.upsert.mockResolvedValue({ error: bootstrapError })
    from.mockReturnValue(profileQuery)

    await expect(ensureAccountProfile(testUser())).rejects.toBe(bootstrapError)
  })
})
