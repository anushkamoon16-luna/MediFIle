import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  Activity, Bell, Building2, CalendarDays, CheckCircle2, Link2,
  Menu, Pencil, QrCode, RefreshCw, Search, ShieldCheck, Users, UserRound, X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { QrScanner } from '@/components/QrScanner'
import { formatAppointmentDate, formatAppointmentTime, localDate, localDateFromDate, type Appointment } from '@/lib/appointments'
import { linkDoctorToHospital } from '@/services/sharingService'
import type { MedicalRecord } from '@/lib/medicalRecordTypes'
import { createAccessRequest } from '@/services/backendService'
import { createHospitalAdmission, createHospitalDepartment, createHospitalStaffInvitation, getHospitalPatientSummary, getHospitalProfile, listHospitalDepartments, listHospitalDoctors, listHospitalNursingStaff, listHospitalPatientRequests, resolveMediFileCode, saveHospitalProfile, setHospitalAdmissionStatus, setHospitalStaffActive, unlinkDoctorFromHospital, updateHospitalDepartment, uploadHospitalRecord } from '@/services/hospitalService'
import { createNotification, listMedicalRecords, listNotifications, markNotificationRead } from '@/services/patientDataService'
import type { ClinicalSummary } from '@/services/patientDataService'
import { createHospitalAppointment, listHospitalAppointments, updateHospitalAppointment } from '@/services/appointmentService'
import { supabase } from '@/lib/supabase'

type HospitalPatient = {
  id: string
  name: string
  status: string
  summary: string
  room: string
  updated: string
  visitDay: string
  hasVisited: boolean
  source: 'admission' | 'request'
  familyMemberId?: string | null
  admissionId?: string
  patientProfileId?: string
  department?: string
  expectedDischargeDate?: string
}

type HospitalAppointment = Appointment & {
  hospitalId: string
  doctorProfileId: string | null
  patientProfileId: string | null
  familyMemberId: string | null
}

type SharedHospitalPatient = {
  key: string
  patientProfileId: string
  familyMemberId: string | null
  name: string
  expiresAt: string
}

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
  id: string
  name: string
  beds: number
  occupied: number
}

function mapHospitalDoctor(doctor: Awaited<ReturnType<typeof listHospitalDoctors>>[number]): HospitalStaffMember {
  return {
    id: doctor.id,
    name: doctor.fullName,
    email: doctor.email,
    role: 'doctor',
    department: doctor.specialization || 'General',
    detail: `${doctor.qualification} · ${doctor.specialization} · ${doctor.experience} years`,
    active: doctor.availability === 'Available',
    qualification: doctor.qualification,
    specialization: doctor.specialization,
    experience: doctor.experience,
    phone: doctor.phone,
    registrationNumber: doctor.registrationNumber,
  }
}

function appointmentDateLabel(date: string) {
  return formatAppointmentDate(date)
}

function doctorMatchesDepartment(doctor: HospitalStaffMember, department: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
  const specialty = normalize(doctor.specialization ?? doctor.department)
  const target = normalize(department)
  if (!target) return true
  if (!specialty) return false
  return specialty === 'general' || specialty === 'generalmedicine'
    || specialty === target || specialty.includes(target) || target.includes(specialty)
}

async function loadHospitalPatients(hospitalId: string): Promise<HospitalPatient[]> {
  const [requestRows, admissionRows] = await Promise.all([
    listHospitalPatientRequests(hospitalId),
    supabase.from('hospital_admissions')
      .select('id,patient_name,department,room,status,expected_discharge_date,created_at')
      .eq('hospital_id', hospitalId)
      .order('created_at', { ascending: false }),
  ])
  if (admissionRows.error) throw admissionRows.error
  const requestedByPatient = new Map<string, HospitalPatient>()
  for (const request of requestRows) {
    const shared = Boolean(request.permission_expires_at && new Date(request.permission_expires_at) > new Date())
    const requestKey = `${request.patient_profile_id}:${request.family_member_id ?? 'self'}`
    const candidate: HospitalPatient = {
      id: `request-${requestKey}`,
      patientProfileId: request.patient_profile_id,
      familyMemberId: request.family_member_id,
      name: request.patient_name,
      status: shared ? 'Shared' : request.request_status === 'pending' ? 'Pending approval' : request.request_status,
      summary: request.purpose,
      room: 'Not admitted',
      updated: new Date(request.created_at).toLocaleString(),
      visitDay: formatAppointmentDate(localDateFromDate(new Date(request.created_at))),
      hasVisited: false,
      source: 'request',
    }
    const previous = requestedByPatient.get(requestKey)
    const priority = candidate.status === 'Shared' ? 2 : candidate.status === 'Pending approval' ? 1 : 0
    const previousPriority = previous?.status === 'Shared' ? 2 : previous?.status === 'Pending approval' ? 1 : 0
    if (!previous || priority > previousPriority) {
      requestedByPatient.set(requestKey, candidate)
    }
  }
  const requested = [...requestedByPatient.values()]
  const admissions: HospitalPatient[] = (admissionRows.data ?? []).map((admission) => ({
    id: `admission-${admission.id}`,
    admissionId: admission.id,
    name: admission.patient_name,
    status: admission.status,
    summary: admission.department,
    room: admission.room || admission.department,
    updated: new Date(admission.created_at).toLocaleString(),
    visitDay: formatAppointmentDate(localDateFromDate(new Date(admission.created_at))),
    hasVisited: true,
    department: admission.department,
    expectedDischargeDate: admission.expected_discharge_date ?? undefined,
    source: 'admission',
  }))
  return [...requested, ...admissions]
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
  const [signOutError, setSignOutError] = useState('')
  const [notifications, setNotifications] = useState<Awaited<ReturnType<typeof listNotifications>>>([])
  const [selectedNotification, setSelectedNotification] = useState<(typeof notifications)[number] | null>(null)
  const [notificationError, setNotificationError] = useState('')
  const location = useLocation()
  const { hospitalMemberships, activeHospitalId, setActiveHospitalId, signOut, userId } = useAuth()
  useEffect(() => {
    if (!userId) {
      setNotifications([])
      return
    }
    let active = true
    async function refreshNotifications() {
      const rows = await listNotifications()
      if (active) {
        setNotifications(rows)
        setNotificationError('')
      }
    }
    void refreshNotifications().catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not load hospital notifications.'))
    const channel = supabase.channel(`hospital-notifications-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_profile_id=eq.${userId}`,
      }, () => {
        void refreshNotifications().catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not refresh hospital notifications.'))
      })
      .subscribe()
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [userId])

  async function openNotification(item: (typeof notifications)[number]) {
    setSelectedNotification(item)
    if (item.read_at) return
    try {
      await markNotificationRead(item.id)
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((row) => row.id === item.id ? { ...row, read_at: readAt } : row))
      setSelectedNotification({ ...item, read_at: readAt })
      setNotificationError('')
    } catch (cause) {
      setNotificationError(cause instanceof Error ? cause.message : 'Could not mark notification as read.')
    }
  }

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
            <button type="button" onClick={() => setNotificationsOpen(true)} className="relative grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Hospital notifications"><Bell size={18} />{notifications.some((item) => !item.read_at) && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-error" />}</button>
            <button type="button" onClick={() => { setSignOutError(''); void signOut().catch((cause) => setSignOutError(cause instanceof Error ? cause.message : 'Could not sign out.')) }} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button>
          </div>
        </header>
        <main className="p-5 lg:p-8">{signOutError && <p role="alert" className="mb-4 rounded-lg bg-error/5 p-3 text-sm text-error">{signOutError}</p>}{children}{notificationsOpen && <Modal title="Hospital notifications" onClose={() => setNotificationsOpen(false)}>{notificationError && <p role="alert" className="mb-3 text-sm text-error">{notificationError}</p>}{notifications.length === 0 ? <p className="text-sm text-ink/55">No notifications yet.</p> : <div className="grid gap-3">{notifications.map((item) => <button type="button" key={item.id} onClick={() => void openNotification(item)} className="flex w-full items-start gap-3 rounded-lg border border-line p-3 text-left hover:bg-surface"><Bell size={16} className="mt-1 shrink-0 text-accent-dark" /><span className="flex-1"><span className="block text-sm font-bold">{item.title}</span><span className="mt-1 block text-sm text-ink/55">{item.body}</span></span><span className="text-xs text-ink/45">{new Date(item.created_at).toLocaleString()}</span></button>)}</div>}</Modal>}{selectedNotification && <Modal title={selectedNotification.title} onClose={() => setSelectedNotification(null)}><p className="text-sm leading-6 text-ink/65">{selectedNotification.body}</p><p className="mt-4 text-xs text-ink/45">{new Date(selectedNotification.created_at).toLocaleString()}</p>{notificationError && <p role="alert" className="mt-3 text-sm text-error">{notificationError}</p>}<button type="button" onClick={() => setSelectedNotification(null)} className="mt-5 h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Close</button></Modal>}</main>
      </div>
    </div>
  )
}

