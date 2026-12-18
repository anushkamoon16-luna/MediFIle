import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ensureAccountProfile, passwordRecoveryStorageKey } from '@/services/authService'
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
  membershipLoading: boolean
  membershipError: string
  userId: string | null
  role: AppRole | null
  hospitalMemberships: HospitalMembership[]
  activeHospitalId: string | null
  setActiveHospitalId: (hospitalId: string) => void
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const appRoles: AppRole[] = ['patient', 'hospital_staff', 'doctor', 'platform_admin']

function isAppRole(role: string): role is AppRole {
  return appRoles.includes(role as AppRole)
}

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [membershipLoading, setMembershipLoading] = useState(false)
  const [membershipError, setMembershipError] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [hospitalMemberships, setHospitalMemberships] = useState<HospitalMembership[]>([])
  const [activeHospitalId, setActiveHospitalIdState] = useState<string | null>(
    localStorage.getItem('medifile.activeHospitalId'),
  )
  const loadVersion = useRef(0)

  const loadHospitalMemberships = useCallback(async (profileId: string, version: number): Promise<HospitalMembership[]> => {
    setMembershipLoading(true)
    setMembershipError('')
    try {
      const { data: memberships, error } = await supabase
        .from('hospital_staff')
        .select('id,hospital_id,staff_role,is_active,hospitals(id,name,status)')
        .eq('profile_id', profileId)
        .eq('is_active', true)
      if (error) throw error
      if (version !== loadVersion.current) return []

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
      return nextMemberships
    } catch (cause) {
      if (version !== loadVersion.current) return []
      setHospitalMemberships([])
      setActiveHospitalIdState(null)
      setMembershipError(errorMessage(cause, 'Could not load hospital memberships.'))
      return []
    } finally {
      if (version === loadVersion.current) setMembershipLoading(false)
    }
  }, [])

  const loadAccount = useCallback(async (session: Session | null, version: number) => {
    if (version !== loadVersion.current) return
    setLoading(true)
    setAuthError('')
    setMembershipError('')
    setMembershipLoading(false)
    setUserId(session?.user.id ?? null)
    setRole(null)
    setHospitalMemberships([])
    setActiveHospitalIdState(null)

    if (!session) {
      localStorage.removeItem('medifile.activeHospitalId')
      setLoading(false)
      return
    }

    try {
      const profile = await ensureAccountProfile(session.user)
      if (version !== loadVersion.current) return
      if (!isAppRole(profile.role)) throw new Error('Your MediFile account has an unsupported role.')

      let resolvedRole = profile.role
      if (profile.role === 'patient') {
        const memberships = await loadHospitalMemberships(session.user.id, version)
        if (version !== loadVersion.current) return
        if (memberships.some((membership) => membership.staffRole !== 'doctor')) {
          resolvedRole = 'hospital_staff'
        } else {
          const { data: doctorProfile, error: doctorProfileError } = await supabase
            .from('doctor_profiles')
            .select('profile_id')
            .eq('profile_id', session.user.id)
            .maybeSingle()
          if (doctorProfileError) throw doctorProfileError
          if (version !== loadVersion.current) return
          if (doctorProfile) resolvedRole = 'doctor'
        }
      } else if (profile.role === 'hospital_staff' || profile.role === 'doctor') {
        void loadHospitalMemberships(session.user.id, version)
      } else {
        localStorage.removeItem('medifile.activeHospitalId')
      }
      setRole(resolvedRole)
    } catch (cause) {
      if (version !== loadVersion.current) return
      setRole(null)
      setHospitalMemberships([])
      setActiveHospitalIdState(null)
      setAuthError(errorMessage(cause, 'Could not load your MediFile account.'))
    } finally {
      if (version === loadVersion.current) setLoading(false)
    }
  }, [loadHospitalMemberships])

  const refresh = useCallback(async () => {
    const version = ++loadVersion.current
    setLoading(true)
    setAuthError('')
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      await loadAccount(data.session, version)
    } catch (cause) {
      if (version !== loadVersion.current) return
      setAuthError(errorMessage(cause, 'Could not load your MediFile account.'))
      setLoading(false)
    }
  }, [loadAccount])

  const setActiveHospitalId = useCallback((hospitalId: string) => {
    setActiveHospitalIdState(hospitalId)
    localStorage.setItem('medifile.activeHospitalId', hospitalId)
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  useEffect(() => {
    let active = true
    const timeoutIds = new Set<number>()
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        sessionStorage.setItem(passwordRecoveryStorageKey, session.user.id)
      } else if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        sessionStorage.removeItem(passwordRecoveryStorageKey)
      }
      const version = ++loadVersion.current
      const timeoutId = window.setTimeout(() => {
        timeoutIds.delete(timeoutId)
        if (active) void loadAccount(session, version)
      }, 0)
      timeoutIds.add(timeoutId)
    })

    const refreshTimeoutId = window.setTimeout(() => {
      if (active) void refresh()
    }, 0)
    return () => {
      active = false
      loadVersion.current += 1
      window.clearTimeout(refreshTimeoutId)
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId))
      subscription.subscription.unsubscribe()
    }
  }, [loadAccount, refresh])

  const value = useMemo(() => ({
    loading,
    authError,
    membershipLoading,
    membershipError,
    userId,
    role,
    hospitalMemberships,
    activeHospitalId,
    setActiveHospitalId,
    refresh,
    signOut,
  }), [
    loading,
    authError,
    membershipLoading,
    membershipError,
    userId,
    role,
    hospitalMemberships,
    activeHospitalId,
    setActiveHospitalId,
    refresh,
    signOut,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
