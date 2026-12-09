import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'

export type AppRole = 'patient' | 'hospital_staff' | 'doctor' | 'platform_admin'
export type StaffRole = 'hospital_admin' | 'manager' | 'receptionist' | 'doctor' | 'nurse' | 'paramedical' | 'lab_technician' | 'records_officer'

export type HospitalMembership = {
  id: string
  hospitalId: string
  hospitalName: string
  hospitalStatus: 'pending' | 'verified' | 'rejected' | 'suspended'
  staffRole: StaffRole
  isActive: boolean
}

type AuthContextValue = {
  loading: boolean
  authError: string
  userId: string | null
  role: AppRole | null
  hospitalMemberships: HospitalMembership[]
  activeHospitalId: string | null
  setActiveHospitalId: (hospitalId: string) => void
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [hospitalMemberships, setHospitalMemberships] = useState<HospitalMembership[]>([])
  const [activeHospitalId, setActiveHospitalIdState] = useState<string | null>(
    localStorage.getItem('medifile.activeHospitalId'),
  )

  async function refresh() {
    setLoading(true)
    setAuthError('')
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      const user = sessionData.session?.user ?? null
      setUserId(user?.id ?? null)

      if (!user) {
        setRole(null)
        setHospitalMemberships([])
        setActiveHospitalIdState(null)
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle()
      if (profileError) throw profileError
      if (!profile) throw new Error('Your MediFile profile is not available. Contact support.')
      setRole(profile.role as AppRole)

      const { data: memberships, error: membershipError } = await supabase
        .from('hospital_staff')
        .select('id,hospital_id,staff_role,is_active,hospitals(id,name,status)')
        .eq('profile_id', user.id)
        .eq('is_active', true)
      if (membershipError) throw membershipError

      const nextMemberships = (memberships ?? []).flatMap((membership) => {
        const hospital = Array.isArray(membership.hospitals)
          ? membership.hospitals[0]
          : membership.hospitals
        if (!hospital) return []
        return [{
          id: membership.id,
          hospitalId: membership.hospital_id,
          hospitalName: hospital.name,
          hospitalStatus: hospital.status,
          staffRole: membership.staff_role,
          isActive: membership.is_active,
        }]
      })

      setHospitalMemberships(nextMemberships)
      const storedId = localStorage.getItem('medifile.activeHospitalId')
      const activeId = nextMemberships.some((item) => item.hospitalId === storedId)
        ? storedId
        : nextMemberships[0]?.hospitalId ?? null
      setActiveHospitalIdState(activeId)
      if (activeId) localStorage.setItem('medifile.activeHospitalId', activeId)
      else localStorage.removeItem('medifile.activeHospitalId')
    } catch (cause) {
      setUserId(null)
      setRole(null)
      setHospitalMemberships([])
      setActiveHospitalIdState(null)
      setAuthError(cause instanceof Error ? cause.message : 'Could not load your MediFile account.')
    } finally {
      setLoading(false)
    }
  }

  function setActiveHospitalId(hospitalId: string) {
    setActiveHospitalIdState(hospitalId)
    localStorage.setItem('medifile.activeHospitalId', hospitalId)
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  useEffect(() => {
    void refresh()
    const { data: subscription } = supabase.auth.onAuthStateChange(() => {
      void refresh()
    })
    return () => subscription.subscription.unsubscribe()
  }, [])

  const value = useMemo(() => ({
    loading,
    authError,
    userId,
    role,
    hospitalMemberships,
    activeHospitalId,
    setActiveHospitalId,
    refresh,
    signOut,
  }), [loading, authError, userId, role, hospitalMemberships, activeHospitalId])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
