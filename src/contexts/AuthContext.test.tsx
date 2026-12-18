// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { passwordRecoveryStorageKey } from '@/services/authService'

const { auth, from } = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
  },
  from: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth, from } }))

function makeProfileQuery(profile: { id: string; role: string }) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: profile, error: null }),
  }
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  return query
}

function makeDoctorProfileQuery(profile: { profile_id: string } | null) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: profile, error: null }),
  }
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  return query
}

function makeMembershipQuery(result: { data: null; error: Error }) {
  const promise = Promise.resolve(result)
  const query = {
    select() { return query },
    eq() { return query },
    then: promise.then.bind(promise),
  }
  return query
}

function makeSuccessfulMembershipQuery(memberships: Array<{
  id: string
  hospital_id: string
  staff_role: string
  is_active: boolean
  hospitals: { id: string; name: string; status: 'pending' | 'verified' | 'rejected' | 'suspended' }
}>) {
  const promise = Promise.resolve({ data: memberships, error: null })
  const query = {
    select() { return query },
    eq() { return query },
    then: promise.then.bind(promise),
  }
  return query
}

function AuthState() {
  const { loading, authError, membershipLoading, membershipError, userId, role } = useAuth()
  return <output data-testid="auth-state">{JSON.stringify({
    loading,
    authError,
    membershipLoading,
    membershipError,
    userId,
    role,
  })}</output>
}

function HospitalRefreshRoute() {
  return <MemoryRouter initialEntries={['/hospital']}>
    <Routes>
      <Route element={<ProtectedRoute allowedRoles={['hospital_staff']} />}>
        <Route path="/hospital" element={<p>Hospital dashboard after refresh</p>} />
      </Route>
      <Route path="/" element={<p>Home page</p>} />
    </Routes>
  </MemoryRouter>
}

function readAuthState() {
  return JSON.parse(screen.getByTestId('auth-state').textContent ?? '{}') as {
    loading: boolean
    authError: string
    membershipLoading: boolean
    membershipError: string
    userId: string | null
    role: string | null
  }
}

