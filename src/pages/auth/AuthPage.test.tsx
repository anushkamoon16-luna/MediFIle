// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthPage } from '@/pages/auth/AuthPage'

const authService = vi.hoisted(() => ({
  ensureAccountProfile: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
}))

vi.mock('@/services/authService', () => authService)

describe('patient login', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authService.signInWithPassword.mockResolvedValue({
      user: { id: 'patient-id', user_metadata: { full_name: 'Ada Patient' } },
    })
    authService.ensureAccountProfile.mockResolvedValue({ id: 'patient-id', role: 'patient' })
  })

  afterEach(() => cleanup())

  it('enters the patient dashboard using the user returned by Supabase sign-in', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/app" element={<p>Patient dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ada@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Patient login form was not rendered.')
    fireEvent.submit(form)

    await waitFor(() => expect(screen.getByText('Patient dashboard')).toBeTruthy())
    expect(authService.ensureAccountProfile).toHaveBeenCalledWith({
      id: 'patient-id',
      user_metadata: { full_name: 'Ada Patient' },
    })
  })

  describe('patient registration', () => {
    beforeEach(() => {
      vi.clearAllMocks()
      authService.signUpWithPassword.mockResolvedValue({
        session: { access_token: 'session-token' },
        user: { id: 'patient-id', user_metadata: { full_name: 'ada' } },
      })
      authService.ensureAccountProfile.mockResolvedValue({ id: 'patient-id', role: 'patient' })
    })

    afterEach(() => cleanup())

    it('registers with email and password while retaining the terms acknowledgement', async () => {
      render(
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/app" element={<p>Patient dashboard</p>} />
          </Routes>
        </MemoryRouter>,
      )
      expect(screen.queryByLabelText('Full name')).toBeNull()
      fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ada@example.test' } })
      fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
      fireEvent.click(screen.getByRole('checkbox'))
      const form = screen.getByLabelText('Password').closest('form')
      if (!form) throw new Error('Patient registration form was not rendered.')
      fireEvent.submit(form)

      await waitFor(() => expect(screen.getByText('Patient dashboard')).toBeTruthy())
      expect(authService.signUpWithPassword).toHaveBeenCalledWith({
        email: 'ada@example.test',
        password: 'test-password',
      })
    })
  })
})
