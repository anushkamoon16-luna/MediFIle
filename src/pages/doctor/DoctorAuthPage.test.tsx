// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DoctorAuthPage } from '@/pages/doctor/DoctorModule'

const mocks = vi.hoisted(() => ({
  ensureAccountProfile: vi.fn(),
  from: vi.fn(),
  createShareToken: vi.fn(),
  getUser: vi.fn(),
  refresh: vi.fn(),
  registerDoctorProfile: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
}))

vi.mock('@/services/authService', () => ({
  ensureAccountProfile: mocks.ensureAccountProfile,
  signInWithPassword: mocks.signInWithPassword,
  signUpWithPassword: mocks.signUpWithPassword,
}))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ refresh: mocks.refresh }) }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: mocks.from,
  },
}))
vi.mock('@/services/profileService', () => ({
  getDoctorProfile: vi.fn(),
  registerDoctorProfile: mocks.registerDoctorProfile,
  saveDoctorProfile: vi.fn(),
}))
vi.mock('@/services/sharingService', () => ({
  createShareToken: mocks.createShareToken,
  revokeShareToken: vi.fn(),
}))

describe('DoctorAuthPage login', () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.signInWithPassword.mockResolvedValue({
      user: { id: 'doctor-id', user_metadata: {} },
    })
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'doctor-id', user_metadata: {} } },
      error: null,
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'doctor-id', role: 'doctor' })
    mocks.refresh.mockResolvedValue(undefined)
    mocks.registerDoctorProfile.mockResolvedValue(undefined)
    mocks.createShareToken.mockResolvedValue({
      token: 'a'.repeat(64),
      expiresAt: Date.now() + 5 * 60 * 1000,
    })

    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { profile_id: 'doctor-id' },
        error: null,
      }),
    }
    query.select.mockReturnValue(query)
    query.eq.mockReturnValue(query)
    mocks.from.mockReturnValue(query)
  })

  it('uses the persisted doctor profile without requiring signup metadata or re-registering', async () => {
    render(
      <MemoryRouter initialEntries={['/doctor/login']}>
        <Routes>
          <Route path="/doctor/login" element={<DoctorAuthPage mode="login" />} />
          <Route path="/doctor" element={<p>Doctor dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Doctor login form was not rendered.')
    fireEvent.submit(form)

    await waitFor(() => expect(screen.getByText('Doctor dashboard')).toBeTruthy())
    expect(mocks.from).toHaveBeenCalledWith('doctor_profiles')
    expect(mocks.registerDoctorProfile).not.toHaveBeenCalled()
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('allows a doctor with a pending review status to sign in without creating a review QR', async () => {
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'doctor-id', role: 'doctor' })
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { profile_id: 'doctor-id' },
        error: null,
      }),
    }
    query.select.mockReturnValue(query)
    query.eq.mockReturnValue(query)
    mocks.from.mockReturnValue(query)

    render(
      <MemoryRouter initialEntries={['/doctor/login']}>
        <Routes>
          <Route path="/doctor/login" element={<DoctorAuthPage mode="login" />} />
          <Route path="/doctor" element={<p>Doctor dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Doctor login form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByText('Doctor dashboard')).toBeTruthy()
    expect(screen.queryByText('Temporary hospital review QR')).toBeNull()
    expect(mocks.createShareToken).not.toHaveBeenCalled()
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('creates a doctor profile during signup without a verification gate', async () => {
    mocks.signUpWithPassword.mockResolvedValue({
      user: { id: 'doctor-id', user_metadata: {} },
      session: { access_token: 'test-token' },
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'doctor-id', role: 'patient' })

    render(
      <MemoryRouter initialEntries={['/doctor/register']}>
        <Routes>
          <Route path="/doctor/register" element={<DoctorAuthPage mode="register" />} />
          <Route path="/doctor" element={<p>Doctor dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test Doctor' } })
    fireEvent.change(screen.getByLabelText('Experience (years)'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Medical registration number'), { target: { value: 'TEST-REG-1' } })
    fireEvent.change(screen.getByLabelText('Specialization'), { target: { value: 'General Medicine' } })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Doctor registration form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByText('Doctor dashboard')).toBeTruthy()
    expect(screen.queryByText('Temporary hospital review QR')).toBeNull()
    expect(mocks.createShareToken).not.toHaveBeenCalled()
    expect(mocks.registerDoctorProfile).toHaveBeenCalledWith({
      qualification: 'MBBS',
      experienceYears: 4,
      registrationNumber: 'TEST-REG-1',
      specialization: 'General Medicine',
    })
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('creates a doctor auth account when email confirmation delays profile setup', async () => {
    mocks.signUpWithPassword.mockResolvedValue({
      user: { id: 'doctor-id', user_metadata: {} },
      session: null,
    })

    render(
      <MemoryRouter initialEntries={['/doctor/register']}>
        <Routes>
          <Route path="/doctor/register" element={<DoctorAuthPage mode="register" />} />
          <Route path="/doctor" element={<p>Doctor dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test Doctor' } })
    fireEvent.change(screen.getByLabelText('Experience (years)'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Medical registration number'), { target: { value: 'TEST-REG-1' } })
    fireEvent.change(screen.getByLabelText('Specialization'), { target: { value: 'General Medicine' } })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Doctor registration form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(mocks.signUpWithPassword).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        doctor_registration_number: 'TEST-REG-1',
        doctor_specialization: 'General Medicine',
      }),
    }))
    expect(mocks.registerDoctorProfile).not.toHaveBeenCalled()
    expect(screen.queryByText('Doctor dashboard')).toBeNull()
  })

  it('creates a missing doctor profile from signup metadata during the first login', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      user: {
        id: 'doctor-id',
        user_metadata: {
          doctor_qualification: 'MBBS',
          doctor_experience: 4,
          doctor_registration_number: 'TEST-REG-1',
          doctor_specialization: 'General Medicine',
        },
      },
    })
    mocks.ensureAccountProfile.mockResolvedValue({ id: 'doctor-id', role: 'patient' })
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    query.select.mockReturnValue(query)
    query.eq.mockReturnValue(query)
    mocks.from.mockReturnValue(query)

    render(
      <MemoryRouter initialEntries={['/doctor/login']}>
        <Routes>
          <Route path="/doctor/login" element={<DoctorAuthPage mode="login" />} />
          <Route path="/doctor" element={<p>Doctor dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'doctor@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } })
    const form = screen.getByLabelText('Password').closest('form')
    if (!form) throw new Error('Doctor login form was not rendered.')
    fireEvent.submit(form)

    expect(await screen.findByText('Doctor dashboard')).toBeTruthy()
    expect(mocks.registerDoctorProfile).toHaveBeenCalledWith({
      qualification: 'MBBS',
      experienceYears: 4,
      registrationNumber: 'TEST-REG-1',
      specialization: 'General Medicine',
    })
    expect(mocks.createShareToken).not.toHaveBeenCalled()
  })
})