let authCallback: ((event: string, session: Session | null) => void) | undefined

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    authCallback = undefined
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    auth.onAuthStateChange.mockImplementation((callback: (event: string, session: Session | null) => void) => {
      authCallback = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
  })

  afterEach(() => cleanup())

  it('defers database work from auth callbacks and keeps non-hospital users in the patient role', async () => {
    const profileQuery = makeProfileQuery({ id: 'patient-id', role: 'patient' })
    const membershipQuery = makeSuccessfulMembershipQuery([])
    const doctorProfileQuery = makeDoctorProfileQuery(null)
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      if (table === 'hospital_staff') return membershipQuery
      return doctorProfileQuery
    })
    render(<AuthProvider><AuthState /></AuthProvider>)
    await waitFor(() => expect(readAuthState().loading).toBe(false))
    from.mockClear()

    const session = { user: { id: 'patient-id' } } as Session
    act(() => authCallback?.('SIGNED_IN', session))
    expect(from).not.toHaveBeenCalled()

    await waitFor(() => expect(readAuthState()).toMatchObject({
      loading: false,
      userId: 'patient-id',
      role: 'patient',
      authError: '',
    }))
    expect(from).toHaveBeenCalledTimes(3)
    expect(from).toHaveBeenCalledWith('profiles')
    expect(from).toHaveBeenCalledWith('hospital_staff')
    expect(from).toHaveBeenCalledWith('doctor_profiles')
  })

  it('restores a pending doctor role from the owner doctor profile after refresh', async () => {
    const profileQuery = makeProfileQuery({ id: 'doctor-id', role: 'patient' })
    const membershipQuery = makeSuccessfulMembershipQuery([])
    const doctorProfileQuery = makeDoctorProfileQuery({ profile_id: 'doctor-id' })
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      if (table === 'hospital_staff') return membershipQuery
      if (table === 'doctor_profiles') return doctorProfileQuery
      throw new Error(`Unexpected table: ${table}`)
    })
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'doctor-id' } } },
      error: null,
    })

    render(<AuthProvider><AuthState /></AuthProvider>)

    await waitFor(() => expect(readAuthState()).toMatchObject({
      loading: false,
      userId: 'doctor-id',
      role: 'doctor',
      authError: '',
    }))
  })

  it('preserves a password-recovery event for the recovery page', async () => {
    const profileQuery = makeProfileQuery({ id: 'patient-id', role: 'patient' })
    from.mockReturnValue(profileQuery)
    render(<AuthProvider><AuthState /></AuthProvider>)
    await waitFor(() => expect(readAuthState().loading).toBe(false))

    act(() => authCallback?.('PASSWORD_RECOVERY', { user: { id: 'patient-id' } } as Session))

    expect(sessionStorage.getItem(passwordRecoveryStorageKey)).toBe('patient-id')
  })

  it('keeps doctor authentication active when hospital membership RLS fails', async () => {
    const profileQuery = makeProfileQuery({ id: 'doctor-id', role: 'doctor' })
    const membershipQuery = makeMembershipQuery({
      data: null,
      error: new Error('infinite recursion detected in policy for relation hospital_staff'),
    })
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      return membershipQuery
    })
    render(<AuthProvider><AuthState /></AuthProvider>)
    await waitFor(() => expect(readAuthState().loading).toBe(false))

    const session = { user: { id: 'doctor-id' } } as Session
    act(() => authCallback?.('SIGNED_IN', session))

    await waitFor(() => expect(readAuthState()).toMatchObject({
      loading: false,
      membershipLoading: false,
      membershipError: 'infinite recursion detected in policy for relation hospital_staff',
      userId: 'doctor-id',
      role: 'doctor',
      authError: '',
    }))
    expect(from).not.toHaveBeenCalledWith('doctor_profiles')
  })

  it('restores a pending hospital role from its active membership after a page refresh', async () => {
    const profileQuery = makeProfileQuery({ id: 'hospital-user-id', role: 'patient' })
    const membershipQuery = makeSuccessfulMembershipQuery([{
      id: 'hospital-staff-id',
      hospital_id: 'hospital-id',
      staff_role: 'hospital_admin',
      is_active: true,
      hospitals: { id: 'hospital-id', name: 'Test Hospital', status: 'pending' },
    }])
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      if (table === 'hospital_staff') return membershipQuery
      throw new Error(`Unexpected table: ${table}`)
    })
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'hospital-user-id' } } },
      error: null,
    })

    render(<AuthProvider><AuthState /></AuthProvider>)

    await waitFor(() => expect(readAuthState()).toMatchObject({
      loading: false,
      userId: 'hospital-user-id',
      role: 'hospital_staff',
      authError: '',
    }))
    expect(from).toHaveBeenCalledWith('hospital_staff')
  })

  it('restores a pending hospital role from its active membership after a page refresh', async () => {
    const profileQuery = makeProfileQuery({ id: 'hospital-user-id', role: 'patient' })
    const membershipQuery = makeSuccessfulMembershipQuery([{
      id: 'hospital-staff-id',
      hospital_id: 'hospital-id',
      staff_role: 'hospital_admin',
      is_active: true,
      hospitals: { id: 'hospital-id', name: 'Test Hospital', status: 'pending' },
    }])
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      if (table === 'hospital_staff') return membershipQuery
      throw new Error(`Unexpected table: ${table}`)
    })
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'hospital-user-id' } } },
      error: null,
    })

    render(<AuthProvider><AuthState /></AuthProvider>)

    await waitFor(() => expect(readAuthState()).toMatchObject({
      loading: false,
      userId: 'hospital-user-id',
      role: 'hospital_staff',
      authError: '',
    }))
    expect(from).toHaveBeenCalledWith('hospital_staff')
  })

  it('keeps the hospital dashboard open when a saved hospital session is refreshed', async () => {
    const profileQuery = makeProfileQuery({ id: 'hospital-user-id', role: 'patient' })
    const membershipQuery = makeSuccessfulMembershipQuery([{
      id: 'hospital-staff-id',
      hospital_id: 'hospital-id',
      staff_role: 'hospital_admin',
      is_active: true,
      hospitals: { id: 'hospital-id', name: 'Test Hospital', status: 'pending' },
    }])
    from.mockImplementation((table: string) => {
      if (table === 'profiles') return profileQuery
      if (table === 'hospital_staff') return membershipQuery
      throw new Error(`Unexpected table: ${table}`)
    })
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'hospital-user-id' } } },
      error: null,
    })

    render(<AuthProvider><HospitalRefreshRoute /></AuthProvider>)

    expect(await screen.findByText('Hospital dashboard after refresh')).toBeTruthy()
    expect(screen.queryByText('Home page')).toBeNull()
  })
})
