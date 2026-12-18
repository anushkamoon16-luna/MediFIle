import { Navigate, Outlet } from 'react-router-dom'
import { useAuth, type AppRole, type StaffRole } from '@/contexts/AuthContext'

type ProtectedRouteProps = {
  allowedRoles: AppRole[]
  allowedStaffTypes?: StaffRole[]
  children?: React.ReactNode
}

export function ProtectedRoute({ allowedRoles, allowedStaffTypes, children }: ProtectedRouteProps) {
  const { loading, authError, membershipLoading, membershipError, userId, role, hospitalMemberships, activeHospitalId, refresh } = useAuth()

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-sm font-bold text-ink/55">Loading MediFile...</div>
  }
  if (authError) {
    return <div className="grid min-h-screen place-items-center p-5"><div className="max-w-md rounded-xl border border-error/30 bg-white p-6 text-center"><p role="alert" className="text-sm text-error">{authError}</p><button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-accent-dark px-4 py-2 text-sm font-bold text-white">Retry</button></div></div>
  }
  if (!userId) return <Navigate to="/login" replace />
  if (!role || !allowedRoles.includes(role)) return <Navigate to="/" replace />

  if (role === 'hospital_staff' && allowedRoles.includes('hospital_staff') && membershipLoading) {
    return <div className="grid min-h-screen place-items-center text-sm font-bold text-ink/55">Loading hospital access...</div>
  }
  if (role === 'hospital_staff' && allowedRoles.includes('hospital_staff') && membershipError) {
    return <div className="grid min-h-screen place-items-center p-5"><div className="max-w-md rounded-xl border border-error/30 bg-white p-6 text-center"><p role="alert" className="text-sm text-error">{membershipError}</p><button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-accent-dark px-4 py-2 text-sm font-bold text-white">Retry</button></div></div>
  }

  if (allowedStaffTypes && role === 'hospital_staff') {
    const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId)
    if (!membership || !allowedStaffTypes.includes(membership.staffRole)) {
      return <Navigate to="/hospital/status" replace />
    }
  }

  return children ?? <Outlet />
}
