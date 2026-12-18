// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HospitalAuthPage } from '@/pages/hospital/HospitalAuthPage'

const mocks = vi.hoisted(() => ({
  ensureAccountProfile: vi.fn(),
  refresh: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  registerHospital: vi.fn(),
}))

vi.mock('@/services/authService', () => ({
  ensureAccountProfile: mocks.ensureAccountProfile,
  signInWithPassword: mocks.signInWithPassword,
  signUpWithPassword: mocks.signUpWithPassword,
}))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ refresh: mocks.refresh, userId: null, loading: false }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getUser: mocks.getUser }, from: mocks.from } }))
vi.mock('@/services/hospitalService', () => ({ registerHospital: mocks.registerHospital }))

describe('hospital account registration and login', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    mocks.signInWithPassword.mockResolvedValue({
      user: { id: 'hospital-user-id', user_metadata: { full_name: 'Hospital Admin' } },
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'hospital-user-id', role: 'hospital_staff' })
    mocks.refresh.mockResolvedValue(undefined)
    mocks.registerHospital.mockResolvedValue({ id: 'hospital-id' })
    const membershipQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    membershipQuery.select.mockReturnValue(membershipQuery)
    membershipQuery.eq.mockReturnValue(membershipQuery)
    membershipQuery.limit.mockReturnValue(membershipQuery)
    mocks.from.mockReturnValue(membershipQuery)
  })

  afterEach(() => cleanup())

  it('enters the hospital portal using the user returned by Supabase sign-in', async () => {
    render(
      <MemoryRouter initialEntries={['/hospital/login']}>
        <Routes>
          <Route path="/hospital/login" element={<HospitalAuthPage mode="login" />} />
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Hospital login form was not rendered.')
    fireEvent.submit(form)

    await waitFor(() => expect(screen.getByText('Hospital dashboard')).toBeTruthy())
    expect(mocks.ensureAccountProfile).toHaveBeenCalledWith({
      id: 'hospital-user-id',
      user_metadata: { full_name: 'Hospital Admin' },
    })
    expect(mocks.refresh).toHaveBeenCalledOnce()
    expect(mocks.getUser).not.toHaveBeenCalled()
  })

  it('routes a hospital account with a persisted staff membership even when its profile role is stale', async () => {
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'hospital-user-id', role: 'patient' })
    const membershipQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'hospital-staff-id' }, error: null }),
    }
    membershipQuery.select.mockReturnValue(membershipQuery)
    membershipQuery.eq.mockReturnValue(membershipQuery)
    membershipQuery.limit.mockReturnValue(membershipQuery)
    mocks.from.mockReturnValue(membershipQuery)

    render(
      <MemoryRouter initialEntries={['/hospital/login']}>
        <Routes>
          <Route path="/hospital/login" element={<HospitalAuthPage mode="login" />} />
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Hospital login form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByText('Hospital dashboard')).toBeTruthy()
    expect(mocks.from).toHaveBeenCalledWith('hospital_staff')
    expect(mocks.registerHospital).not.toHaveBeenCalled()
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('creates a pending hospital account without requiring registration documents', async () => {
    mocks.signUpWithPassword.mockResolvedValue({
      user: { id: 'hospital-user-id', user_metadata: {} },
      session: { access_token: 'test-token' },
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'hospital-user-id', role: 'patient' })

    render(
      <MemoryRouter initialEntries={['/hospital/register']}>
        <Routes>
          <Route path="/hospital/register" element={<HospitalAuthPage mode="register" />} />
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByLabelText('Registration documents (optional)')).toBeNull()
    fireEvent.change(screen.getByLabelText('Hospital name'), { target: { value: 'Test Hospital' } })
    fireEvent.change(screen.getByLabelText('Registration number'), { target: { value: 'HOSP-TEST-1' } })
    fireEvent.change(screen.getByLabelText('Administrator full name'), { target: { value: 'Hospital Admin' } })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Hospital registration form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByText('Hospital dashboard')).toBeTruthy()
    expect(mocks.registerHospital).toHaveBeenCalledWith({
      name: 'Test Hospital',
      registrationNumber: 'HOSP-TEST-1',
      address: undefined,
      phone: undefined,
      email: 'admin@example.test',
      verificationDocuments: [],
    })
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('finishes hospital registration on login after email confirmation', async () => {
    mocks.signUpWithPassword.mockResolvedValue({
      user: { id: 'hospital-user-id', user_metadata: {} },
      session: null,
    })

    render(
      <MemoryRouter initialEntries={['/hospital/register']}>
        <Routes>
          <Route path="/hospital/register" element={<HospitalAuthPage mode="register" />} />
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Hospital name'), { target: { value: 'Test Hospital' } })
    fireEvent.change(screen.getByLabelText('Registration number'), { target: { value: 'HOSP-TEST-2' } })
    fireEvent.change(screen.getByLabelText('Administrator full name'), { target: { value: 'Hospital Admin' } })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const registrationForm = screen.getByLabelText('Password').closest('form')
    if (!registrationForm) throw new Error('Hospital registration form was not rendered.')
    fireEvent.submit(registrationForm)

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(mocks.signUpWithPassword).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        hospital_name: 'Test Hospital',
        hospital_registration_number: 'HOSP-TEST-2',
      }),
    }))
    expect(mocks.registerHospital).not.toHaveBeenCalled()

    cleanup()
    mocks.signInWithPassword.mockResolvedValue({
      user: {
        id: 'hospital-user-id',
        email: 'admin@example.test',
        user_metadata: {
          full_name: 'Hospital Admin',
          hospital_name: 'Test Hospital',
          hospital_registration_number: 'HOSP-TEST-2',
        },
      },
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'hospital-user-id', role: 'patient' })

    render(
      <MemoryRouter initialEntries={['/hospital/login']}>
        <Routes>
          <Route path="/hospital/login" element={<HospitalAuthPage mode="login" />} />
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const loginForm = screen.getByLabelText('Password').closest('form')
    if (!loginForm) throw new Error('Hospital login form was not rendered.')
    fireEvent.submit(loginForm)

    expect(await screen.findByText('Hospital dashboard')).toBeTruthy()
    expect(mocks.registerHospital).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Test Hospital',
      registrationNumber: 'HOSP-TEST-2',
      verificationDocuments: [],
    }))
  })
})