export function HospitalDashboardPage() {
  const { activeHospitalId, hospitalMemberships, userId } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const [patients, setPatients] = useState<HospitalPatient[]>([])
  const [appointments, setAppointments] = useState<HospitalAppointment[]>([])
  const [staff, setStaff] = useState<HospitalStaffMember[]>([])
  const [departments, setDepartments] = useState<HospitalDepartment[]>([])
  const [departmentToEdit, setDepartmentToEdit] = useState<HospitalDepartment | null>(null)
  const [departmentError, setDepartmentError] = useState('')
  const [dischargePrompt, setDischargePrompt] = useState<HospitalPatient | null>(null)
  const [dashboardError, setDashboardError] = useState('')
  const hospitalName = membership?.hospitalName ?? 'Hospital'
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setDepartments([])
      return () => { active = false }
    }
    listHospitalDepartments(activeHospitalId)
      .then((rows) => { if (active) setDepartments(rows) })
      .catch((cause) => { if (active) setDashboardError(cause instanceof Error ? cause.message : 'Could not load hospital departments.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      return () => { active = false }
    }
    listHospitalDoctors(activeHospitalId)
      .then((doctors) => {
        if (active) setStaff(doctors.map((doctor) => ({
          id: doctor.id,
          name: doctor.fullName,
          email: doctor.email,
          role: 'doctor',
          department: doctor.specialization || 'General',
          detail: `${doctor.qualification} · ${doctor.specialization} · ${doctor.experience} years`,
          active: doctor.availability === 'Available',
          qualification: doctor.qualification,
          specialization: doctor.specialization,
          experience: doctor.experience,
          phone: doctor.phone,
          registrationNumber: doctor.registrationNumber,
        })))
      })
      .catch((cause) => { if (active) setDashboardError(cause instanceof Error ? cause.message : 'Could not load hospital doctors.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setAppointments([])
      return () => { active = false }
    }
    listHospitalAppointments(activeHospitalId)
      .then((rows) => { if (active) setAppointments(rows) })
      .catch((cause) => { if (active) setDashboardError(cause instanceof Error ? cause.message : 'Could not load hospital appointments.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setPatients([])
      return () => { active = false }
    }
    loadHospitalPatients(activeHospitalId)
      .then((rows) => {
        if (!active) return
        setPatients(rows)
        setDischargePrompt(rows.find((item) => item.source === 'admission'
          && item.status === 'Admitted'
          && item.expectedDischargeDate === localDate(0)) ?? null)
      })
      .catch((cause) => {
        if (active) setDashboardError(cause instanceof Error ? cause.message : 'Could not load hospital patient data.')
      })
    return () => { active = false }
  }, [activeHospitalId])
  const todayAppointments = appointments.filter((item) => item.date === localDate(0)
    && item.status !== 'Cancelled' && item.status !== 'Rejected' && item.hospitalName === hospitalName)
  const calculatedStats = [
    { key: 'patientEntriesToday', value: patients.filter((item) => item.visitDay === 'Today').length, label: 'Patient entries today' },
    { key: 'currentlyAdmitted', value: patients.filter((item) => item.status === 'Admitted').length, label: 'Currently admitted' },
    { key: 'dischargedToday', value: patients.filter((item) => item.status === 'Discharged' && item.visitDay === 'Today').length, label: 'Discharged today' },
    { key: 'appointmentsToday', value: todayAppointments.length, label: "Today's appointments" },
    { key: 'availableDoctors', value: staff.filter((item) => item.role === 'doctor' && item.active).length, label: 'Available doctors' },
    { key: 'availableBeds', value: departments.reduce((total, item) => total + Math.max(0, item.beds - item.occupied), 0), label: 'Available beds' },
  ]
  const stats = calculatedStats
  const upcomingAppointments = appointments.filter((item) => item.date >= localDate(0)
    && item.status !== 'Cancelled' && item.status !== 'Rejected' && item.hospitalName === hospitalName).slice(0, 5)

  async function saveDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!departmentToEdit) return
    const data = new FormData(event.currentTarget)
    const beds = Number(data.get('beds'))
    const occupied = Number(data.get('occupied'))
    if (occupied > beds) {
      setDepartmentError('Occupied beds cannot exceed the department’s total beds.')
      return
    }
    try {
      await updateHospitalDepartment({ id: departmentToEdit.id, beds, occupied })
      setDepartments((current) => current.map((item) => item.id === departmentToEdit.id ? { ...item, beds, occupied } : item))
    } catch (cause) {
      setDepartmentError(cause instanceof Error ? cause.message : 'Could not save department bed capacity.')
      return
    }
    setDepartmentError('')
    setDepartmentToEdit(null)
  }

  async function confirmScheduledDischarge() {
    const admissionId = dischargePrompt?.admissionId
    if (!dischargePrompt || !admissionId) return
    if (!userId) {
      setDashboardError('Your hospital account is not available. Please sign in again.')
      return
    }
    const patient = dischargePrompt
    try {
      await setHospitalAdmissionStatus({ admissionId, status: 'Discharged', room: 'Discharged' })
      setPatients(patients.map((item) => item.id === patient.id
        ? { ...item, status: 'Discharged', room: 'Discharged', updated: 'Just now', visitDay: 'Today' }
        : item))
      if (activeHospitalId) setDepartments(await listHospitalDepartments(activeHospitalId))
      setDischargePrompt(null)
      setDashboardError('')
    } catch (cause) {
      setDashboardError(cause instanceof Error ? cause.message : 'Could not save the patient discharge.')
      return
    }
    try {
      await createNotification({
        recipientProfileId: userId,
        type: 'hospital_discharge',
        title: 'Scheduled discharge confirmed',
        body: `${patient.name} was marked as discharged today.`,
        link: '/hospital/patients',
      })
    } catch (cause) {
      setDashboardError(`Discharge was saved, but its notification could not be saved: ${cause instanceof Error ? cause.message : 'Unknown error'}`)
    }
  }

  function dismissScheduledDischarge() {
    setDischargePrompt(null)
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-extrabold">Hospital dashboard</h1><p className="mt-1 text-sm text-ink/55">{hospitalName}{membership?.hospitalStatus === 'verified' && <span className="ml-2 rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Verified</span>}</p></div><Link to="/hospital/appointments" className="h-10 rounded-xl bg-accent-dark px-4 py-2.5 text-sm font-bold text-white">Add appointment</Link></div>
      {dashboardError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{dashboardError}</p>}
      <section className="mt-7 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{stats.map(({ key, value, label }) => <div key={key} className="rounded-xl border border-line bg-[#FCFCFD] p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold leading-5 text-ink/55">{label}</p></div>)}</div>
        <p className="mt-5 border-t border-line pt-4 text-xs text-ink/50">Counts update from patient, appointment, staff, and bed records.</p>
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-extrabold">Bed status by department</h2>
            <Link to="/hospital/staff?tab=Departments" className="text-xs font-bold text-accent-dark">{departments.length === 0 ? 'Set up departments' : 'Manage departments'}</Link>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Department</th><th>Total</th><th>Occupied</th><th>Available</th><th></th></tr></thead>
              <tbody>{departments.map((department) => <tr key={department.id} className="border-b border-line last:border-0"><td className="py-3 font-bold">{department.name}</td><td>{department.beds}</td><td>{department.occupied}</td><td className="font-bold text-success">{department.beds - department.occupied}</td><td><button type="button" onClick={() => { setDepartmentError(''); setDepartmentToEdit(department) }} className="rounded-lg p-2 text-accent-dark" aria-label={`Edit ${department.name} bed capacity`}><Pencil size={15} /></button></td></tr>)}</tbody>
            </table>
            {departments.length === 0 && <p className="py-4 text-sm text-ink/55">No departments set up yet. Add one to configure beds and schedule appointments.</p>}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Recent patient entries</h2><Link to="/hospital/patients" className="text-xs font-bold text-accent-dark">Patient directory</Link></div><div className="mt-4 space-y-3">{patients.filter((item) => item.visitDay === 'Today').slice(0, 5).map((patient) => <div key={patient.id} className="flex items-start gap-3 border-t border-line pt-3 first:border-0"><span className="mt-1 h-2 w-2 rounded-full bg-accent" /><div className="flex-1"><p className="text-sm font-bold">{patient.status === 'Discharged' ? 'Patient discharged' : patient.status === 'Admitted' ? 'New admission' : 'Patient entry'} · {patient.name}</p><p className="mt-1 text-xs text-ink/45">{patient.room} · {patient.updated}</p></div></div>)}{patients.every((item) => item.visitDay !== 'Today') && <p className="text-sm text-ink/55">No patient entries today.</p>}</div></div>
      </section>
      <section className="mt-5 rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Upcoming appointments</h2><Link to="/hospital/appointments" className="text-xs font-bold text-accent-dark">View all</Link></div>{upcomingAppointments.length === 0 ? <div className="mt-4"><EmptyState title="No upcoming appointments" detail="New appointment requests will appear here." /></div> : <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Patient</th><th>Department</th><th>Doctor</th><th>Date & time</th><th>Accepted by</th><th>Status</th></tr></thead><tbody>{upcomingAppointments.map((item) => <tr key={item.id} className="border-b border-line last:border-0"><td className="py-3 font-bold">{item.patient}</td><td>{item.department}</td><td>{item.doctor}</td><td>{appointmentDateLabel(item.date)}<br /><span className="text-xs text-ink/45">{formatAppointmentTime(item.time)}</span></td><td>{item.acceptedBy ?? '—'}</td><td><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' ? 'bg-success/10 text-success' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.status === 'Sent' ? 'Sent to doctor' : item.status}</span></td></tr>)}</tbody></table></div>}</section>
      {departmentToEdit && <Modal title={`Edit ${departmentToEdit.name} beds`} onClose={() => setDepartmentToEdit(null)}><form onSubmit={saveDepartment} className="grid gap-4"><label className="text-sm font-bold">Total beds<input required min="0" step="1" type="number" name="beds" defaultValue={departmentToEdit.beds} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Occupied beds<input required min="0" step="1" type="number" name="occupied" defaultValue={departmentToEdit.occupied} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{departmentError && <p role="alert" className="text-sm text-error">{departmentError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save bed status</button></form></Modal>}
      {dischargePrompt && <Modal title="Patient discharge is due today" onClose={dismissScheduledDischarge}><p className="text-sm leading-6 text-ink/65">The expected discharge date for <b>{dischargePrompt.name}</b> is today. Has this patient been discharged?</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={dismissScheduledDischarge} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">No, keep admitted</button><button type="button" onClick={confirmScheduledDischarge} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Yes, mark discharged</button></div></Modal>}
    </>
  )
}

export function HospitalPatientsPage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [patients, setPatients] = useState<HospitalPatient[]>([])
  const [records, setRecords] = useState<MedicalRecord[]>([])
  const [patientClinicalSummary, setPatientClinicalSummary] = useState<ClinicalSummary | null>(null)
  const [departments, setDepartments] = useState<HospitalDepartment[]>([])
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const currentHospital = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospitalName = currentHospital?.hospitalName ?? 'Hospital'
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selected, setSelected] = useState<HospitalPatient | null>(null)
  const [recordFor, setRecordFor] = useState<HospitalPatient | null>(null)
  const [recordOpen, setRecordOpen] = useState(false)
  const [recordSaving, setRecordSaving] = useState(false)
  const [recordLoading, setRecordLoading] = useState(false)
  const [addPatientOpen, setAddPatientOpen] = useState(false)
  const [newPatientError, setNewPatientError] = useState('')
  const [recordError, setRecordError] = useState('')
  const [discharging, setDischarging] = useState<HospitalPatient | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [manualCodeOpen, setManualCodeOpen] = useState(false)
  const [scannedCode, setScannedCode] = useState('')
  const [scanError, setScanError] = useState('')
  const [patientError, setPatientError] = useState('')

  const refreshPatients = useCallback(async () => {
    if (!activeHospitalId) return
    const updatedPatients = await loadHospitalPatients(activeHospitalId)
    setPatients(updatedPatients)
    setSelected((current) => {
      if (!current) return current
      const updated = updatedPatients.find((patient) => patient.id === current.id && patient.source === current.source)
      return updated ?? (current.source === 'request' ? { ...current, status: 'Access ended' } : current)
    })
  }, [activeHospitalId])

  const refreshDirectory = useCallback(async () => {
    if (!activeHospitalId) {
      setLoading(false)
      return
    }
    setRefreshing(true)
    try {
      await refreshPatients()
      setPatientError('')
    } catch (cause) {
      setPatientError(cause instanceof Error ? cause.message : 'Could not load the hospital patient directory.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [activeHospitalId, refreshPatients])

  useEffect(() => {
    const refresh = () => { void refreshDirectory() }
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') refresh() }
    refresh()
    const interval = window.setInterval(refreshWhenVisible, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [refreshDirectory])

  useEffect(() => {
    let active = true
    if (!selected?.patientProfileId || selected.status !== 'Shared') {
      setRecords([])
      setPatientClinicalSummary(null)
      setRecordError('')
      setRecordLoading(false)
      return () => { active = false }
    }
    if (!activeHospitalId) return () => { active = false }
    setRecordError('')
    setRecordLoading(true)
    Promise.all([
      getHospitalPatientSummary({
        hospitalId: activeHospitalId,
        patientProfileId: selected.patientProfileId,
        familyMemberId: selected.familyMemberId ?? null,
      }),
      listMedicalRecords(),
    ])
      .then(([summary, rows]) => {
        if (!active) return
        setPatientClinicalSummary(summary)
        setRecords(rows.filter((row) => row.owner_profile_id === selected.patientProfileId && row.family_member_id === (selected.familyMemberId ?? null)).map((row) => ({
          id: row.id,
          date: row.record_date,
          type: row.category,
          description: row.description ? `${row.title} — ${row.description}` : row.title,
          doctor: row.provider_name ?? 'Not specified',
          status: row.verification_status,
        })))
      })
      .catch((cause) => {
        if (active) setRecordError(cause instanceof Error ? cause.message : 'Could not load shared records.')
      })
      .finally(() => { if (active) setRecordLoading(false) })
    return () => { active = false }
  }, [activeHospitalId, selected?.familyMemberId, selected?.patientProfileId, selected?.status])

  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setDepartments([])
      return () => { active = false }
    }
    listHospitalDepartments(activeHospitalId)
      .then((rows) => { if (active) setDepartments(rows) })
      .catch((cause) => { if (active) setPatientError(cause instanceof Error ? cause.message : 'Could not load hospital departments.') })
    return () => { active = false }
  }, [activeHospitalId])

  const filters = ['All', 'Today', 'Tomorrow', 'Yesterday', 'Admitted', 'Discharged', 'Shared but Never Visited']
  const visible = patients.filter((patient) => {
    const matchesSearch = `${patient.name} ${patient.id} ${patient.summary}`.toLowerCase().includes(search.toLowerCase())
    const matchesFilter = filter === 'All'
      || patient.visitDay === filter
      || patient.status === filter
      || (filter === 'Shared but Never Visited' && patient.status === 'Shared' && !patient.hasVisited)
    return matchesSearch && matchesFilter
  })

  async function addRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!recordFor?.patientProfileId || !activeHospitalId) return
    const data = new FormData(event.currentTarget)
    setRecordSaving(true)
    try {
      const category = String(data.get('category'))
      const attachment = data.get('attachment')
      await uploadHospitalRecord({
        hospitalId: activeHospitalId,
        patientId: recordFor.patientProfileId,
        familyMemberId: recordFor.familyMemberId,
        title: String(data.get('title')).trim(),
        category: category === 'Lab Results' ? 'blood_test' : category === 'Prescription' ? 'prescription' : category === 'Discharge Summary' ? 'discharge_summary' : 'other',
        date: String(data.get('date')),
        file: attachment instanceof File && attachment.size > 0 ? attachment : undefined,
      })
      const patientRecords = await listMedicalRecords()
      setRecords(patientRecords.filter((record) => record.owner_profile_id === recordFor.patientProfileId && record.family_member_id === (recordFor.familyMemberId ?? null)).map((record) => ({
        id: record.id,
        date: record.record_date,
        type: record.category,
        description: record.description ? `${record.title} — ${record.description}` : record.title,
        doctor: record.provider_name ?? hospitalName,
        status: record.verification_status,
      })))
      setRecordError('')
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : 'Could not save this patient record.')
      setRecordSaving(false)
      return
    }
    setRecordOpen(false)
    setRecordFor(null)
    setRecordSaving(false)
  }

  async function addPatient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeHospitalId) return
    const data = new FormData(event.currentTarget)
    const departmentName = String(data.get('department'))
    const department = departments.find((item) => item.name === departmentName)
    if (department && department.occupied >= department.beds) {
      setNewPatientError(`${department.name} has no available beds. Update bed capacity before admitting another patient.`)
      return
    }
    const name = String(data.get('name')).trim()
    try {
      await createHospitalAdmission({
        hospitalId: activeHospitalId,
        patientName: name,
        department: departmentName,
        room: String(data.get('room')).trim() || departmentName,
        expectedDischargeDate: String(data.get('expectedDischargeDate')) || null,
      })
      setDepartments(await listHospitalDepartments(activeHospitalId))
      await refreshPatients()
      setNewPatientError('')
      setAddPatientOpen(false)
    } catch (cause) {
      setNewPatientError(cause instanceof Error ? cause.message : 'Could not save the hospital admission.')
    }
  }

  async function confirmDischarge() {
    const admissionId = discharging?.admissionId
    if (!discharging || !admissionId) return
    try {
      await setHospitalAdmissionStatus({ admissionId, status: 'Discharged', room: 'Discharged' })
      if (activeHospitalId) setDepartments(await listHospitalDepartments(activeHospitalId))
      await refreshPatients()
      setDischarging(null)
    } catch (cause) {
      setNewPatientError(cause instanceof Error ? cause.message : 'Patient was discharged, but the notification could not be saved.')
    }
  }

  async function requestPatientAccess() {
    try {
      if (!activeHospitalId) throw new Error('Select an active hospital before requesting patient access.')
      const patient = await resolveMediFileCode(scannedCode)
      if (patient.type !== 'patient') throw new Error('Scan a patient MediFile QR code.')
      await createAccessRequest({
        patientProfileId: patient.profileId,
        familyMemberId: patient.familyMemberId,
        purpose: `Care for ${patient.fullName} at ${hospitalName}`,
        categories: ['blood_test', 'prescription', 'xray', 'mri', 'ct_scan', 'ultrasound', 'discharge_summary', 'vaccination', 'medical_certificate', 'other'],
        durationHours: 24,
        hospitalId: activeHospitalId,
      })
      await refreshPatients()
      setScannedCode('')
      setScanError('')
    } catch (cause) {
      setScanError(cause instanceof Error ? cause.message : 'Could not send the access request.')
    }
  }

  function submitPatientCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code')).trim()
    setManualCodeOpen(false)
    setScannedCode(code)
    setScanError('')
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-extrabold">Patient directory</h1><p className="mt-1 text-sm text-ink/55">Manage hospital admissions and review patient records only after approval.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={refreshing} onClick={() => void refreshDirectory()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-bold disabled:opacity-50"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />Refresh</button><button type="button" onClick={() => { setScanError(''); setScanOpen(true) }} className="h-11 rounded-xl border border-line px-4 text-sm font-bold">Scan patient QR</button><button type="button" onClick={() => { setScanError(''); setManualCodeOpen(true) }} className="h-11 rounded-xl border border-line px-4 text-sm font-bold">Enter patient code</button><button type="button" onClick={() => { setNewPatientError(''); setAddPatientOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Add patient / admission</button></div></div>
      {patientError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{patientError}</p>}
      {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading patient directory...</p>}
      {newPatientError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{newPatientError}</p>}
      <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search by name, MediFile code or patient ID" /></label>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">{filters.map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${filter === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
      {visible.length === 0 ? <div className="mt-5"><EmptyState title={loading ? 'Loading patients' : 'No matching patients'} detail="Scan a patient QR or enter their temporary share code to request access." /></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">{patient.source === 'request' ? patient.familyMemberId ? 'Family profile' : 'MediFile patient' : patient.department}</p></div><span className="shrink-0 rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{patient.status}</span></div><p className="mt-3 text-sm text-ink/55">{patient.summary}</p><div className="mt-4 flex items-center justify-between border-t border-line pt-3"><p className="text-xs font-bold text-ink/55">{patient.room}</p><div className="flex items-center gap-3"><button type="button" onClick={() => { setRecordError(''); setPatientClinicalSummary(null); setSelected(patient) }} className="text-xs font-extrabold text-accent-dark">Open profile</button>{patient.status === 'Admitted' && <button type="button" onClick={() => setDischarging(patient)} className="text-xs font-bold text-error">Discharge</button>}</div></div></div></div></article>)}</div>}
      {selected && <Modal title={selected.name} onClose={() => setSelected(null)}>
        <p className="text-sm text-ink/55">{selected.status} · {selected.room}</p>
        {recordError && <p role="alert" className="mt-3 text-sm text-error">{recordError}</p>}
        {recordLoading && <p role="status" className="mt-3 text-sm text-ink/55">Loading consented health information...</p>}
        {patientClinicalSummary && selected.status === 'Shared' && <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <section className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Medical history</h3><p className="mt-2 text-sm text-ink/60">{patientClinicalSummary.history.map((item) => `${item.title}${item.type ? ` (${item.type})` : ''}${item.details ? `: ${item.details}` : ''}`).join('; ') || 'No medical history recorded.'}</p></section>
          <section className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Symptoms</h3><p className="mt-2 text-sm text-ink/60">{patientClinicalSummary.symptoms.map((item) => `${item.recorded_at}: ${item.symptom ?? 'Symptom'}${item.severity ? ` (${item.severity})` : ''}${item.notes ? ` · ${item.notes}` : ''}`).join('; ') || 'No symptoms recorded.'}</p></section>
          <section className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Allergies</h3><p className="mt-2 text-sm text-ink/60">{[...patientClinicalSummary.allergies.map((item) => `${item.name}${item.severity ? ` (${item.severity})` : ''}${item.reaction ? `: ${item.reaction}` : ''}`), patientClinicalSummary.allergies_summary].filter(Boolean).join('; ') || 'No allergies recorded.'}</p></section>
          <section className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Medications</h3><p className="mt-2 text-sm text-ink/60">{[...patientClinicalSummary.medications.map((item) => `${item.name}${item.dosage ? ` ${item.dosage}` : ''}${item.frequency ? ` · ${item.frequency}` : ''}`), patientClinicalSummary.medications_summary].filter(Boolean).join('; ') || 'No medications recorded.'}</p></section>
          <section className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Conditions</h3><p className="mt-2 text-sm text-ink/60">{[...patientClinicalSummary.conditions.map((item) => `${item.name}${item.status ? ` (${item.status})` : ''}`), patientClinicalSummary.conditions_summary].filter(Boolean).join('; ') || 'No conditions recorded.'}</p></section>
        </div>}
        <div className="mt-5 flex items-center justify-between"><h3 className="font-extrabold">Shared medical records</h3>{selected.patientProfileId && selected.status === 'Shared' && <button type="button" onClick={() => { setRecordError(''); setRecordFor(selected); setSelected(null); setRecordOpen(true) }} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Add record</button>}</div>
        <div className="mt-3 grid gap-2">{records.map((record) => <div key={record.id} className="flex items-center justify-between rounded-lg border border-line p-3"><div><p className="text-sm font-bold">{record.description}</p><p className="mt-1 text-xs text-ink/45">{record.type}</p></div><span className="text-xs text-ink/45">{record.date}</span></div>)}</div>
        {records.length === 0 && !recordLoading && <EmptyState title={selected.status === 'Shared' ? 'No records available' : selected.status === 'Access ended' ? 'Access ended' : 'Patient approval required'} detail={selected.status === 'Shared' ? 'No shared records are currently available.' : selected.status === 'Access ended' ? 'The patient’s access has ended or been revoked.' : 'The patient must approve the request before records can be viewed.'} />}
        {selected.status === 'Admitted' && selected.admissionId && <button type="button" onClick={() => { setSelected(null); setDischarging(selected) }} className="mt-5 h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Discharge patient</button>}
      </Modal>}
      {recordOpen && recordFor && <Modal title={`Add record for ${recordFor.name}`} onClose={() => { setRecordOpen(false); setRecordFor(null) }}><form onSubmit={addRecord} className="grid gap-4"><label className="text-sm font-bold">Record title<input required name="title" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Category<select name="category" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Consultation</option><option>Lab Results</option><option>Prescription</option><option>Discharge Summary</option><option>Other</option></select></label><label className="text-sm font-bold">Record date<input required type="date" name="date" defaultValue={localDate(0)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Attach report, prescription, photo, or PDF<input type="file" name="attachment" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-2 block w-full text-sm" /></label>{recordError && <p role="alert" className="text-sm text-error">{recordError}</p>}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">A record is added to the patient portal only when the matching patient has granted this hospital access. Attachments are stored in private medical-record storage.</p><button disabled={recordSaving} type="submit" className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-60">{recordSaving ? 'Saving…' : 'Save record'}</button></form></Modal>}
      {addPatientOpen && <Modal title="Add patient admission" onClose={() => setAddPatientOpen(false)}><form onSubmit={addPatient} className="grid gap-4"><label className="text-sm font-bold">Patient full name<input required name="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Department<select required name="department" defaultValue="" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option value="" disabled>Select a department</option>{departments.map((department) => <option key={department.id}>{department.name}</option>)}</select></label><label className="text-sm font-bold">Ward / room<input name="room" placeholder="Ward 4 / Room 12" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Expected discharge date (optional)<input type="date" name="expectedDischargeDate" min={localDate(0)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /><span className="mt-1 block text-xs font-normal text-ink/50">If set to today, the dashboard will ask you to confirm discharge.</span></label>{newPatientError && <p role="alert" className="text-sm text-error">{newPatientError}</p>}<button disabled={departments.length === 0} type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50">Confirm admission</button>{departments.length === 0 && <p className="text-xs text-ink/55">A department must be created before admitting a patient.</p>}</form></Modal>}
      {discharging && <Modal title="Confirm patient discharge" onClose={() => setDischarging(null)}><p className="text-sm leading-6 text-ink/65">Mark <b>{discharging.name}</b> as discharged today? The hospital dashboard and department bed availability will update.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setDischarging(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">No, keep admitted</button><button type="button" onClick={confirmDischarge} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Yes, discharge</button></div></Modal>}
      {manualCodeOpen && <Modal title="Enter patient share code" onClose={() => setManualCodeOpen(false)}><form onSubmit={submitPatientCode} className="grid gap-4"><label className="text-sm font-bold">Temporary patient code or share link<input required name="code" autoComplete="off" placeholder="Paste the code or link from the patient" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><p className="text-xs leading-5 text-ink/55">This sends an access request. You can view records only after the patient approves it.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Continue</button></form></Modal>}
      {scanOpen && <Modal title="Scan a patient QR code" onClose={() => setScanOpen(false)}><QrScanner onScan={(code) => { setScannedCode(code); setScanOpen(false); setScanError('') }} /></Modal>}
      {scannedCode && <Modal title="Patient access request" onClose={() => setScannedCode('')}><p className="text-sm leading-6 text-ink/65">Send a request to the patient to review and approve access before viewing medical history.</p><p className="mt-3 break-all rounded-lg bg-surface p-3 text-xs font-bold">{scannedCode}</p>{scanError && <p role="alert" className="mt-3 text-sm text-error">{scanError}</p>}<button type="button" onClick={requestPatientAccess} className="mt-5 h-11 w-full rounded-xl bg-accent-dark text-sm font-bold text-white">Request patient approval</button></Modal>}
    </>
  )
}

export function HospitalAppointmentsPage() {
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState(false)
  const [appointments, setAppointments] = useState<HospitalAppointment[]>([])
  const [staff, setStaff] = useState<HospitalStaffMember[]>([])
  const [departments, setDepartments] = useState<HospitalDepartment[]>([])
  const [sharedPatients, setSharedPatients] = useState<SharedHospitalPatient[]>([])
  const [selectedPatientKey, setSelectedPatientKey] = useState('')
  const [patientName, setPatientName] = useState('')
  const [appointmentDepartment, setAppointmentDepartment] = useState('')
  const [appointmentDoctor, setAppointmentDoctor] = useState('')
  const [selectedAppointment, setSelectedAppointment] = useState<HospitalAppointment | null>(null)
  const [assignmentDoctor, setAssignmentDoctor] = useState('')
  const [actionError, setActionError] = useState('')
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const currentHospital = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospitalName = currentHospital?.hospitalName ?? 'Hospital'
  const availableDoctors = staff.filter((item) => item.role === 'doctor' && item.active)
  const departmentDoctors = availableDoctors.filter((doctor) => doctorMatchesDepartment(doctor, appointmentDepartment))
  const reviewDoctors = selectedAppointment
    ? availableDoctors.filter((doctor) => doctorMatchesDepartment(doctor, selectedAppointment.department))
    : []
  const refreshAppointments = useCallback(async () => {
    if (!activeHospitalId) {
      setAppointments([])
      return
    }
    setAppointments(await listHospitalAppointments(activeHospitalId))
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setStaff([])
      return () => { active = false }
    }
    listHospitalDoctors(activeHospitalId)
      .then((doctors) => {
        if (active) setStaff(doctors.map((doctor) => ({
          id: doctor.id,
          name: doctor.fullName,
          email: doctor.email,
          role: 'doctor',
          department: doctor.specialization || 'General',
          detail: `${doctor.qualification} · ${doctor.specialization} · ${doctor.experience} years`,
          active: doctor.availability === 'Available',
          qualification: doctor.qualification,
          specialization: doctor.specialization,
          experience: doctor.experience,
          phone: doctor.phone,
          registrationNumber: doctor.registrationNumber,
        })))
      })
      .catch((cause) => { if (active) setActionError(cause instanceof Error ? cause.message : 'Could not load linked doctors.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setSharedPatients([])
      return () => { active = false }
    }
    listHospitalPatientRequests(activeHospitalId)
      .then((requests) => {
        if (!active) return
        const now = Date.now()
        setSharedPatients(requests.flatMap((request) => {
          if (!request.permission_expires_at || new Date(request.permission_expires_at).getTime() <= now) return []
          return [{
            key: `${request.patient_profile_id}:${request.family_member_id ?? 'self'}`,
            patientProfileId: request.patient_profile_id,
            familyMemberId: request.family_member_id,
            name: request.patient_name,
            expiresAt: request.permission_expires_at,
          }]
        }))
      })
      .catch((cause) => { if (active) setActionError(cause instanceof Error ? cause.message : 'Could not load patients with active sharing consent.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    let active = true
    refreshAppointments()
      .catch((cause) => { if (active) setActionError(cause instanceof Error ? cause.message : 'Could not load appointments.') })
    return () => { active = false }
  }, [refreshAppointments])
  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setDepartments([])
      return () => { active = false }
    }
    listHospitalDepartments(activeHospitalId)
      .then((rows) => { if (active) setDepartments(rows) })
      .catch((cause) => { if (active) setActionError(cause instanceof Error ? cause.message : 'Could not load hospital departments.') })
    return () => { active = false }
  }, [activeHospitalId])
  useEffect(() => {
    if (!activeHospitalId) return
    const refresh = () => {
      void refreshAppointments().catch((cause) => setActionError(cause instanceof Error ? cause.message : 'Could not refresh appointments.'))
    }
    const channel = supabase.channel(`hospital-appointments-${activeHospitalId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'hospital_appointments',
        filter: `hospital_id=eq.${activeHospitalId}`,
      }, refresh)
      .subscribe()
    const refreshTimer = window.setInterval(refresh, 15000)
    return () => {
      window.clearInterval(refreshTimer)
      void supabase.removeChannel(channel)
    }
  }, [activeHospitalId, refreshAppointments])
  const filters = ['All', 'Today', 'Upcoming', 'Pending', 'Sent', 'Accepted', 'Completed', 'Cancelled', 'Rejected']
  const visible = appointments.filter((item) => {
    if (item.hospitalName !== hospitalName) return false
    if (filter === 'All') return true
    if (filter === 'Today') return item.date === localDate(0)
    if (filter === 'Upcoming') return item.date >= localDate(0) && item.status !== 'Completed' && item.status !== 'Cancelled' && item.status !== 'Rejected'
    return item.status === filter
  })

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeHospitalId) {
      setActionError('Select an active hospital before creating an appointment.')
      return
    }
    const data = new FormData(event.currentTarget)
    const selectedPatient = sharedPatients.find((item) => item.key === selectedPatientKey)
    const doctorId = String(data.get('doctor') || '')
    const doctor = departmentDoctors.find((item) => item.id === doctorId)
    const department = String(data.get('department'))
    if (doctorId && !doctor) {
      setActionError('Choose an active doctor whose specialty matches the selected department.')
      return
    }
    const enteredPatientName = selectedPatient?.name ?? String(data.get('patient')).trim()
    if (!enteredPatientName) {
      setActionError('Enter the patient’s name or choose a patient with active sharing consent.')
      return
    }
    try {
      await createHospitalAppointment({
        hospitalId: activeHospitalId,
        patientName: enteredPatientName,
        patientProfileId: selectedPatient?.patientProfileId ?? null,
        familyMemberId: selectedPatient?.familyMemberId ?? null,
        concern: String(data.get('reason') || 'General consultation').trim(),
        department,
        doctorProfileId: doctor?.id ?? null,
        doctorName: doctor?.name ?? 'Unassigned',
        date: String(data.get('date')),
        time: String(data.get('time')),
        priority: String(data.get('priority')),
        notes: String(data.get('notes')).trim(),
      })
      await refreshAppointments()
      setActionError('')
      setOpen(false)
      setPatientName('')
      setSelectedPatientKey('')
      setAppointmentDepartment('')
      setAppointmentDoctor('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not create the appointment.')
    }
  }

  async function updateStatus(id: string | number, status: HospitalAppointment['status']) {
    try {
      await updateHospitalAppointment(id, { status })
      await refreshAppointments()
      setActionError('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not update the appointment.')
    }
  }

  function reviewAppointment(appointment: HospitalAppointment) {
    const assignedDoctor = availableDoctors.find((doctor) =>
      doctor.id === appointment.doctorProfileId && doctorMatchesDepartment(doctor, appointment.department))
    setAssignmentDoctor(assignedDoctor?.id ?? '')
    setActionError('')
    setSelectedAppointment(appointment)
  }

  async function sendToDoctor(appointment: HospitalAppointment, doctorId: string) {
    const doctor = availableDoctors.find((item) => item.id === doctorId && doctorMatchesDepartment(item, appointment.department))
    if (!doctor) {
      setActionError('Choose an active linked doctor before sending this appointment.')
      return false
    }
    try {
      await updateHospitalAppointment(appointment.id, {
        doctorProfileId: doctor.id,
        doctorName: doctor.name,
        status: 'Sent',
      })
      await refreshAppointments()
      setActionError('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not send this appointment to the doctor.')
      return false
    }
    return true
  }

  async function sendAllPending() {
    const pending = visible.filter((item) => item.status === 'Pending' && item.doctorProfileId)
    if (pending.length === 0) {
      setActionError('Assign an active doctor to pending appointments before sending them.')
      return
    }
    try {
      await Promise.all(pending.map((item) => updateHospitalAppointment(item.id, { status: 'Sent' })))
      await refreshAppointments()
      setActionError('')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not send pending appointments.')
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">Appointments</h1>
          <p className="mt-1 text-sm text-ink/55">Choose a department and linked specialist. The doctor is notified as soon as the appointment is created.</p>
        </div>
        <button type="button" onClick={() => { setPatientName(''); setSelectedPatientKey(''); setAppointmentDepartment(''); setAppointmentDoctor(''); setActionError(''); setOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">New appointment</button>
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
                      <button type="button" onClick={() => item.doctorProfileId ? void sendToDoctor(item, item.doctorProfileId) : reviewAppointment(item)} className="rounded-lg bg-accent-dark px-3 py-2 text-xs font-bold text-white">{item.doctorProfileId ? 'Send to doctor' : 'Assign & send'}</button>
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
              {reviewDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}{doctor.specialization ? ` · ${doctor.specialization}` : ''}</option>)}
            </select>
          </label>
          {reviewDoctors.length === 0 && <p role="alert" className="text-sm text-error">No active doctor matches {selectedAppointment.department}. Link an appropriate specialist in staff management first.</p>}
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={() => { updateStatus(selectedAppointment.id, 'Cancelled'); setSelectedAppointment(null) }} className="h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Cancel request</button>
          <button type="button" onClick={async () => { if (await sendToDoctor(selectedAppointment, assignmentDoctor)) setSelectedAppointment(null) }} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Approve and send</button>
        </div>
      </Modal>}
      {open && <Modal title="New appointment" onClose={() => setOpen(false)}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold">Patient with active hospital consent
            <select value={selectedPatientKey} onChange={(event) => {
              const patient = sharedPatients.find((item) => item.key === event.target.value)
              setSelectedPatientKey(event.target.value)
              setPatientName(patient?.name ?? '')
            }} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm">
              <option value="">Not linked to an approved profile</option>
              {sharedPatients.map((patient) => <option key={patient.key} value={patient.key}>{patient.name} · access until {new Date(patient.expiresAt).toLocaleDateString()}</option>)}
            </select>
          </label>
          <label className="text-sm font-bold">Patient name<input required name="patient" value={patientName} onChange={(event) => { setPatientName(event.target.value); setSelectedPatientKey('') }} placeholder="Enter patient name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /><span className="mt-1 block text-xs font-normal text-ink/50">Link an active patient profile above to let the assigned doctor see consented history.</span></label>
          <Field label="Department" name="department"><select required name="department" defaultValue="" onChange={(event) => { setAppointmentDepartment(event.target.value); setAppointmentDoctor('') }} className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option value="" disabled>Select a department</option>{departments.map((department) => <option key={department.id}>{department.name}</option>)}</select></Field>
          <Field label="Doctor" name="doctor">
            <select key={appointmentDepartment} name="doctor" value={appointmentDoctor} onChange={(event) => setAppointmentDoctor(event.target.value)} className="h-11 w-full rounded-xl border border-line px-3 text-sm">
              <option value="">Assign later</option>
              {departmentDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}{doctor.specialization ? ` · ${doctor.specialization}` : ''}</option>)}
            </select>
          </Field>
          <Field label="Priority" name="priority"><select name="priority" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Normal</option><option>Priority</option><option>Emergency</option></select></Field>
          <Field label="Date" name="date" type="date"><input required min={localDate(0)} type="date" name="date" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Time" name="time" type="time"><input required type="time" name="time" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Reason" name="reason" required={false}><input name="reason" className="h-11 w-full rounded-xl border border-line px-3 text-sm sm:col-span-2" /></Field>
          <label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3 text-sm" /></label>
          {appointmentDepartment && departmentDoctors.length === 0 && <p className="text-xs text-warning sm:col-span-2">No active linked doctor matches {appointmentDepartment}. Link a specialist in Staff Management or assign this appointment later.</p>}
          <button disabled={departments.length === 0} type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{appointmentDoctor ? 'Create & notify doctor' : 'Create pending appointment'}</button>{departments.length === 0 && <p className="text-xs text-ink/55 sm:col-span-2">A department must be created before scheduling an appointment.</p>}
        </form>
      </Modal>}
    </>
  )
}

export function HospitalStaffPage() {
  const location = useLocation()
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') === 'Departments' ? 'Departments' : 'Doctors')
  const [staff, setStaff] = useState<HospitalStaffMember[]>([])
  const [departments, setDepartments] = useState<HospitalDepartment[]>([])
  const [staffInviteOpen, setStaffInviteOpen] = useState(false)
  const [staffInviteError, setStaffInviteError] = useState('')
  const [staffInviteUrl, setStaffInviteUrl] = useState('')
  const [staffInviteCopied, setStaffInviteCopied] = useState(false)
  const [departmentOpen, setDepartmentOpen] = useState(false)
  const [selectedDepartment, setSelectedDepartment] = useState<HospitalDepartment | null>(null)
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null)
  const [departmentError, setDepartmentError] = useState('')
  const [doctorCode, setDoctorCode] = useState('')
  const [linkError, setLinkError] = useState('')
  const [scanOpen, setScanOpen] = useState(false)
  const { activeHospitalId } = useAuth()
  const hospitalId = activeHospitalId ?? ''
  const tabs = ['Doctors', 'Nurses', 'Paramedical Staff', 'Departments']
  const visible = staff.filter((item) => tab === 'Doctors' ? item.role === 'doctor' : tab === 'Nurses' ? item.role === 'nurse' : tab === 'Paramedical Staff' ? item.role === 'paramedical' : false)

  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setStaff([])
      return () => { active = false }
    }
    Promise.all([listHospitalDoctors(activeHospitalId), listHospitalNursingStaff(activeHospitalId)])
      .then(([doctors, nonDoctors]) => {
        if (!active) return
        setStaff([
          ...doctors.map(mapHospitalDoctor),
          ...nonDoctors.map((member): HospitalStaffMember => ({
            id: member.id,
            name: member.fullName,
            email: member.email,
            role: member.role,
            department: member.department,
            detail: member.role === 'nurse' ? 'Nursing staff' : 'Paramedical staff',
            active: member.isActive,
          })),
        ])
      })
      .catch((cause) => setLinkError(cause instanceof Error ? cause.message : 'Could not load hospital staff.'))
    return () => { active = false }
  }, [activeHospitalId])

  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setDepartments([])
      return () => { active = false }
    }
    listHospitalDepartments(activeHospitalId)
      .then((rows) => { if (active) setDepartments(rows) })
      .catch((cause) => setDepartmentError(cause instanceof Error ? cause.message : 'Could not load hospital departments.'))
    return () => { active = false }
  }, [activeHospitalId])

  async function toggleStaff(item: HospitalStaffMember) {
    if (item.role === 'doctor') {
      if (!hospitalId) return
      try {
        await unlinkDoctorFromHospital(item.id, hospitalId)
        setStaff((current) => current.filter((member) => member.id !== item.id))
        setLinkError('')
      } catch (cause) {
        setLinkError(cause instanceof Error ? cause.message : 'Could not unlink this doctor.')
      }
    } else if (hospitalId) {
      try {
        await setHospitalStaffActive({ hospitalId, profileId: item.id, active: false })
        setStaff((current) => current.filter((member) => member.id !== item.id))
        setLinkError('')
      } catch (cause) {
        setLinkError(cause instanceof Error ? cause.message : 'Could not remove this staff member.')
      }
    }
  }

  async function linkDoctor(code = doctorCode) {
    if (!hospitalId) {
      setLinkError('Select an active hospital before linking a doctor.')
      return
    }
    try {
      await linkDoctorToHospital(code, hospitalId)
      const [doctors, nonDoctors] = await Promise.all([
        listHospitalDoctors(hospitalId),
        listHospitalNursingStaff(hospitalId),
      ])
      setStaff([
        ...doctors.map(mapHospitalDoctor),
        ...nonDoctors.map((member): HospitalStaffMember => ({
          id: member.id,
          name: member.fullName,
          email: member.email,
          role: member.role,
          department: member.department,
          detail: member.role === 'nurse' ? 'Nursing staff' : 'Paramedical staff',
          active: member.isActive,
        })),
      ])
      setTab('Doctors')
      setDoctorCode('')
      setLinkError('')
    } catch (cause) {
      setLinkError(cause instanceof Error ? cause.message : 'Could not link this doctor.')
    }
  }

  async function inviteStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId) {
      setStaffInviteError('Select an active hospital before inviting staff.')
      return
    }
    const data = new FormData(event.currentTarget)
    const role = String(data.get('role'))
    const department = String(data.get('department'))
    if (role !== 'nurse' && role !== 'paramedical') {
      setStaffInviteError('Choose a supported staff role.')
      return
    }
    try {
      const token = await createHospitalStaffInvitation({
        hospitalId,
        email: String(data.get('email')).trim(),
        role,
        department,
      })
      setStaffInviteUrl(`${window.location.origin}/hospital/invite/${token}`)
      setStaffInviteCopied(false)
      setStaffInviteError('')
    } catch (cause) {
      setStaffInviteError(cause instanceof Error ? cause.message : 'Could not create the staff invitation.')
    }
  }

  async function copyStaffInvite() {
    try {
      await navigator.clipboard.writeText(staffInviteUrl)
      setStaffInviteCopied(true)
      setStaffInviteError('')
    } catch (cause) {
      setStaffInviteError(cause instanceof Error ? cause.message : 'Could not copy the invitation link; select and copy it manually.')
    }
  }

  async function saveDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedDepartment) return
    const data = new FormData(event.currentTarget)
    const beds = Number(data.get('beds'))
    const occupied = Number(data.get('occupied'))
    if (occupied > beds) {
      setDepartmentError('Occupied beds cannot exceed the department’s total beds.')
      return
    }
    try {
      await updateHospitalDepartment({ id: selectedDepartment.id, beds, occupied })
      setDepartments((current) => current.map((item) => item.id === selectedDepartment.id ? { ...item, beds, occupied } : item))
    } catch (cause) {
      setDepartmentError(cause instanceof Error ? cause.message : 'Could not update department bed capacity.')
      return
    }
    setDepartmentError('')
    setSelectedDepartment(null)
  }

  async function addDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const beds = Number(data.get('beds'))
    const occupied = Number(data.get('occupied'))
    if (!name) {
      setDepartmentError('Department name is required.')
      return
    }
    if (occupied > beds) {
      setDepartmentError('Occupied beds cannot exceed the department’s total beds.')
      return
    }
    try {
      await createHospitalDepartment({ hospitalId, name, beds, occupied })
      setDepartments(await listHospitalDepartments(hospitalId))
      setDepartmentError('')
      setDepartmentOpen(false)
    } catch (cause) {
      setDepartmentError(cause instanceof Error ? cause.message : 'Could not create department.')
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Staff management</h1><p className="mt-1 text-sm text-ink/55">Manage linked doctors, invited staff and hospital departments.</p></div>{tab === 'Departments' ? <button type="button" onClick={() => { setDepartmentError(''); setDepartmentOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Add department</button> : tab === 'Doctors' ? <button type="button" onClick={() => setScanOpen(true)} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Link doctor QR</button> : <button type="button" onClick={() => { setStaffInviteError(''); setStaffInviteCopied(false); setStaffInviteOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Invite staff</button>}</div>
      <div className="mt-7 flex gap-2 overflow-x-auto border-b border-line">{tabs.map((item) => <button type="button" key={item} onClick={() => setTab(item)} className={`shrink-0 border-b-2 px-3 pb-3 text-sm font-bold ${tab === item ? 'border-accent-dark text-accent-dark' : 'border-transparent text-ink/50'}`}>{item}</button>)}</div>
      <section className="mt-5 rounded-xl border border-line bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent-dark"><Link2 size={18} /></span>
          <div><h2 className="font-extrabold">Link a doctor profile</h2><p className="mt-1 text-xs text-ink/55">Scan the doctor’s QR, enter their temporary code, or paste their share link.</p></div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={doctorCode} onChange={(event) => { setDoctorCode(event.target.value); setLinkError('') }} aria-label="Doctor profile code or link" placeholder="Paste doctor code or share link" className="h-11 flex-1 rounded-xl border border-line px-3 text-sm" />
          <button type="button" onClick={() => setScanOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-bold"><QrCode size={16} />Scan code</button>
          <button type="button" disabled={!doctorCode.trim()} onClick={() => void linkDoctor()} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-50">Link doctor</button>
        </div>
        {linkError && <p role="alert" className="mt-3 text-sm text-error">{linkError}</p>}
        <p className="mt-3 text-xs text-ink/50">{staff.filter((item) => item.role === 'doctor').length ? `This hospital has ${staff.filter((item) => item.role === 'doctor').length} linked doctor profile(s).` : 'No doctor profile has been linked to this hospital yet.'}</p>
      </section>
      {tab === 'Departments' ? (
        <div className="mt-5">
          <p role="alert" className={departmentError ? 'mb-4 text-sm text-error' : 'hidden'}>{departmentError}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((department) => (
              <article key={department.id} className="rounded-xl border border-line bg-white p-5">
                <Building2 size={20} className="text-accent-dark" />
                <h2 className="mt-4 font-extrabold">{department.name}</h2>
                <p className="mt-1 text-sm text-ink/55">{department.occupied} occupied · {department.beds - department.occupied} available of {department.beds}</p>
                <button type="button" onClick={() => { setDepartmentError(''); setSelectedDepartment(department) }} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-accent-dark"><Pencil size={14} /> Edit bed status</button>
              </article>
            ))}
          </div>
          {departments.length === 0 && <p className="mt-5 text-sm text-ink/55">No departments yet. Add one to configure beds and schedule appointments.</p>}
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-5">
          <EmptyState title={`No ${tab.toLowerCase()} found`} detail={tab === 'Doctors' ? 'Link a doctor profile using a secure QR code.' : 'No active staff members in this section yet.'} />
        </div>
      ) : tab === 'Doctors' ? (
        <div className="mt-5 grid gap-3">
          {visible.map((item) => (
            <article key={item.id} className="overflow-hidden rounded-xl border border-line bg-white">
              <div className="flex items-center gap-4 p-4">
                <button type="button" onClick={() => setExpandedStaffId(expandedStaffId === item.id ? null : item.id)} aria-expanded={expandedStaffId === item.id} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-dark text-xs font-extrabold text-white">{item.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}</span>
                  <span className="min-w-0"><span className="block font-extrabold">{item.name}</span><span className="mt-1 block text-xs text-ink/55">{item.specialization ?? item.department} · {item.experience ?? '—'} years</span></span>
                </button>
                <span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span>
                <button type="button" onClick={() => void toggleStaff(item)} className="text-xs font-bold text-accent-dark">Unlink</button>
              </div>
              {expandedStaffId === item.id && <div className="grid gap-2 border-t border-line bg-surface/50 p-4 text-sm sm:grid-cols-2"><p><b>Specialty:</b> {item.specialization ?? item.department}</p><p><b>Qualification:</b> {item.qualification ?? item.detail.split(' · ')[0]}</p><p><b>Experience:</b> {item.experience ? `${item.experience} years` : 'Not provided'}</p><p><b>Department:</b> {item.department}</p><p className="sm:col-span-2"><b>Email:</b> {item.email}</p></div>}
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <article key={item.id} className="rounded-xl border border-line bg-white p-5">
              <h2 className="font-extrabold">{item.name}</h2>
              <p className="mt-1 text-sm text-ink/55">{item.detail} · {item.department}</p>
              <p className="mt-1 text-xs text-ink/45">{item.email}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span>
                <button type="button" onClick={() => void toggleStaff(item)} className="text-xs font-bold text-accent-dark">Remove</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {staffInviteOpen && <Modal title="Invite hospital staff" onClose={() => setStaffInviteOpen(false)}>{staffInviteUrl ? <div className="grid gap-4"><p className="text-sm leading-6 text-ink/65">Share this single-use link with the invited person. It expires in 72 hours and only works for the email address entered. The invitation is not emailed automatically.</p><input readOnly value={staffInviteUrl} aria-label="Staff invitation link" className="h-11 w-full rounded-xl border border-line px-3 text-xs" /><div className="flex flex-wrap gap-3"><button type="button" onClick={() => void copyStaffInvite()} className="h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">{staffInviteCopied ? 'Copied' : 'Copy link'}</button><button type="button" onClick={() => { setStaffInviteUrl(''); setStaffInviteError(''); setStaffInviteCopied(false) }} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">Invite another</button></div>{staffInviteError && <p role="alert" className="text-sm text-error">{staffInviteError}</p>}</div> : <form onSubmit={inviteStaff} className="grid gap-4"><label className="text-sm font-bold">Work email<input required type="email" name="email" autoComplete="email" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Staff role<select required name="role" defaultValue={tab === 'Nurses' ? 'nurse' : 'paramedical'} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option value="nurse">Nurse</option><option value="paramedical">Paramedical staff</option></select></label><label className="text-sm font-bold">Department<select required name="department" defaultValue="" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option value="" disabled>Select a department</option>{departments.map((department) => <option key={department.id} value={department.name}>{department.name}</option>)}</select></label><p className="text-xs leading-5 text-ink/55">The invitee must sign in with this email. Existing patient accounts with saved health data cannot be converted to staff accounts.</p>{departments.length === 0 && <p className="text-sm text-error">Create a department before sending a staff invitation.</p>}{staffInviteError && <p role="alert" className="text-sm text-error">{staffInviteError}</p>}<button disabled={departments.length === 0} type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50">Create invitation link</button></form>}</Modal>}
      {scanOpen && <Modal title="Scan doctor profile code" onClose={() => setScanOpen(false)}><QrScanner instructions="Allow camera access and hold the doctor’s five-minute profile QR code inside the frame." onScan={(code) => { setDoctorCode(code); setLinkError(''); setScanOpen(false) }} /></Modal>}
      {selectedDepartment && <Modal title={`Edit ${selectedDepartment.name} bed status`} onClose={() => setSelectedDepartment(null)}><form onSubmit={saveDepartment} className="grid gap-4"><label className="text-sm font-bold">Total beds<input required min="0" step="1" type="number" name="beds" defaultValue={selectedDepartment.beds} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Occupied beds<input required min="0" step="1" type="number" name="occupied" defaultValue={selectedDepartment.occupied} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{departmentError && <p role="alert" className="text-sm text-error">{departmentError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save bed status</button></form><p className="mt-3 text-xs text-ink/55">Assigned staff: {staff.filter((item) => item.department === selectedDepartment.name).map((item) => item.name).join(', ') || 'None'}</p></Modal>}
      {departmentOpen && <Modal title="Add department" onClose={() => setDepartmentOpen(false)}><form onSubmit={addDepartment} className="grid gap-4"><label className="text-sm font-bold">Department name<input required name="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Total beds<input required min="0" step="1" type="number" name="beds" defaultValue="0" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">Occupied beds<input required min="0" step="1" type="number" name="occupied" defaultValue="0" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>{departmentError && <p role="alert" className="text-sm text-error">{departmentError}</p>}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Create department</button></form></Modal>}
    </>
  )
}

export function HospitalProfilePage() {
  const { activeHospitalId } = useAuth()
  const [hospital, setHospital] = useState<Awaited<ReturnType<typeof getHospitalProfile>> | null>(null)
  const [saved, setSaved] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    if (!activeHospitalId) {
      setProfileError('No active hospital selected.')
      setLoading(false)
      return () => { active = false }
    }
    getHospitalProfile(activeHospitalId)
      .then((profile) => { if (active) setHospital(profile) })
      .catch((cause) => { if (active) setProfileError(cause instanceof Error ? cause.message : 'Could not load the hospital profile.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [activeHospitalId])

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeHospitalId || !hospital) return
    const data = new FormData(event.currentTarget)
    try {
      const updated = await saveHospitalProfile({
        hospitalId: activeHospitalId,
        name: String(data.get('name')).trim(),
        address: String(data.get('address')).trim(),
        phone: String(data.get('phone')).trim(),
        email: String(data.get('email')).trim(),
        website: String(data.get('website')).trim(),
      })
      setHospital(updated)
      setProfileError('')
      setSaved(true)
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Could not save the hospital profile.')
      setSaved(false)
    }
  }
  return (
    <>
      <div><h1 className="text-2xl font-extrabold">Hospital profile</h1><p className="mt-1 text-sm text-ink/55">Basic information and account status.</p></div>
      {loading && <p role="status" className="mt-5 text-sm text-ink/55">Loading hospital profile...</p>}
      {profileError && <p role="alert" className="mt-5 rounded-lg bg-error/5 p-3 text-sm text-error">{profileError}</p>}
      {hospital && (
        <div className="mt-7 grid gap-5 lg:grid-cols-[280px_1fr]">
          <aside className="rounded-xl border border-line bg-white p-5">
            <div className="grid h-20 w-20 place-items-center rounded-2xl bg-accent-dark text-white"><Building2 size={34} /></div>
            <h2 className="mt-5 font-extrabold">{hospital.name}</h2>
            <div className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${hospital.status === 'verified' ? 'bg-success/10 text-success' : hospital.status === 'rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>
              {hospital.status === 'verified' ? <CheckCircle2 size={14} /> : <ShieldCheck size={14} />}{hospital.status === 'verified' ? 'Active' : hospital.status}
            </div>
          </aside>
          <section className="rounded-xl border border-line bg-white p-5 sm:p-7">
            {saved && <p role="status" className="mb-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Hospital profile saved.</p>}
            <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
              <Field label="Hospital name" name="name"><input name="name" required defaultValue={hospital.name} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Registration number" name="registration_number" required={false}><input name="registration_number" readOnly defaultValue={hospital.registration_number} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm" /></Field>
              <Field label="Address" name="address" required={false}><input name="address" defaultValue={hospital.address ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" defaultValue={hospital.phone ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Email" name="email" required={false}><input name="email" type="email" defaultValue={hospital.email ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Hospital website" name="website" required={false}><input name="website" type="url" defaultValue={hospital.website} placeholder="https://" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save hospital profile</button>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
