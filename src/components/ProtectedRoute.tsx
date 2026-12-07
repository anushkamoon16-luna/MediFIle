import { Navigate, Outlet } from 'react-router-dom'
import { useAuth, type AppRole, type StaffRole } from '@/contexts/AuthContext'

type ProtectedRouteProps = {
  allowedRoles: AppRole[]
  allowedStaffTypes?: StaffRole[]
  children?: React.ReactNode
}

export function ProtectedRoute({ allowedRoles, allowedStaffTypes, children }: ProtectedRouteProps) {
  const { loading, userId, role, hospitalMemberships, activeHospitalId } = useAuth()

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-sm font-bold text-ink/55">Loading MediFile...</div>
  }
  if (!userId) return <Navigate to="/login" replace />
  if (!role || !allowedRoles.includes(role)) return <Navigate to="/" replace />

  if (allowedStaffTypes && role === 'hospital_staff') {
    const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId)
    if (!membership || !allowedStaffTypes.includes(membership.staffRole)) {
      return <Navigate to="/hospital/status" replace />
    }
  }

  return children ?? <Outlet />
}
