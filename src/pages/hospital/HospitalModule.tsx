import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  Activity, Bell, Building2, CalendarDays, CheckCircle2, Link2,
  Menu, Pencil, QrCode, Search, ShieldCheck, Upload, Users, UserRound, X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { QrScanner } from '@/components/QrScanner'
import { demoAppointmentsKey, formatAppointmentDate, formatAppointmentTime, initialDemoAppointments, localDate, type DemoAppointment } from '@/lib/demoAppointments'
import { doctorHospitalLinksKey, findDoctorProfileShareCode, type DoctorHospitalLink } from '@/lib/doctorProfileSharing'
import { addLocalMedicalRecord, initialMedicalRecords } from '@/lib/localMedicalRecords'
import { addLocalNotification, type LocalNotification } from '@/lib/localNotifications'

type HospitalPatient = {
  id: string
  name: string
  status: string
  summary: string
  room: string
  updated: string
  visitDay: string
  hasVisited: boolean
  department?: string
  expectedDischargeDate?: string
}

type HospitalAppointment = DemoAppointment

type HospitalStaffMember = {
  id: string
  name: string
  email: string
  role: 'doctor' | 'nurse' | 'paramedical'
  department: string
  detail: string
  active: boolean
  qualification?: string
  specialization?: string
  experience?: string
  phone?: string
  registrationNumber?: string
  linkedCode?: string
}

type HospitalDepartment = {
  name: string
  beds: number
  occupied: number
}

type HospitalLinkRequest = {
  id: number
  name: string
  qualification: string
  action: string
  status: 'Pending' | 'Accepted' | 'Declined'
}

function appointmentDateLabel(date: string) {
  return formatAppointmentDate(date)
}

const initialPatients: HospitalPatient[] = [
  { name: 'Anika Sharma', id: 'MF-4821', status: 'Admitted', summary: 'Hypertension · O+', room: 'Ward 4 / Room 12', updated: '10 min ago', visitDay: 'Today', hasVisited: true, department: 'General Ward' },
  { name: 'Rahul Verma', id: 'MF-3918', status: 'Outpatient', summary: 'Cardiac consultation', room: 'Outpatient', updated: '24 min ago', visitDay: 'Today', hasVisited: true },
  { name: 'Meera Patel', id: 'MF-7352', status: 'Discharged', summary: 'Post-surgery follow-up', room: 'Discharged', updated: '1 hr ago', visitDay: 'Yesterday', hasVisited: true },
  { name: 'Ashwin Mehta', id: 'MF-5140', status: 'Scheduled', summary: 'Orthopedic consultation', room: 'Outpatient', updated: 'Tomorrow', visitDay: 'Tomorrow', hasVisited: true },
  { name: 'Sana Khan', id: 'MF-8192', status: 'Shared', summary: 'Active sharing · No visit recorded', room: 'Not admitted', updated: '1 day ago', visitDay: 'Shared but Never Visited', hasVisited: false },
]

const initialStaff: HospitalStaffMember[] = [
  { id: '1', name: 'Dr. Sarah Johnson', email: 'sarah@example.test', role: 'doctor', department: 'Cardiology', detail: 'MBBS · Cardiologist · 12 years', active: true, qualification: 'MBBS, MD', specialization: 'Cardiology', experience: '12' },
  { id: '2', name: 'Dr. Amit Rao', email: 'amit@example.test', role: 'doctor', department: 'Neurology', detail: 'MBBS · Neurologist · 9 years', active: true, qualification: 'MBBS, MD', specialization: 'Neurology', experience: '9' },
  { id: '3', name: 'Priya Iyer', email: 'priya@example.test', role: 'nurse', department: 'ICU', detail: 'BSc Nursing · ICU · 6 years', active: true },
  { id: '4', name: 'Karan Shah', email: 'karan@example.test', role: 'paramedical', department: 'Radiology', detail: 'Radiography · X-Ray · 5 years', active: true },
]

const initialDepartments: HospitalDepartment[] = [
  { name: 'General Ward', beds: 50, occupied: 38 },
  { name: 'Cardiology', beds: 20, occupied: 13 },
  { name: 'Neurology', beds: 18, occupied: 10 },
  { name: 'Emergency', beds: 30, occupied: 21 },
  { name: 'ICU', beds: 12, occupied: 10 },
  { name: 'Radiology', beds: 8, occupied: 4 },
]

function clearDashboardOverrides() {
  localStorage.removeItem('medifile-hospital-dashboard-overrides')
}

const initialLinkRequests: HospitalLinkRequest[] = [
  { id: 1, name: 'Dr. Neha Singh', qualification: 'MBBS · Gynecologist', action: 'Doctor requested a link', status: 'Pending' },
  { id: 2, name: 'City Diagnostic Centre', qualification: 'Hospital invitation', action: 'Pending doctor response', status: 'Pending' },
]

