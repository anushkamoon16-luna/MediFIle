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
        <Route element={<ProtectedRoute allowedRoles={['hospital_staff']} verifiedHospitalRequired />}>
          <Route path="/hospital" element={<p>Hospital dashboard</p>} />
        </Route>
        <Route path="/hospital/status" element={<p>Hospital verification status</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute hospital verification', () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue(authState('pending'))
  })

  afterEach(() => cleanup())

  it('redirects pending hospitals even when no staff-type restriction is supplied', () => {
    renderHospitalRoute()
    expect(screen.getByText('Hospital verification status')).toBeTruthy()
    expect(screen.queryByText('Hospital dashboard')).toBeNull()
  })

  it('allows verified hospitals to open the portal', () => {
    vi.mocked(useAuth).mockReturnValue(authState('verified'))
    renderHospitalRoute()
    expect(screen.getByText('Hospital dashboard')).toBeTruthy()
  })
})
