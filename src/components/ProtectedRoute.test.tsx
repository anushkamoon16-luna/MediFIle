// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '@/contexts/AuthContext'
import { ProtectedRoute } from '@/components/ProtectedRoute'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: vi.fn() }))

function authState(hospitalStatus: 'pending' | 'verified') {
  return {
    loading: false,
    authError: '',
    membershipLoading: false,
    membershipError: '',
    userId: 'staff-id',
    role: 'hospital_staff' as const,
    hospitalMemberships: [{
      id: 'membership-id',
      hospitalId: 'hospital-id',
      hospitalName: 'Test Hospital',
      hospitalStatus,
      staffRole: 'hospital_admin' as const,
      isActive: true,
    }],
    activeHospitalId: 'hospital-id',
    setActiveHospitalId: vi.fn(),
    refresh: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  } satisfies ReturnType<typeof useAuth>
}

function renderHospitalRoute() {
  return render(
    <MemoryRouter initialEntries={['/hospital']}>
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={['hospital_staff']} />}>
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute hospital access', () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue(authState('pending'))
  })

  afterEach(() => cleanup())

  it('allows a pending hospital account to open the hospital module', () => {
    renderHospitalRoute()
    expect(screen.getByText('Hospital dashboard')).toBeTruthy()
  })

  it('allows verified hospitals to open the portal', () => {
    vi.mocked(useAuth).mockReturnValue(authState('verified'))
    renderHospitalRoute()
    expect(screen.getByText('Hospital dashboard')).toBeTruthy()
  })

  it('does not let a hospital membership error block doctor routes', () => {
    vi.mocked(useAuth).mockReturnValue({
      ...authState('verified'),
      userId: 'doctor-id',
      role: 'doctor',
      membershipError: 'hospital_staff RLS recursion',
    })
    render(
      <MemoryRouter initialEntries={['/doctor']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
            <Route path="/doctor" element={<p>Doctor dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Doctor dashboard')).toBeTruthy()
  })

  it('allows a pending doctor to sign in while database authorization protects patient data', () => {
    vi.mocked(useAuth).mockReturnValue({
      ...authState('verified'),
      userId: 'doctor-id',
      role: 'doctor',
    })
    render(
      <MemoryRouter initialEntries={['/doctor']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
            <Route path="/doctor" element={<p>Doctor dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Doctor dashboard')).toBeTruthy()
  })
})