function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved ? JSON.parse(saved) as T : initial
    } catch {
      return initial
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

const navigation = [
  { label: 'Dashboard', path: '/hospital', icon: Activity },
  { label: 'Patient Directory', path: '/hospital/patients', icon: Users },
  { label: 'Appointments', path: '/hospital/appointments', icon: CalendarDays },
  { label: 'Staff Management', path: '/hospital/staff', icon: UserRound },
  { label: 'Hospital Profile', path: '/hospital/profile', icon: Building2 },
]

function Field({ label, name, type = 'text', children, required = true }: { label: string; name: string; type?: string; children?: ReactNode; required?: boolean }) {
  return (
    <label className="text-sm font-bold">
      {label}
      {children ? <span className="mt-2 block">{children}</span> : <input required={required} type={type} name={name} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm outline-none focus:border-accent" />}
    </label>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6">
        <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Close dialog"><X size={18} /></button></div>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  )
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">{title}</p><p className="mt-2 text-sm text-ink/55">{detail}</p></div>
}

export function HospitalLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState<LocalNotification | null>(null)
  const [notifications, setNotifications] = useStoredState<LocalNotification[]>('medifile-hospital-notifications', [])
  const location = useLocation()
  const { hospitalMemberships, activeHospitalId, setActiveHospitalId, signOut } = useAuth()
  useEffect(() => {
    function refreshNotifications() {
      const saved = localStorage.getItem('medifile-hospital-notifications')
      if (saved) setNotifications(JSON.parse(saved) as LocalNotification[])
    }
    window.addEventListener('storage', refreshNotifications)
    window.addEventListener('medifile-notifications-updated', refreshNotifications)
    return () => {
      window.removeEventListener('storage', refreshNotifications)
      window.removeEventListener('medifile-notifications-updated', refreshNotifications)
    }
  }, [setNotifications])

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-ink">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-64 border-r border-line bg-white md:block">
        <div className="flex h-24 items-center border-b border-line px-6">
          <Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-dark text-white"><Building2 size={19} /></span><div><p className="text-lg font-extrabold">MediFile</p><p className="mt-0.5 text-xs text-ink/45">Hospital Portal</p></div></Link>
        </div>
        <nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/hospital'} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65 hover:bg-surface'}`}><Icon size={17} />{label}</NavLink>)}</nav>
      </aside>
      {menuOpen && (
        <>
          <button type="button" className="fixed inset-0 z-[60] bg-ink/30 md:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
          <aside className="fixed inset-y-0 left-0 z-[70] w-[280px] bg-white shadow-subtle md:hidden">
            <div className="flex h-20 items-center justify-between border-b border-line px-5"><Link to="/" className="flex items-center gap-2"><Building2 size={21} className="text-accent-dark" /><span className="font-extrabold">MediFile Hospital</span></Link><button type="button" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div>
            <nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/hospital'} onClick={() => setMenuOpen(false)} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65'}`}><Icon size={17} />{label}</NavLink>)}</nav>
          </aside>
        </>
      )}
      <div className="md:pl-64">
        <header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-line bg-white px-5 lg:px-8">
          <div className="flex items-center gap-3"><button type="button" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-line md:hidden"><Menu size={19} /></button><p className="hidden text-sm font-bold text-ink/55 sm:block">{navigation.find((item) => item.path === location.pathname)?.label ?? 'Hospital Portal'}</p></div>
          <div className="flex items-center gap-2">
            {hospitalMemberships.length > 1 && <select value={activeHospitalId ?? ''} onChange={(event) => setActiveHospitalId(event.target.value)} className="hidden h-10 max-w-44 rounded-lg border border-line px-3 text-sm sm:block">{hospitalMemberships.map((item) => <option key={item.hospitalId} value={item.hospitalId}>{item.hospitalName}</option>)}</select>}
            <button type="button" onClick={() => setNotificationsOpen(true)} className="relative grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Hospital notifications"><Bell size={18} />{notifications.some((item) => item.unread) && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-error" />}</button>
            <button type="button" onClick={() => void signOut()} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button>
          </div>
        </header>
        <main className="p-5 lg:p-8">{children}{notificationsOpen && <Modal title="Hospital notifications" onClose={() => setNotificationsOpen(false)}>{notifications.length === 0 ? <p className="text-sm text-ink/55">No notifications yet.</p> : <div className="grid gap-3">{notifications.map((item) => <button type="button" key={item.id} onClick={() => { setSelectedNotification(item); setNotifications(notifications.map((row) => row.id === item.id ? { ...row, unread: false } : row)) }} className="flex w-full items-start gap-3 rounded-lg border border-line p-3 text-left hover:bg-surface"><Bell size={16} className="mt-1 shrink-0 text-accent-dark" /><span className="flex-1"><span className="block text-sm font-bold">{item.title}</span><span className="mt-1 block text-sm text-ink/55">{item.detail}</span></span><span className="text-xs text-ink/45">{item.time}</span></button>)}</div>}</Modal>}{selectedNotification && <Modal title={selectedNotification.title} onClose={() => setSelectedNotification(null)}><p className="text-sm leading-6 text-ink/65">{selectedNotification.detail}</p><p className="mt-4 text-xs text-ink/45">{selectedNotification.time}</p><button type="button" onClick={() => setSelectedNotification(null)} className="mt-5 h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Close</button></Modal>}</main>
      </div>
    </div>
  )
}

