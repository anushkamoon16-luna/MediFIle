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
  const [userId, setUserId] = useState<string | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [hospitalMemberships, setHospitalMemberships] = useState<HospitalMembership[]>([])
  const [activeHospitalId, setActiveHospitalIdState] = useState<string | null>(
    localStorage.getItem('medifile.activeHospitalId'),
  )

  async function refresh() {
    setLoading(true)
    const { data: sessionData } = await supabase.auth.getSession()
    const user = sessionData.session?.user ?? null
    setUserId(user?.id ?? null)

    if (!user) {
      setRole(null)
      setHospitalMemberships([])
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    const profileRole = profile?.role as AppRole | undefined
    setRole(profileRole ?? 'patient')

    const { data: memberships } = await supabase
      .from('hospital_staff')
      .select('id,hospital_id,staff_role,is_active,hospitals(id,name,status)')
      .eq('profile_id', user.id)
      .eq('is_active', true)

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
    setLoading(false)
  }

  function setActiveHospitalId(hospitalId: string) {
    setActiveHospitalIdState(hospitalId)
    localStorage.setItem('medifile.activeHospitalId', hospitalId)
  }

  async function signOut() {
    await supabase.auth.signOut()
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
    userId,
    role,
    hospitalMemberships,
    activeHospitalId,
    setActiveHospitalId,
    refresh,
    signOut,
  }), [loading, userId, role, hospitalMemberships, activeHospitalId])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
