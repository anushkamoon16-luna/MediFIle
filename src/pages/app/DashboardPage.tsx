import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  Activity,
  Bell,
  CalendarDays,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  Menu,
  Pill,
  Share2,
  ShieldAlert,
  UserRound,
  QrCode,
  X,
  Users,
} from 'lucide-react'
import { AppointmentsPage, AllergiesPage, ConditionsPage, DashboardOverview, FamilyProfilesPage, MedicalHistoryPage, MediFileCardPage, MedicationsPage, NotificationsPage, ProfilePage, RecordsManager, SharedAccessPage } from '@/pages/app/DashboardFeatures'
import SymptomTrackerPage from '@/pages/app/SymptomTrackerPage'
import { listNotifications } from '@/services/patientDataService'
import { getPatientProfile } from '@/services/profileService'

const navigation = [
  { label: 'Dashboard', path: '/app', icon: LayoutDashboard },
  { label: 'Medical Records', path: '/app/records', icon: FileText },
  { label: 'Family Profiles', path: '/app/family', icon: Users },
  { label: 'Medications', path: '/app/medications', icon: Pill },
  { label: 'Allergies', path: '/app/allergies', icon: ShieldAlert },
  { label: 'Conditions', path: '/app/conditions', icon: Activity },
  { label: 'Symptoms', path: '/app/symptoms', icon: Activity },
  { label: 'Medical History', path: '/app/history', icon: History },
  { label: 'Shared Access', path: '/app/shared-access', icon: Share2 },
  { label: 'Appointments', path: '/app/appointments', icon: CalendarDays },
  { label: 'MediFile Card', path: '/app/card', icon: QrCode },
  { label: 'Notifications', path: '/app/notifications', icon: Bell },
  { label: 'Profile', path: '/app/profile', icon: UserRound },
]

const titleMap: Record<string, string> = {
  '/app': 'Dashboard',
  '/app/records': 'Medical Records',
  '/app/family': 'Family Profiles',
  '/app/medications': 'Medications',
  '/app/allergies': 'Allergies',
  '/app/conditions': 'Conditions',
  '/app/symptoms': 'Symptoms',
  '/app/history': 'Medical History',
  '/app/shared-access': 'Shared Access',
  '/app/appointments': 'Appointments',
  '/app/card': 'MediFile Card',
  '/app/notifications': 'Notifications',
  '/app/profile': 'Profile',
}



export default function DashboardPage() {
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileName, setProfileName] = useState<string | null>(null)
  const [profileError, setProfileError] = useState('')
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [signOutError, setSignOutError] = useState('')
  const { signOut } = useAuth()
  const path = location.pathname

  useEffect(() => {
    let active = true
    getPatientProfile()
      .then((profile) => {
        if (active) setProfileName((currentName) => currentName ?? profile.name)
      })
      .catch((cause) => {
        if (active) setProfileError(cause instanceof Error ? cause.message : 'Could not load your profile.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listNotifications()
      .then((notifications) => {
        if (!active) return
        setHasUnreadNotifications(notifications.some((item) => item.read_at === null))
        setNotificationError('')
      })
      .catch((cause) => {
        if (active) setNotificationError(cause instanceof Error ? cause.message : 'Could not load notifications.')
      })
    return () => { active = false }
  }, [path])

  function updateProfileName(name: string) {
    setProfileName(name)
    setProfileError('')
  }

  const initials = profileName?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-ink">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-64 border-r border-line bg-white md:block">
        <div className="flex h-24 items-center border-b border-line px-6"><Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center text-accent-dark"><HeartPulse size={24} /></span><div><p className="text-lg font-extrabold">MediFile</p><p className="mt-0.5 text-xs text-ink/45">Your Health Hub</p></div></Link></div>
        <nav className="p-3" aria-label="Dashboard navigation">{navigation.map(({ label, path: itemPath, icon: Icon }) => { const active = path === itemPath; return <Link key={itemPath} to={itemPath} className={`mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold transition ${active ? 'bg-[#07091A] text-white' : 'text-ink/65 hover:bg-surface hover:text-ink'}`}><Icon size={17} /><span>{label}</span></Link> })}</nav>
      </aside>

      {menuOpen && <><button type="button" className="fixed inset-0 z-[60] bg-ink/30 md:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu" /><aside className="fixed inset-y-0 left-0 z-[70] w-[280px] bg-white shadow-subtle md:hidden"><div className="flex h-20 items-center justify-between border-b border-line px-5"><Link to="/" className="flex items-center gap-2"><HeartPulse size={22} className="text-accent-dark" /><span className="font-extrabold">MediFile</span></Link><button type="button" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Close navigation"><X size={18} /></button></div><nav className="p-3">{navigation.map(({ label, path: itemPath, icon: Icon }) => <Link key={itemPath} to={itemPath} onClick={() => setMenuOpen(false)} className={`mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${path === itemPath ? 'bg-[#07091A] text-white' : 'text-ink/65'}`}><Icon size={17} />{label}</Link>)}</nav></aside></>}

      <div className="md:pl-64">
        <header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-line bg-white px-5 lg:px-8">
          <div className="flex items-center gap-3"><button type="button" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-line md:hidden" aria-label="Open navigation"><Menu size={19} /></button><p className="hidden text-sm font-bold text-ink/55 sm:block">{titleMap[path] ?? 'Dashboard'}</p></div>
          <div className="flex items-center gap-2"><Link to="/app/notifications" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Notifications"><Bell size={18} />{hasUnreadNotifications && <span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-error" aria-label="Unread notifications" />}</Link><Link to="/app/profile" aria-label={profileName ? `Profile: ${profileName}` : 'Profile'} className="flex h-10 items-center gap-2 rounded-lg border border-line px-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-accent-dark text-xs font-extrabold text-white">{initials}</span>{profileName && <span className="hidden text-xs font-bold sm:block">{profileName}</span>}</Link><button type="button" onClick={() => { setSignOutError(''); void signOut().catch((cause) => setSignOutError(cause instanceof Error ? cause.message : 'Could not sign out.')) }} className="h-10 rounded-lg border border-line px-3 text-xs font-bold">Sign out</button></div>
        </header>
        <main className="p-5 lg:p-8">{signOutError && <p role="alert" className="mb-4 rounded-lg bg-error/5 p-3 text-sm text-error">{signOutError}</p>}{profileError && !profileName && <p role="alert" className="mb-4 rounded-lg bg-error/5 p-3 text-sm text-error">{profileError}</p>}{notificationError && <p role="alert" className="mb-4 rounded-lg bg-error/5 p-3 text-sm text-error">{notificationError}</p>}{path === '/app/records' ? <RecordsManager /> : path === '/app/family' ? <FamilyProfilesPage /> : path === '/app/medications' ? <MedicationsPage /> : path === '/app/allergies' ? <AllergiesPage /> : path === '/app/conditions' ? <ConditionsPage /> : path === '/app/symptoms' ? <SymptomTrackerPage /> : path === '/app/history' ? <MedicalHistoryPage /> : path === '/app/shared-access' ? <SharedAccessPage /> : path === '/app/profile' ? <ProfilePage onNameChange={updateProfileName} /> : path === '/app/card' ? <MediFileCardPage /> : path === '/app/notifications' ? <NotificationsPage /> : path === '/app/appointments' ? <AppointmentsPage /> : <DashboardOverview />}</main>
      </div>
    </div>
  )
}