export function HospitalDashboardPage() {
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const [patients, setPatients] = useStoredState('medifile-hospital-patients', initialPatients)
  const [appointments] = useStoredState<HospitalAppointment[]>(demoAppointmentsKey, initialDemoAppointments)
  const [staff] = useStoredState('medifile-hospital-staff', initialStaff)
  const [doctorProfile] = useStoredState('medifile-doctor-profile', { fullName: 'Dr. Sarah Johnson', availability: 'Available' })
  const [departments, setDepartments] = useStoredState<HospitalDepartment[]>('medifile-hospital-departments', initialDepartments)
  const [overrides, setOverrides] = useStoredState<Record<string, number> | null>('medifile-hospital-dashboard-overrides', null)
  const [editStatsOpen, setEditStatsOpen] = useState(false)
  const [departmentToEdit, setDepartmentToEdit] = useState<HospitalDepartment | null>(null)
  const [departmentError, setDepartmentError] = useState('')
  const [dischargePrompt, setDischargePrompt] = useState<HospitalPatient | null>(() =>
    patients.find((item) => item.status === 'Admitted'
      && item.expectedDischargeDate === localDate(0)
      && !localStorage.getItem(`medifile-discharge-prompt-${item.id}-${localDate(0)}`)) ?? null)
  const [dashboardError, setDashboardError] = useState('')
  const hospitalName = membership?.hospitalName ?? 'City General Hospital'
  const todayAppointments = appointments.filter((item) => item.date === localDate(0)
    && item.status !== 'Cancelled' && item.status !== 'Rejected' && item.hospitalName === hospitalName)
  const calculatedStats = [
    { key: 'patientEntriesToday', value: patients.filter((item) => item.visitDay === 'Today').length, label: 'Patient entries today' },
    { key: 'currentlyAdmitted', value: patients.filter((item) => item.status === 'Admitted').length, label: 'Currently admitted' },
    { key: 'dischargedToday', value: patients.filter((item) => item.status === 'Discharged' && item.visitDay === 'Today').length, label: 'Discharged today' },
    { key: 'appointmentsToday', value: todayAppointments.length, label: "Today's appointments" },
    { key: 'availableDoctors', value: staff.filter((item) => item.role === 'doctor' && item.active
      && (item.name !== doctorProfile.fullName || doctorProfile.availability === 'Available')).length, label: 'Available doctors' },
    { key: 'availableBeds', value: departments.reduce((total, item) => total + Math.max(0, item.beds - item.occupied), 0), label: 'Available beds' },
  ]
  const stats = calculatedStats.map((item) => ({ ...item, value: overrides?.[item.key] ?? item.value }))
  const upcomingAppointments = appointments.filter((item) => item.date >= localDate(0)
    && item.status !== 'Cancelled' && item.status !== 'Rejected' && item.hospitalName === hospitalName).slice(0, 5)

  function saveStats(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setOverrides(Object.fromEntries(calculatedStats.map((item) => [item.key, Number(data.get(item.key))])))
    setEditStatsOpen(false)
  }

  function saveDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!departmentToEdit) return
    const data = new FormData(event.currentTarget)
    const beds = Number(data.get('beds'))
    const occupied = Number(data.get('occupied'))
    if (occupied > beds) {
      setDepartmentError('Occupied beds cannot exceed the department’s total beds.')
      return
    }
    setDepartments(departments.map((item) => item.name === departmentToEdit.name ? { ...item, beds, occupied } : item))
    setOverrides(null)
    clearDashboardOverrides()
    setDepartmentError('')
    setDepartmentToEdit(null)
  }

  function confirmScheduledDischarge() {
    if (!dischargePrompt) return
    const patient = dischargePrompt
    localStorage.setItem(`medifile-discharge-prompt-${patient.id}-${localDate(0)}`, 'shown')
    setPatients(patients.map((item) => item.id === patient.id
      ? { ...item, status: 'Discharged', room: 'Discharged', updated: 'Just now', visitDay: 'Today' }
      : item))
    if (patient.department) setDepartments(departments.map((item) => item.name === patient.department
      ? { ...item, occupied: Math.max(0, item.occupied - 1) }
      : item))
    setOverrides(null)
    clearDashboardOverrides()
    setDischargePrompt(null)
    try {
      addLocalNotification('medifile-hospital-notifications', 'Scheduled discharge confirmed', `${patient.name} was marked as discharged today.`)
      setDashboardError('')
    } catch (cause) {
      setDashboardError(cause instanceof Error ? cause.message : 'Discharge updated, but its notification could not be saved.')
    }
  }

  function dismissScheduledDischarge() {
    if (dischargePrompt) localStorage.setItem(`medifile-discharge-prompt-${dischargePrompt.id}-${localDate(0)}`, 'shown')
    setDischargePrompt(null)
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-extrabold">Hospital dashboard</h1><p className="mt-1 text-sm text-ink/55">{hospitalName} <span className="ml-2 rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Verified</span></p></div><Link to="/hospital/appointments" className="h-10 rounded-xl bg-accent-dark px-4 py-2.5 text-sm font-bold text-white">Add appointment</Link></div>
      {dashboardError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{dashboardError}</p>}
      <section className="mt-7 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{stats.map(({ key, value, label }) => <div key={key} className="rounded-xl border border-line bg-[#FCFCFD] p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold leading-5 text-ink/55">{label}</p></div>)}</div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><p className="text-xs text-ink/50">{overrides ? 'Showing manual dashboard values.' : 'Counts update from patient, appointment, staff, and bed records.'}</p><div className="flex gap-2"><button type="button" onClick={() => { setOverrides(null); clearDashboardOverrides() }} className="h-10 rounded-lg border border-line px-4 text-sm font-bold">Use automatic counts</button><button type="button" onClick={() => setEditStatsOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Pencil size={15} /> Edit counts</button></div></div>
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Bed status by department</h2><span className="text-xs text-ink/50">Edit occupancy here</span></div><div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Department</th><th>Total</th><th>Occupied</th><th>Available</th><th></th></tr></thead><tbody>{departments.map((department) => <tr key={department.name} className="border-b border-line last:border-0"><td className="py-3 font-bold">{department.name}</td><td>{department.beds}</td><td>{department.occupied}</td><td className="font-bold text-success">{department.beds - department.occupied}</td><td><button type="button" onClick={() => { setDepartmentError(''); setDepartmentToEdit(department) }} className="rounded-lg p-2 text-accent-dark" aria-label={`Edit ${department.name} bed capacity`}><Pencil size={15} /></button></td></tr>)}</tbody></table></div></div>
        <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Recent patient entries</h2><Link to="/hospital/patients" className="text-xs font-bold text-accent-dark">Patient directory</Link></div><div className="mt-4 space-y-3">{patients.filter((item) => item.visitDay === 'Today').slice(0, 5).map((patient) => <div key={patient.id} className="flex items-start gap-3 border-t border-line pt-3 first:border-0"><span className="mt-1 h-2 w-2 rounded-full bg-accent" /><div className="flex-1"><p className="text-sm font-bold">{patient.status === 'Discharged' ? 'Patient discharged' : patient.status === 'Admitted' ? 'New admission' : 'Patient entry'} · {patient.name}</p><p className="mt-1 text-xs text-ink/45">{patient.room} · {patient.updated}</p></div></div>)}{patients.every((item) => item.visitDay !== 'Today') && <p className="text-sm text-ink/55">No patient entries today.</p>}</div></div>
      </section>
      <section className="mt-5 rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Upcoming appointments</h2><Link to="/hospital/appointments" className="text-xs font-bold text-accent-dark">View all</Link></div>{upcomingAppointments.length === 0 ? <div className="mt-4"><EmptyState title="No upcoming appointments" detail="New appointment requests will appear here." /></div> : <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Patient</th><th>Department</th><th>Doctor</th><th>Date & time</th><th>Accepted by</th><th>Status</th></tr></thead><tbody>{upcomingAppointments.map((item) => <tr key={item.id} className="border-b border-line last:border-0"><td className="py-3 font-bold">{item.patient}</td><td>{item.department}</td><td>{item.doctor}</td><td>{appointmentDateLabel(item.date)}<br /><span className="text-xs text-ink/45">{formatAppointmentTime(item.time)}</span></td><td>{item.acceptedBy ?? '—'}</td><td><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' ? 'bg-success/10 text-success' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.status === 'Sent' ? 'Sent to doctor' : item.status}</span></td></tr>)}</tbody></table></div>}</section>
      {editStatsOpen && <Modal title="Edit dashboard counts" onClose={() => setEditStatsOpen(false)}><form onSubmit={saveStats} className="grid gap-4 sm:grid-cols-2">{calculatedStats.map((item) => <label key={item.key} className="text-sm font-bold">{item.label}<input required min="0" step="1" type="number" name={item.key} defaultValue={overrides?.[item.key] ?? item.value} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>)}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Manual values remain until you choose “Use automatic counts”. New records automatically update the calculated counts.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save dashboard counts</button></form></Modal>}
      {departmentToEdit && <Modal title={`Edit ${departmentToEdit.name} beds`} onClose={() => setDepartmentToEdit(null)}><form onSubmit={saveDepartment} className="grid gap-4"><label className="text-sm font-bold">Total beds<input required min="0" step="1" type="number" name="beds" defaultValue={departmentToEdit.beds} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Occupied beds<input required min="0" step="1" type="number" name="occupied" defaultValue={departmentToEdit.occupied} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{departmentError && <p role="alert" className="text-sm text-error">{departmentError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save bed status</button></form></Modal>}
      {dischargePrompt && <Modal title="Patient discharge is due today" onClose={dismissScheduledDischarge}><p className="text-sm leading-6 text-ink/65">The expected discharge date for <b>{dischargePrompt.name}</b> is today. Has this patient been discharged?</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={dismissScheduledDischarge} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">No, keep admitted</button><button type="button" onClick={confirmScheduledDischarge} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Yes, mark discharged</button></div></Modal>}
    </>
  )
}

export function HospitalPatientsPage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [patients, setPatients] = useStoredState('medifile-hospital-patients', initialPatients)
  const [records, setRecords] = useStoredState('medifile-hospital-records', [
    { id: 1, patientId: 'MF-4821', title: 'Cardiology follow-up', category: 'Consultation', date: localDate(0) },
  ])
  const [departments, setDepartments] = useStoredState<HospitalDepartment[]>('medifile-hospital-departments', initialDepartments)
  const [profile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [patientRecords] = useStoredState('medifile-records', initialMedicalRecords)
  const [medications] = useStoredState('medifile-medications', [])
  const [allergies] = useStoredState('medifile-allergies', [])
  const [conditions] = useStoredState('medifile-conditions', [])
  const [sharedAccess] = useStoredState('medifile-shared-access', [{ hospital: 'City General Hospital', expires: '2026-12-12', status: 'Active' }])
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const currentHospital = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospitalName = currentHospital?.hospitalName ?? 'City General Hospital'
  const [selected, setSelected] = useState<HospitalPatient | null>(null)
  const [recordFor, setRecordFor] = useState<HospitalPatient | null>(null)
  const [recordOpen, setRecordOpen] = useState(false)
  const [addPatientOpen, setAddPatientOpen] = useState(false)
  const [newPatientError, setNewPatientError] = useState('')
  const [recordError, setRecordError] = useState('')
  const [discharging, setDischarging] = useState<HospitalPatient | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [scannedCode, setScannedCode] = useState('')
  const [scanError, setScanError] = useState('')
  const hasActiveShare = (patientName: string | undefined) => patientName === profile.name && sharedAccess.some((item) =>
    item.hospital === hospitalName && item.status === 'Active' && item.expires >= localDate(0))
  const filters = ['All', 'Today', 'Tomorrow', 'Yesterday', 'Admitted', 'Discharged', 'Shared but Never Visited']
  const visible = patients.filter((patient) => {
    const matchesSearch = `${patient.name} ${patient.id} ${patient.summary}`.toLowerCase().includes(search.toLowerCase())
    const matchesFilter = filter === 'All'
      || patient.visitDay === filter
      || patient.status === filter
      || (filter === 'Shared but Never Visited' && !patient.hasVisited)
    return matchesSearch && matchesFilter
  })

  function addRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!recordFor) return
    const data = new FormData(event.currentTarget)
    const newRecord = {
      id: Date.now(),
      patientId: recordFor.id,
      title: String(data.get('title')).trim(),
      category: String(data.get('category')),
      date: String(data.get('date')),
    }
    try {
      if (hasActiveShare(recordFor.name)) {
        addLocalMedicalRecord({
          id: newRecord.id,
          date: newRecord.date,
          type: newRecord.category === 'Lab Results' ? 'Test report' : newRecord.category,
          description: newRecord.title,
          doctor: `${hospitalName} care team`,
          status: 'Added',
          patientName: recordFor.name,
        })
        addLocalNotification('medifile-notifications', 'New hospital record added', `${hospitalName} added “${newRecord.title}” to your medical records.`)
      }
      setRecords([...records, newRecord])
      setRecordError('')
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : 'Could not save this patient record.')
      return
    }
    setRecordOpen(false)
    setRecordFor(null)
  }

  function addPatient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const departmentName = String(data.get('department'))
    const department = departments.find((item) => item.name === departmentName)
    if (department && department.occupied >= department.beds) {
      setNewPatientError(`${department.name} has no available beds. Update bed capacity before admitting another patient.`)
      return
    }
    const name = String(data.get('name')).trim()
    const patient: HospitalPatient = {
      id: `MF-${Date.now().toString().slice(-6)}`,
      name,
      status: 'Admitted',
      summary: 'New admission',
      room: String(data.get('room')).trim() || departmentName,
      updated: 'Just now',
      visitDay: 'Today',
      hasVisited: true,
      department: departmentName,
      expectedDischargeDate: String(data.get('expectedDischargeDate')) || undefined,
    }
    setPatients([patient, ...patients])
    if (department) setDepartments(departments.map((item) => item.name === departmentName ? { ...item, occupied: item.occupied + 1 } : item))
    clearDashboardOverrides()
    setNewPatientError('')
    setAddPatientOpen(false)
    try {
      addLocalNotification('medifile-hospital-notifications', 'New patient admission', `${name} was added to ${departmentName} today.`)
    } catch (cause) {
      setNewPatientError(cause instanceof Error ? cause.message : 'Patient was admitted, but the notification could not be saved.')
    }
  }

  function confirmDischarge() {
    if (!discharging) return
    const patient = discharging
    setPatients(patients.map((item) => item.id === patient.id
      ? { ...item, status: 'Discharged', room: 'Discharged', updated: 'Just now', visitDay: 'Today' }
      : item))
    if (patient.department) setDepartments(departments.map((item) => item.name === patient.department
      ? { ...item, occupied: Math.max(0, item.occupied - 1) }
      : item))
    clearDashboardOverrides()
    setDischarging(null)
    try {
      addLocalNotification('medifile-hospital-notifications', 'Patient discharged', `${patient.name} was marked as discharged today.`)
    } catch (cause) {
      setNewPatientError(cause instanceof Error ? cause.message : 'Patient was discharged, but the notification could not be saved.')
    }
  }

  function requestPatientAccess() {
    try {
      addLocalNotification('medifile-notifications', 'Hospital access request', `${hospitalName} scanned your temporary QR code and is requesting permission to view your medical history. Review this request before granting access.`)
      setScannedCode('')
      setScanError('')
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Could not send the access request.')
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-extrabold">Patient directory</h1><p className="mt-1 text-sm text-ink/55">Manage admissions and review patient records when access is approved.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setScanError(''); setScanOpen(true) }} className="h-11 rounded-xl border border-line px-4 text-sm font-bold">Scan patient QR</button><button type="button" onClick={() => { setNewPatientError(''); setAddPatientOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Add patient / admission</button></div></div>
      {newPatientError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{newPatientError}</p>}
      <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search by name, MediFile code or patient ID" /></label>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">{filters.map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${filter === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
      {visible.length === 0 ? <div className="mt-5"><EmptyState title="No matching patients" detail="Try another name or MediFile code." /></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">{patient.id}</p></div><span className="shrink-0 rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{patient.status}</span></div><p className="mt-3 text-sm text-ink/55">{patient.summary}</p><div className="mt-4 flex items-center justify-between border-t border-line pt-3"><p className="text-xs font-bold text-ink/55">{patient.room}</p><div className="flex items-center gap-3"><button type="button" onClick={() => setSelected(patient)} className="text-xs font-extrabold text-accent-dark">Open profile</button>{patient.status === 'Admitted' && <button type="button" onClick={() => setDischarging(patient)} className="text-xs font-bold text-error">Discharge</button>}</div></div></div></div></article>)}</div>}
      {selected && <Modal title={selected.name} onClose={() => setSelected(null)}><p className="text-sm text-ink/55">{selected.id} · {selected.status} · {selected.room}</p><div className="mt-5 flex items-center justify-between"><h3 className="font-extrabold">Hospital records</h3><button type="button" onClick={() => { setRecordError(''); setRecordFor(selected); setSelected(null); setRecordOpen(true) }} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Add record</button></div><div className="mt-3 grid gap-2">{records.filter((record) => record.patientId === selected.id).map((record) => <div key={record.id} className="flex items-center justify-between rounded-lg border border-line p-3"><div><p className="text-sm font-bold">{record.title}</p><p className="mt-1 text-xs text-ink/45">{record.category}</p></div><span className="text-xs text-ink/45">{record.date}</span></div>)}</div>{records.every((record) => record.patientId !== selected.id) && <EmptyState title="No records added" detail="Add a hospital record when appropriate." />}{hasActiveShare(selected.name) ? <section className="mt-5 rounded-xl border border-line p-4"><h3 className="font-extrabold">Patient health summary</h3><div className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><p><b>Allergies:</b> {allergies.map((item: { name?: string }) => item.name).join(', ') || 'None listed'}</p><p><b>Medications:</b> {medications.map((item: { name?: string }) => item.name).join(', ') || 'None listed'}</p><p><b>Conditions:</b> {conditions.map((item: { name?: string }) => item.name).join(', ') || 'None listed'}</p></div><div className="mt-3"><p className="text-sm font-bold">Patient medical records</p><div className="mt-2 grid gap-2">{patientRecords.filter((record: { patientName?: string }) => !record.patientName || record.patientName === selected.name).slice(0, 5).map((record: { id: string | number; date: string; type: string; description: string }) => <p key={record.id} className="rounded-lg bg-surface p-3 text-xs leading-5"><b>{record.type}</b> · {record.description} <span className="text-ink/45">({record.date})</span></p>)}</div></div></section> : <p className="mt-5 rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">Patient health summaries are hidden until the patient grants access.</p>}{selected.status === 'Admitted' && <button type="button" onClick={() => { setSelected(null); setDischarging(selected) }} className="mt-5 h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Discharge patient</button>}</Modal>}
      {recordOpen && recordFor && <Modal title={`Add record for ${recordFor.name}`} onClose={() => { setRecordOpen(false); setRecordFor(null) }}><form onSubmit={addRecord} className="grid gap-4"><label className="text-sm font-bold">Record title<input required name="title" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Category<select name="category" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Consultation</option><option>Lab Results</option><option>Prescription</option><option>Discharge Summary</option><option>Other</option></select></label><label className="text-sm font-bold">Record date<input required type="date" name="date" defaultValue={localDate(0)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{recordError && <p role="alert" className="text-sm text-error">{recordError}</p>}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">A record is added to the patient portal only when the matching patient has granted this hospital access.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save record</button></form></Modal>}
      {addPatientOpen && <Modal title="Add patient admission" onClose={() => setAddPatientOpen(false)}><form onSubmit={addPatient} className="grid gap-4"><label className="text-sm font-bold">Patient full name<input required name="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Department<select name="department" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm">{departments.map((department) => <option key={department.name}>{department.name}</option>)}</select></label><label className="text-sm font-bold">Ward / room<input name="room" placeholder="Ward 4 / Room 12" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Expected discharge date (optional)<input type="date" name="expectedDischargeDate" min={localDate(0)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /><span className="mt-1 block text-xs font-normal text-ink/50">If set to today, the dashboard will ask you to confirm discharge.</span></label>{newPatientError && <p role="alert" className="text-sm text-error">{newPatientError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Confirm admission</button></form></Modal>}
      {discharging && <Modal title="Confirm patient discharge" onClose={() => setDischarging(null)}><p className="text-sm leading-6 text-ink/65">Mark <b>{discharging.name}</b> as discharged today? The hospital dashboard and department bed availability will update.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setDischarging(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">No, keep admitted</button><button type="button" onClick={confirmDischarge} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Yes, discharge</button></div></Modal>}
      {scanOpen && <Modal title="Scan a patient QR code" onClose={() => setScanOpen(false)}><QrScanner onScan={(code) => { setScannedCode(code); setScanOpen(false); setScanError('') }} /></Modal>}
      {scannedCode && <Modal title="Patient access request" onClose={() => setScannedCode('')}><p className="text-sm leading-6 text-ink/65">QR code scanned. Send a request to the patient to review and approve access before viewing medical history.</p><p className="mt-3 break-all rounded-lg bg-surface p-3 text-xs font-bold">{scannedCode}</p>{scanError && <p role="alert" className="mt-3 text-sm text-error">{scanError}</p>}<button type="button" onClick={requestPatientAccess} className="mt-5 h-11 w-full rounded-xl bg-accent-dark text-sm font-bold text-white">Request patient approval</button></Modal>}
    </>
  )
}

export function HospitalAppointmentsPage() {
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState(false)
  const [appointments, setAppointments] = useStoredState<HospitalAppointment[]>(demoAppointmentsKey, initialDemoAppointments)
  const [staff] = useStoredState<HospitalStaffMember[]>('medifile-hospital-staff', initialStaff)
  const [selectedAppointment, setSelectedAppointment] = useState<HospitalAppointment | null>(null)
  const [assignmentDoctor, setAssignmentDoctor] = useState('')
  const [actionError, setActionError] = useState('')
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const currentHospital = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospitalName = currentHospital?.hospitalName ?? 'City General Hospital'
  const availableDoctors = staff.filter((item) => item.role === 'doctor' && item.active)
  const filters = ['All', 'Today', 'Upcoming', 'Pending', 'Sent', 'Accepted', 'Completed', 'Cancelled', 'Rejected']
  const visible = appointments.filter((item) => {
    if (item.hospitalName !== hospitalName) return false
    if (filter === 'All') return true
    if (filter === 'Today') return item.date === localDate(0)
    if (filter === 'Upcoming') return item.date >= localDate(0) && item.status !== 'Completed' && item.status !== 'Cancelled' && item.status !== 'Rejected'
    return item.status === filter
  })

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setAppointments([...appointments, {
      id: Date.now(),
      patient: String(data.get('patient')).trim(),
      concern: String(data.get('reason') || 'General consultation').trim(),
      department: String(data.get('department')),
      doctor: String(data.get('doctor') || 'Unassigned').trim(),
      date: String(data.get('date')),
      time: String(data.get('time')),
      status: 'Pending',
      priority: String(data.get('priority')),
      hospitalName,
      sentToDoctor: false,
      requestedBy: 'hospital',
      notes: String(data.get('notes')).trim(),
    }])
    clearDashboardOverrides()
    setOpen(false)
  }

  function updateStatus(id: number, status: HospitalAppointment['status']) {
    setAppointments(appointments.map((item) => item.id === id ? { ...item, status } : item))
    clearDashboardOverrides()
  }

  function reviewAppointment(appointment: HospitalAppointment) {
    setAssignmentDoctor(availableDoctors.some((doctor) => doctor.name === appointment.doctor) ? appointment.doctor : '')
    setActionError('')
    setSelectedAppointment(appointment)
  }

  function sendToDoctor(appointment: HospitalAppointment, doctorName: string) {
    if (!availableDoctors.some((doctor) => doctor.name === doctorName)) {
      setActionError('Choose an active linked doctor before sending this appointment.')
      return false
    }
    const updated = appointments.map((item) => item.id === appointment.id
      ? { ...item, doctor: doctorName, status: 'Sent' as const, sentToDoctor: true }
      : item)
    setAppointments(updated)
    clearDashboardOverrides()
    try {
      addLocalNotification('medifile-doctor-notifications', 'Appointment sent by hospital', `${appointment.patient} · ${appointment.concern} at ${hospitalName}, ${appointment.date} ${formatAppointmentTime(appointment.time)}. Assigned to ${doctorName}; review and accept or reject it in your appointments.`)
      setActionError('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Appointment was sent, but the doctor notification could not be saved.')
    }
    return true
  }

  function sendAllPending() {
    const pending = visible.filter((item) => item.status === 'Pending'
      && availableDoctors.some((doctor) => doctor.name === item.doctor))
    if (pending.length === 0) {
      setActionError('Assign an active doctor to pending appointments before sending them.')
      return
    }
    const pendingIds = new Set(pending.map((item) => item.id))
    setAppointments(appointments.map((item) => pendingIds.has(item.id)
      ? { ...item, status: 'Sent', sentToDoctor: true }
      : item))
    clearDashboardOverrides()
    try {
      pending.forEach((item) => addLocalNotification('medifile-doctor-notifications', 'Appointment sent by hospital', `${item.patient} · ${item.concern} at ${hospitalName}, ${item.date} ${formatAppointmentTime(item.time)}. Assigned to ${item.doctor}; review and accept or reject it in your appointments.`))
      setActionError('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Appointments were sent, but one or more doctor notifications could not be saved.')
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">Appointments</h1>
          <p className="mt-1 text-sm text-ink/55">Review patient requests, assign an active doctor, then send the appointment.</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">New appointment</button>
      </div>
      {actionError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{actionError}</p>}
      <div className="mt-7 flex gap-2 overflow-x-auto pb-2">
        {filters.map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${filter === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}
      </div>
      {visible.length === 0
        ? <div className="mt-5"><EmptyState title={`No ${filter.toLowerCase()} appointments`} detail="Try another appointment category." /></div>
        : <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1220px] text-left text-sm">
              <thead><tr className="border-b border-line text-xs text-ink/45"><th className="px-5 py-4">Patient</th><th>Request</th><th>Concern</th><th>Department</th><th>Doctor</th><th>Date &amp; time</th><th>Accepted by</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {visible.map((item) => <tr key={item.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4 font-bold">{item.patient}</td>
                  <td>{item.requestedBy === 'patient' ? 'Patient booking' : 'Hospital booking'}</td>
                  <td>{item.concern}</td>
                  <td>{item.department}</td>
                  <td>{item.doctor}</td>
                  <td>{appointmentDateLabel(item.date)}<br /><span className="text-xs text-ink/45">{formatAppointmentTime(item.time)}</span></td>
                  <td>{item.acceptedBy ?? '—'}</td>
                  <td><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' || item.status === 'Completed' ? 'bg-success/10 text-success' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.status === 'Sent' ? 'Sent to doctor' : item.status}</span></td>
                  <td><div className="flex gap-2">
                    {item.status === 'Pending' && <>
                      <button type="button" onClick={() => reviewAppointment(item)} className="rounded-lg border border-line px-3 py-2 text-xs font-bold">Review</button>
                      <button type="button" onClick={() => availableDoctors.some((doctor) => doctor.name === item.doctor) ? sendToDoctor(item, item.doctor) : reviewAppointment(item)} className="rounded-lg bg-accent-dark px-3 py-2 text-xs font-bold text-white">{availableDoctors.some((doctor) => doctor.name === item.doctor) ? 'Send to doctor' : 'Assign & send'}</button>
                    </>}
                    {item.status === 'Sent' && <span className="rounded-lg bg-surface px-3 py-2 text-xs text-ink/55">Waiting for doctor</span>}
                    {item.status !== 'Cancelled' && item.status !== 'Completed' && item.status !== 'Rejected' && <button type="button" onClick={() => updateStatus(item.id, 'Cancelled')} className="rounded-lg border border-error/30 px-3 py-2 text-xs font-bold text-error">Cancel</button>}
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>}
      {visible.some((item) => item.status === 'Pending') && <div className="mt-5 flex justify-end"><button type="button" onClick={sendAllPending} className="rounded-xl bg-accent-dark px-4 py-3 text-sm font-bold text-white">Send assigned pending appointments</button></div>}
      {selectedAppointment && <Modal title="Review appointment request" onClose={() => setSelectedAppointment(null)}>
        <div className="grid gap-3 text-sm">
          <p><b>Patient:</b> {selectedAppointment.patient}</p>
          <p><b>Reason:</b> {selectedAppointment.concern}</p>
          <p><b>Department:</b> {selectedAppointment.department}</p>
          <p><b>Requested time:</b> {selectedAppointment.date} · {formatAppointmentTime(selectedAppointment.time)}</p>
          {selectedAppointment.notes && <p><b>Notes:</b> {selectedAppointment.notes}</p>}
          <label className="text-sm font-bold">Assign to active doctor
            <select value={assignmentDoctor} onChange={(event) => setAssignmentDoctor(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm">
              <option value="">Select a doctor</option>
              {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.name}>{doctor.name}{doctor.specialization ? ` · ${doctor.specialization}` : ''}</option>)}
            </select>
          </label>
          {availableDoctors.length === 0 && <p role="alert" className="text-sm text-error">No active doctors are available. Add or activate a doctor in staff management first.</p>}
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={() => { updateStatus(selectedAppointment.id, 'Cancelled'); setSelectedAppointment(null) }} className="h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Cancel request</button>
          <button type="button" onClick={() => { if (sendToDoctor(selectedAppointment, assignmentDoctor)) setSelectedAppointment(null) }} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Approve and send</button>
        </div>
      </Modal>}
      {open && <Modal title="New appointment" onClose={() => setOpen(false)}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Patient" name="patient"><input required name="patient" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Department" name="department"><select name="department" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>General</option><option>Cardiology</option><option>Neurology</option><option>Orthopedics</option><option>Emergency</option></select></Field>
          <Field label="Preferred doctor" name="doctor">
            <select name="doctor" defaultValue="Unassigned" className="h-11 w-full rounded-xl border border-line px-3 text-sm">
              <option value="Unassigned">Assign later</option>
              {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.name}>{doctor.name}{doctor.specialization ? ` · ${doctor.specialization}` : ''}</option>)}
            </select>
          </Field>
          <Field label="Priority" name="priority"><select name="priority" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Normal</option><option>Priority</option><option>Emergency</option></select></Field>
          <Field label="Date" name="date" type="date"><input required min={localDate(0)} type="date" name="date" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Time" name="time" type="time"><input required type="time" name="time" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Reason" name="reason" required={false}><input name="reason" className="h-11 w-full rounded-xl border border-line px-3 text-sm sm:col-span-2" /></Field>
          <label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3 text-sm" /></label>
          <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Create pending appointment</button>
        </form>
      </Modal>}
    </>
  )
}

export function HospitalStaffPage() {
  const [tab, setTab] = useState('Doctors')
  const [staff, setStaff] = useStoredState<HospitalStaffMember[]>('medifile-hospital-staff', initialStaff)
  const [doctorProfile, setDoctorProfile] = useStoredState('medifile-doctor-profile', { fullName: 'Dr. Sarah Johnson', availability: 'Available' })
  const [requests, setRequests] = useStoredState('medifile-hospital-link-requests', initialLinkRequests)
  const [departments, setDepartments] = useStoredState<HospitalDepartment[]>('medifile-hospital-departments', initialDepartments)
  const [doctorLinks, setDoctorLinks] = useStoredState<DoctorHospitalLink[]>(doctorHospitalLinksKey, [])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [selectedDepartment, setSelectedDepartment] = useState<HospitalDepartment | null>(null)
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null)
  const [departmentError, setDepartmentError] = useState('')
  const [doctorCode, setDoctorCode] = useState('')
  const [linkError, setLinkError] = useState('')
  const [scanOpen, setScanOpen] = useState(false)
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const currentHospital = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospitalId = activeHospitalId ?? 'hospital-city-general'
  const hospitalName = currentHospital?.hospitalName ?? 'City General Hospital'
  const tabs = ['Doctors', 'Nurses', 'Paramedical Staff', 'Link requests']
  const visible = staff.filter((item) => tab === 'Doctors' ? item.role === 'doctor' : tab === 'Nurses' ? item.role === 'nurse' : tab === 'Paramedical Staff' ? item.role === 'paramedical' : false)

  function isStaffActive(item: HospitalStaffMember) {
    return item.active && (item.name !== doctorProfile.fullName || doctorProfile.availability === 'Available')
  }

  function toggleStaff(item: HospitalStaffMember) {
    if (item.role === 'doctor' && item.name === doctorProfile.fullName) {
      setDoctorProfile({ ...doctorProfile, availability: isStaffActive(item) ? 'Offline' : 'Available' })
    } else {
      setStaff(staff.map((member) => member.id === item.id ? { ...member, active: !member.active } : member))
    }
    clearDashboardOverrides()
  }

  function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const role = String(data.get('role')) as HospitalStaffMember['role']
    const department = String(data.get('department'))
    setStaff([...staff, {
      id: String(Date.now()),
      name,
      email: String(data.get('email')).trim(),
      role,
      department,
      detail: `${role === 'doctor' ? 'Doctor' : role === 'nurse' ? 'Nursing staff' : 'Paramedical staff'} · ${department}`,
      active: true,
      qualification: role === 'doctor' ? String(data.get('qualification')).trim() : undefined,
      specialization: role === 'doctor' ? String(data.get('specialization')).trim() : undefined,
      experience: role === 'doctor' ? String(data.get('experience')) : undefined,
    }])
    clearDashboardOverrides()
    setInviteOpen(false)
    setTab(role === 'doctor' ? 'Doctors' : role === 'nurse' ? 'Nurses' : 'Paramedical Staff')
  }

  function updateRequest(id: number, status: HospitalLinkRequest['status']) {
    setRequests(requests.map((request) => request.id === id ? { ...request, status } : request))
  }

  function linkDoctor(code = doctorCode) {
    const shared = findDoctorProfileShareCode(code)
    if (!shared) {
      setLinkError('This doctor code is invalid or expired. Ask the doctor to generate a new five-minute code.')
      return
    }

    const profile = shared.profile
    const existing = staff.find((item) => item.role === 'doctor' && item.name.toLowerCase() === profile.fullName.toLowerCase())
    const doctor: HospitalStaffMember = {
      id: existing?.id ?? `linked-${shared.code}`,
      name: profile.fullName,
      email: existing?.email ?? 'Shared doctor profile',
      role: 'doctor',
      department: profile.specialization || 'General',
      detail: `${profile.qualification} · ${profile.specialization} · ${profile.experience} years`,
      active: profile.availability === 'Available',
      qualification: profile.qualification,
      specialization: profile.specialization,
      experience: profile.experience,
      phone: profile.phone,
      registrationNumber: profile.registrationNumber,
      linkedCode: shared.code,
    }
    setStaff((current) => current.some((item) => item.id === doctor.id)
      ? current.map((item) => item.id === doctor.id ? { ...item, ...doctor } : item)
      : [...current, doctor])
    setDoctorLinks((current) => [
      ...current.filter((item) => item.hospitalId !== hospitalId),
      { hospitalId, hospitalName },
    ])
    clearDashboardOverrides()
    setTab('Doctors')
    setDoctorCode('')
    setLinkError('')
  }

  function saveDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedDepartment) return
    const data = new FormData(event.currentTarget)
    const beds = Number(data.get('beds'))
    const occupied = Number(data.get('occupied'))
    if (occupied > beds) {
      setDepartmentError('Occupied beds cannot exceed the department’s total beds.')
      return
    }
    setDepartments(departments.map((item) => item.name === selectedDepartment.name ? { ...item, beds, occupied } : item))
    clearDashboardOverrides()
    setDepartmentError('')
    setSelectedDepartment(null)
  }

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Staff management</h1><p className="mt-1 text-sm text-ink/55">Manage staff availability and doctor details. Bed status is managed from the hospital dashboard.</p></div><button type="button" onClick={() => setInviteOpen(true)} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Add staff</button></div>
      <div className="mt-7 flex gap-2 overflow-x-auto border-b border-line">{tabs.map((item) => <button type="button" key={item} onClick={() => setTab(item)} className={`shrink-0 border-b-2 px-3 pb-3 text-sm font-bold ${tab === item ? 'border-accent-dark text-accent-dark' : 'border-transparent text-ink/50'}`}>{item}</button>)}</div>
      <section className="mt-5 rounded-xl border border-line bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent-dark"><Link2 size={18} /></span>
          <div><h2 className="font-extrabold">Link a doctor profile</h2><p className="mt-1 text-xs text-ink/55">Scan or enter the doctor’s five-minute share code. Links are stored locally in this preview.</p></div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={doctorCode} onChange={(event) => { setDoctorCode(event.target.value); setLinkError('') }} aria-label="Doctor profile code" placeholder="DOC-…" className="h-11 flex-1 rounded-xl border border-line px-3 text-sm" />
          <button type="button" onClick={() => setScanOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-bold"><QrCode size={16} />Scan code</button>
          <button type="button" onClick={() => linkDoctor()} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Link doctor</button>
        </div>
        {linkError && <p role="alert" className="mt-3 text-sm text-error">{linkError}</p>}
        <p className="mt-3 text-xs text-ink/50">{doctorLinks.some((item) => item.hospitalId === hospitalId) ? `This hospital has ${staff.filter((item) => item.role === 'doctor' && item.linkedCode).length} linked doctor profile(s).` : 'No doctor profile has been linked to this hospital yet.'}</p>
      </section>
      {tab === 'Departments' ? <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{departments.map((department) => <article key={department.name} className="rounded-xl border border-line bg-white p-5"><Building2 size={20} className="text-accent-dark" /><h2 className="mt-4 font-extrabold">{department.name}</h2><p className="mt-1 text-sm text-ink/55">{department.occupied} occupied · {department.beds - department.occupied} available of {department.beds}</p><button type="button" onClick={() => { setDepartmentError(''); setSelectedDepartment(department) }} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-accent-dark"><Pencil size={14} /> Edit bed status</button></article>)}</div> : tab === 'Link requests' ? <div className="mt-5 grid gap-4">{requests.map((request) => <article key={request.id} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center"><div className="grid h-11 w-11 place-items-center rounded-full bg-accent-dark text-xs font-bold text-white">{request.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}</div><div className="flex-1"><h2 className="font-extrabold">{request.name}</h2><p className="mt-1 text-sm text-ink/55">{request.qualification}</p></div><p className="text-xs text-ink/45">{request.action}</p>{request.status === 'Pending' ? <div className="flex gap-2"><button type="button" onClick={() => updateRequest(request.id, 'Accepted')} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Approve</button><button type="button" onClick={() => updateRequest(request.id, 'Declined')} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Decline</button></div> : <span className={`rounded-full px-2 py-1 text-xs font-bold ${request.status === 'Accepted' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{request.status}</span>}</article>)}</div> : visible.length === 0 ? <div className="mt-5"><EmptyState title={`No ${tab.toLowerCase()} found`} detail="Add staff to populate this section." /></div> : tab === 'Doctors' ? <div className="mt-5 grid gap-3">{visible.map((item) => { const active = isStaffActive(item); return <article key={item.id} className="overflow-hidden rounded-xl border border-line bg-white"><div className="flex items-center gap-4 p-4"><button type="button" onClick={() => setExpandedStaffId(expandedStaffId === item.id ? null : item.id)} aria-expanded={expandedStaffId === item.id} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-dark text-xs font-extrabold text-white">{item.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}</span><span className="min-w-0"><span className="block font-extrabold">{item.name}</span><span className="mt-1 block text-xs text-ink/55">{item.specialization ?? item.department} · {item.experience ?? '—'} years</span></span></button><span className={`rounded-full px-2 py-1 text-xs font-bold ${active ? 'bg-success/10 text-success' : 'bg-surface text-ink/45'}`}>{active ? 'Active' : 'Inactive'}</span><button type="button" onClick={() => toggleStaff(item)} className="text-xs font-bold text-accent-dark">{active ? 'Deactivate' : 'Reactivate'}</button></div>{expandedStaffId === item.id && <div className="grid gap-2 border-t border-line bg-surface/50 p-4 text-sm sm:grid-cols-2"><p><b>Specialty:</b> {item.specialization ?? item.department}</p><p><b>Qualification:</b> {item.qualification ?? item.detail.split(' · ')[0]}</p><p><b>Experience:</b> {item.experience ? `${item.experience} years` : 'Not provided'}</p><p><b>Department:</b> {item.department}</p><p className="sm:col-span-2"><b>Email:</b> {item.email}</p></div>}</article>})}</div> : <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">{item.name}</h2><p className="mt-1 text-sm text-ink/55">{item.detail}</p><p className="mt-1 text-xs text-ink/45">{item.email}</p><div className="mt-4 flex items-center justify-between"><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.active ? 'bg-success/10 text-success' : 'bg-surface text-ink/45'}`}>{item.active ? 'Active' : 'Inactive'}</span><button type="button" onClick={() => { setStaff(staff.map((member) => member.id === item.id ? { ...member, active: !member.active } : member)); clearDashboardOverrides() }} className="text-xs font-bold text-accent-dark">{item.active ? 'Deactivate' : 'Reactivate'}</button></div></article>)}</div>}
      {inviteOpen && <Modal title="Add staff member" onClose={() => setInviteOpen(false)}><form onSubmit={invite} className="grid gap-4"><label className="text-sm font-bold">Full name<input required name="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Email address<input required type="email" name="email" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Staff role<select name="role" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option value="doctor">Doctor</option><option value="nurse">Nurse</option><option value="paramedical">Paramedical staff</option></select></label><label className="text-sm font-bold">Department<select name="department" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm">{departments.map((department) => <option key={department.name}>{department.name}</option>)}</select></label><label className="text-sm font-bold">Qualification<input name="qualification" placeholder="MBBS, MD" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Specialty<input name="specialization" placeholder="Cardiology" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Experience (years)<input name="experience" type="number" min="0" defaultValue="0" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save staff member</button></form></Modal>}
      {scanOpen && <Modal title="Scan doctor profile code" onClose={() => setScanOpen(false)}><QrScanner instructions="Allow camera access and hold the doctor’s five-minute profile QR code inside the frame." onScan={(code) => { setDoctorCode(code); setLinkError(''); setScanOpen(false) }} /></Modal>}
      {selectedDepartment && <Modal title={`Edit ${selectedDepartment.name} bed status`} onClose={() => setSelectedDepartment(null)}><form onSubmit={saveDepartment} className="grid gap-4"><label className="text-sm font-bold">Total beds<input required min="0" step="1" type="number" name="beds" defaultValue={selectedDepartment.beds} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Occupied beds<input required min="0" step="1" type="number" name="occupied" defaultValue={selectedDepartment.occupied} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{departmentError && <p role="alert" className="text-sm text-error">{departmentError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save bed status</button></form><p className="mt-3 text-xs text-ink/55">Assigned staff: {staff.filter((item) => item.department === selectedDepartment.name).map((item) => item.name).join(', ') || 'None'}</p></Modal>}
    </>
  )
}

export function HospitalProfilePage() {
  const { hospitalMemberships, activeHospitalId } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const [hospital, setHospital] = useStoredState('medifile-hospital-profile', {
    name: membership?.hospitalName ?? 'City General Hospital',
    registration_number: 'CGH-REG-2026-018',
    address: '24 Central Avenue, Mumbai',
    phone: '+91 98765 43210',
    email: 'admin@citygeneral.example',
    website: '',
    status: 'verified',
  })
  const [saved, setSaved] = useState(false)
  const [documentNames, setDocumentNames] = useState<string[]>([])

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setHospital({
      ...hospital,
      name: String(data.get('name')).trim(),
      address: String(data.get('address')).trim(),
      phone: String(data.get('phone')).trim(),
      email: String(data.get('email')).trim(),
      website: String(data.get('website')).trim(),
    })
    setSaved(true)
  }
  return (
    <>
      <div><h1 className="text-2xl font-extrabold">Hospital profile</h1><p className="mt-1 text-sm text-ink/55">Basic information, verification and settings.</p></div>
      {hospital && (
        <div className="mt-7 grid gap-5 lg:grid-cols-[280px_1fr]">
          <aside className="rounded-xl border border-line bg-white p-5">
            <div className="grid h-20 w-20 place-items-center rounded-2xl bg-accent-dark text-white"><Building2 size={34} /></div>
            <h2 className="mt-5 font-extrabold">{hospital.name}</h2>
            <div className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${hospital.status === 'verified' ? 'bg-success/10 text-success' : hospital.status === 'rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>
              {hospital.status === 'verified' ? <CheckCircle2 size={14} /> : <ShieldCheck size={14} />}{hospital.status}
            </div>
          </aside>
          <section className="rounded-xl border border-line bg-white p-5 sm:p-7">
            {saved && <p className="mb-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Profile saved locally for this browser preview.</p>}
            <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
              <Field label="Hospital name" name="name"><input name="name" required defaultValue={hospital.name} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Registration number" name="registration_number" required={false}><input name="registration_number" readOnly defaultValue={hospital.registration_number} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm" /></Field>
              <Field label="Address" name="address" required={false}><input name="address" defaultValue={hospital.address ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" defaultValue={hospital.phone ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Email" name="email" required={false}><input name="email" type="email" defaultValue={hospital.email ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Hospital website" name="website" required={false}><input name="website" type="url" defaultValue={hospital.website} placeholder="https://" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <label className="text-sm font-bold sm:col-span-2">Verification documents<span className="mt-2 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 py-5 text-center text-ink/55"><Upload size={20} /><span className="mt-2 block text-xs">Choose files for this preview (not uploaded)</span>{documentNames.length > 0 && <span className="mt-2 block text-xs font-bold text-ink/70">{documentNames.join(', ')}</span>}<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => setDocumentNames(Array.from(event.currentTarget.files ?? []).map((file) => file.name))} className="sr-only" /></span></label>
              <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save hospital profile</button>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
