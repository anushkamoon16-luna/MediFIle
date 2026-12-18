// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PasswordRecoveryPage } from '@/pages/auth/PasswordRecoveryPage'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
}))
const recovery = vi.hoisted(() => ({
  passwordRecoveryStorageKey: 'medifile.passwordRecovery',
  requestPasswordReset: vi.fn(),
  updatePassword: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({ supabase: { auth } }))
vi.mock('@/services/authService', () => recovery)

let authCallback: ((event: string, session: { user: { id: string } } | null) => void) | undefined

function renderRecoveryPage(path = '/reset-password') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/reset-password" element={<PasswordRecoveryPage />} />
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/hospital/login" element={<p>Hospital login page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PasswordRecoveryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    authCallback = undefined
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'existing-user' } } },
      error: null,
    })
    auth.onAuthStateChange.mockImplementation((callback: typeof authCallback) => {
      authCallback = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    auth.signOut.mockResolvedValue({ error: null })
    recovery.requestPasswordReset.mockResolvedValue(undefined)
    recovery.updatePassword.mockResolvedValue(undefined)
  })

  afterEach(() => cleanup())

  it('does not treat an ordinary signed-in session as password recovery', async () => {
    renderRecoveryPage()

    expect(await screen.findByLabelText('Email address')).toBeTruthy()
    expect(screen.queryByLabelText('Current password')).toBeNull()
    expect(screen.queryByLabelText('New password')).toBeNull()
  })

  it('accepts a recovery session and updates the password without a current password', async () => {
    renderRecoveryPage('/reset-password?returnTo=%2Fhospital%2Flogin')
    await screen.findByLabelText('Email address')

    act(() => authCallback?.('PASSWORD_RECOVERY', { user: { id: 'recovery-user' } }))
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByLabelText('Current password')).toBeNull()

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-secure-password' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-secure-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))

    await waitFor(() => expect(recovery.updatePassword).toHaveBeenCalledWith('new-secure-password'))
    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(await screen.findByText('Hospital login page')).toBeTruthy()
  })

  it('reports an expired recovery link and lets the user request another', async () => {
    renderRecoveryPage('/reset-password#error=access_denied&error_code=otp_expired')

    expect((await screen.findByRole('alert')).textContent).toContain('invalid or has expired')
    expect(screen.getByLabelText('Email address')).toBeTruthy()
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  it('returns an invalid-token update to the reset-link form', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    recovery.updatePassword.mockRejectedValue(Object.assign(new Error('Invalid JWT'), { code: 'bad_jwt' }))
    renderRecoveryPage()
    await screen.findByLabelText('Email address')

    act(() => authCallback?.('PASSWORD_RECOVERY', { user: { id: 'recovery-user' } }))
    fireEvent.change(await screen.findByLabelText('New password'), { target: { value: 'new-secure-password' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-secure-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))

    expect((await screen.findByRole('alert')).textContent).toContain('invalid or has expired')
    expect(screen.getByLabelText('Email address')).toBeTruthy()
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('sends another link back to the hospital login portal', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    renderRecoveryPage('/reset-password?returnTo=%2Fhospital%2Flogin')
    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'hospital@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))

    await waitFor(() => expect(recovery.requestPasswordReset).toHaveBeenCalledWith('hospital@example.test', '/hospital/login'))
  })
})
