import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, Bell, Building2, CalendarDays, CheckCircle2, Copy, Eye, EyeOff, LockKeyhole, Mail, Menu, QrCode, RefreshCw, Search, Stethoscope, UserRound, Users, X } from 'lucide-react'
import { LocalFileActions } from '@/components/LocalFileActions'
import { signInWithPassword, signUpWithPassword } from '@/services/authService'
import { useAuth } from '@/contexts/AuthContext'
import { demoAppointmentsKey, formatAppointmentDate, formatAppointmentTime, initialDemoAppointments, localDate, type DemoAppointment } from '@/lib/demoAppointments'
import { createDoctorProfileShareCode, doctorHospitalLinksKey, readDoctorProfileShareCode, revokeDoctorProfileShareCode, type DoctorHospitalLink, type DoctorPatientGrant, type DoctorProfileShareCode, type DoctorProfileSummary, doctorPatientGrantsKey } from '@/lib/doctorProfileSharing'
import { addLocalMedicalRecords, initialMedicalRecords, medicalRecordsKey, type LocalMedicalRecord } from '@/lib/localMedicalRecords'
import { saveLocalFile } from '@/lib/localFiles'
import { addLocalNotification, type LocalNotification } from '@/lib/localNotifications'

function Field({ label, name, type = 'text', required = true, children }: { label: string; name: string; type?: string; required?: boolean; children?: ReactNode }) {
  return <label className="block text-sm font-bold">{label}{children ? <span className="mt-2 block">{children}</span> : <input required={required} type={type} name={name} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm font-normal outline-none focus:border-accent" />}</label>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><div className="mt-5">{children}</div></section></div>
}

type DoctorAppointment = DemoAppointment

type ConsultationRecord = {
  id: number
  patient: string
  diagnosis: string
  notes: string
  treatment: string
  prescriptions: string
  tests: string
  followUp: string
  condition: string
  date: string
}

type DoctorPatient = {
  name: string
  id: string
  summary: string
  appointment: string
  status: string
}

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

export function DoctorAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      if (isRegister) {
        const result = await signUpWithPassword({ name: String(form.get('fullName')), email: String(form.get('email')), password: String(form.get('password')) })
        if (!result.session) {
          setNotice('Account created. Check your email to confirm the address, then log in. Doctor role verification still requires hospital approval.')
          return
        }
        await refresh()
      } else {
        await signInWithPassword(String(form.get('email')), String(form.get('password')))
        await refresh()
      }
      navigate('/doctor')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto mb-6 max-w-6xl"><Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-ink/60"><ArrowLeft size={16} /> Back to MediFile</Link></div>
      <div className="mx-auto grid min-h-[650px] max-w-6xl overflow-hidden rounded-2xl border border-line bg-white shadow-subtle lg:grid-cols-[1.05fr_.95fr]">
        <section className="hidden flex-col justify-between bg-accent-dark p-10 text-white lg:flex"><Link to="/" className="flex items-center gap-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-accent-dark"><Stethoscope size={21} /></span><span className="text-xl font-extrabold">MediFile</span></Link><div><span className="inline-flex rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-white/80">Doctor portal</span><h1 className="mt-5 max-w-md text-5xl font-extrabold leading-[1.05]">Care with patient-approved context.</h1><p className="mt-5 max-w-md text-base leading-7 text-white/65">Independent doctor account with consent-controlled hospital access.</p></div><div className="grid grid-cols-3 gap-3">{[['Assigned', 'Patients'], ['Linked', 'Hospitals'], ['Audit', 'Trail']].map(([title, label]) => <div key={title} className="rounded-xl border border-white/15 p-4"><CheckCircle2 size={18} /><p className="mt-4 text-sm font-extrabold">{title}</p><p className="mt-1 text-xs text-white/55">{label}</p></div>)}</div></section>
        <section className="flex items-center px-6 py-10 sm:px-12 lg:px-16"><div className="w-full"><p className="text-xs font-extrabold uppercase text-accent-dark">{isRegister ? 'Doctor registration' : 'Doctor login'}</p><h2 className="mt-3 text-3xl font-extrabold">{isRegister ? 'Create your doctor account' : 'Welcome back, doctor'}</h2><p className="mt-3 text-sm leading-6 text-ink/55">{isRegister ? 'Your medical council number is self-declared and must be reviewed by a hospital.' : 'Access only hospitals and patients assigned to you.'}</p>
          <form className="mt-7 space-y-4" onSubmit={submit}>
            {isRegister && <>
              <Field label="Full name" name="fullName"><input required name="fullName" autoComplete="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" autoComplete="tel" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Qualification" name="qualification"><select name="qualification" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option>MBBS</option><option>BDS</option><option>BAMS</option><option>Other</option></select></Field><Field label="Experience (years)" name="experience"><input required type="number" min="0" name="experience" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field></div>
              <Field label="Medical registration number" name="registrationNumber"><input required name="registrationNumber" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Specialization" name="specialization"><input required name="specialization" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
            </>}
            <label className="block text-sm font-bold">Email address<span className="relative mt-2 block"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required type="email" name="email" autoComplete="email" className="h-11 w-full rounded-xl border border-line pl-11 pr-4 text-sm" /></span></label>
            <label className="block text-sm font-bold">Password<span className="relative mt-2 block"><LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required minLength={8} type={showPassword ? 'text' : 'password'} name="password" autoComplete={isRegister ? 'new-password' : 'current-password'} className="h-11 w-full rounded-xl border border-line pl-11 pr-12 text-sm" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-ink/45">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            {error && <p role="alert" className="rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm font-bold text-error">{error}</p>}
            {notice && <p role="status" className="rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">{notice}</p>}
            <button disabled={busy} type="submit" className="h-12 w-full rounded-xl bg-accent-dark text-sm font-extrabold text-white disabled:opacity-60">{busy ? 'Please wait...' : isRegister ? 'Create doctor account' : 'Log in'}</button>
            <button type="button" onClick={() => navigate('/doctor')} className="h-11 w-full rounded-xl border border-line text-sm font-bold hover:bg-surface">Preview doctor portal</button>
          </form>
          <p className="mt-7 text-center text-sm text-ink/55">{isRegister ? 'Already have an account?' : 'New doctor?'} <Link to={isRegister ? '/doctor/login' : '/doctor/register'} className="font-extrabold text-accent-dark">{isRegister ? 'Log in' : 'Register'}</Link></p>
        </div></section>
      </div>
    </main>
  )
}

export function DoctorLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState<LocalNotification | null>(null)
  const [notifications, setNotifications] = useStoredState<LocalNotification[]>('medifile-doctor-notifications', [])
  const { signOut } = useAuth()
  const navigation = [{ label: 'Dashboard', path: '/doctor', icon: CalendarDays }, { label: 'My Patients', path: '/doctor/patients', icon: Users }, { label: 'Profile', path: '/doctor/profile', icon: UserRound }]
  useEffect(() => {
    function refreshNotifications() {
      const saved = localStorage.getItem('medifile-doctor-notifications')
      if (saved) setNotifications(JSON.parse(saved) as LocalNotification[])
    }
    window.addEventListener('storage', refreshNotifications)
    window.addEventListener('medifile-notifications-updated', refreshNotifications)
    return () => {
      window.removeEventListener('storage', refreshNotifications)
      window.removeEventListener('medifile-notifications-updated', refreshNotifications)
    }
  }, [setNotifications])
  return <div className="min-h-screen bg-[#FAFAFB] text-ink"><aside className="fixed inset-y-0 left-0 z-50 hidden w-64 border-r border-line bg-white md:block"><div className="flex h-24 items-center border-b border-line px-6"><Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-dark text-white"><Stethoscope size={19} /></span><div><p className="text-lg font-extrabold">MediFile</p><p className="mt-0.5 text-xs text-ink/45">Doctor Portal</p></div></Link></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65 hover:bg-surface'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside>
    {menuOpen && <><button type="button" className="fixed inset-0 z-[60] bg-ink/30 md:hidden" onClick={() => setMenuOpen(false)} /><aside className="fixed inset-y-0 left-0 z-[70] w-[280px] bg-white shadow-subtle md:hidden"><div className="flex h-20 items-center justify-between border-b border-line px-5"><Link to="/" className="flex items-center gap-2"><Stethoscope size={21} className="text-accent-dark" /><span className="font-extrabold">MediFile Doctor</span></Link><button type="button" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} onClick={() => setMenuOpen(false)} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside></>}
    <div className="md:pl-64"><header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-line bg-white px-5 lg:px-8"><button type="button" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-line md:hidden"><Menu size={19} /></button><p className="hidden text-sm font-bold text-ink/55 sm:block">Doctor Portal</p><div className="flex items-center gap-2"><button type="button" onClick={() => setNotificationsOpen(true)} aria-label="Doctor notifications" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line"><Bell size={18} />{notifications.some((item) => item.unread) && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-error" />}</button><button type="button" onClick={() => void signOut()} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button></div></header><main className="p-5 lg:p-8">{children}{notificationsOpen && <Modal title="Doctor notifications" onClose={() => setNotificationsOpen(false)}>{notifications.length === 0 ? <p className="text-sm text-ink/55">No notifications yet.</p> : <div className="grid gap-3">{notifications.map((item) => <button type="button" key={item.id} onClick={() => { setSelectedNotification(item); setNotifications(notifications.map((row) => row.id === item.id ? { ...row, unread: false } : row)) }} className="flex w-full items-start gap-3 rounded-lg border border-line p-3 text-left hover:bg-surface"><Bell size={16} className="mt-1 shrink-0 text-accent-dark" /><span className="flex-1"><span className="block text-sm font-bold">{item.title}</span><span className="mt-1 block text-sm text-ink/55">{item.detail}</span></span><span className="text-xs text-ink/45">{item.time}</span></button>)}</div>}</Modal>}{selectedNotification && <Modal title={selectedNotification.title} onClose={() => setSelectedNotification(null)}><p className="text-sm leading-6 text-ink/65">{selectedNotification.detail}</p><p className="mt-4 text-xs text-ink/45">{selectedNotification.time}</p><button type="button" onClick={() => setSelectedNotification(null)} className="mt-5 h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Close</button></Modal>}</main></div></div>
}

export function DoctorDashboardPage() {
  const [hospitalFilter, setHospitalFilter] = useState('All linked hospitals')
  const [appointments, setAppointments] = useStoredState<DoctorAppointment[]>(demoAppointmentsKey, initialDemoAppointments)
  const [rescheduling, setRescheduling] = useState<DoctorAppointment | null>(null)
  const [statusError, setStatusError] = useState('')
  const { hospitalMemberships } = useAuth()
  const [profile] = useStoredState('medifile-doctor-profile', { fullName: 'Dr. Sarah Johnson' })
  const [localHospitalLinks] = useStoredState<DoctorHospitalLink[]>(doctorHospitalLinksKey, [])
  const configuredHospitals = [...hospitalMemberships, ...localHospitalLinks]
    .filter((item, index, list) => list.findIndex((other) => other.hospitalId === item.hospitalId || other.hospitalName === item.hospitalName) === index)
  const linkedHospitalNames = configuredHospitals.length
    ? configuredHospitals.map((item) => item.hospitalName)
    : ['City General Hospital', 'Metro Care Hospital']
  const todayAppointments = appointments.filter((item) =>
    item.date === localDate(0)
    && item.status !== 'Rejected'
    && item.status !== 'Cancelled'
    && (item.sentToDoctor ?? item.requestedBy !== 'patient')
    && (item.doctor === 'Unassigned' || item.doctor === profile.fullName)
    && (hospitalFilter === 'All linked hospitals' || (item.hospitalName ?? 'City General Hospital') === hospitalFilter))
  const upcomingAppointments = appointments.filter((item) =>
    item.date >= localDate(0)
    && item.status !== 'Rejected'
    && item.status !== 'Cancelled'
    && (item.sentToDoctor ?? item.requestedBy !== 'patient')
    && (item.doctor === 'Unassigned' || item.doctor === profile.fullName)
    && (hospitalFilter === 'All linked hospitals' || (item.hospitalName ?? 'City General Hospital') === hospitalFilter))
  const stats = [
    [String(todayAppointments.length), "Today's appointments"],
    [String(todayAppointments.filter((item) => item.status === 'Pending' || item.status === 'Sent').length), 'Pending'],
    [String(todayAppointments.filter((item) => item.status === 'Accepted').length), 'Accepted'],
    [String(todayAppointments.filter((item) => item.status === 'Completed').length), 'Completed'],
    [String(new Set(appointments.filter((item) => item.status === 'Accepted' || item.status === 'Completed').map((item) => item.patient)).size), 'Assigned patients'],
    [String(appointments.filter((item) => item.status === 'Accepted' && item.department.toLowerCase().includes('surgery')).length), 'Surgeries'],
  ]

  function updateStatus(id: number, status: DoctorAppointment['status']) {
    const appointment = appointments.find((item) => item.id === id)
    if (!appointment) return
    const updated = appointments.map((item) => item.id === id
      ? { ...item, status, acceptedBy: status === 'Accepted' ? profile.fullName : item.acceptedBy }
      : item)
    setAppointments(updated)
    if (status === 'Accepted' || status === 'Rejected' || status === 'Completed') {
      try {
        addLocalNotification('medifile-hospital-notifications', `Appointment ${status.toLowerCase()}`, `${profile.fullName} ${status.toLowerCase()} ${appointment.patient}'s ${appointment.concern} appointment for ${appointment.date} at ${formatAppointmentTime(appointment.time)}.`)
        setStatusError('')
      } catch (cause) {
        setStatusError(cause instanceof Error ? cause.message : 'Appointment changed, but the hospital notification could not be saved.')
      }
    }
  }

  function reschedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rescheduling) return
    const data = new FormData(event.currentTarget)
    setAppointments(appointments.map((item) => item.id === rescheduling.id
      ? { ...item, date: String(data.get('date')), time: String(data.get('time')) }
      : item))
    setRescheduling(null)
  }

  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Doctor dashboard</h1><p className="mt-1 text-sm text-ink/55">Appointments sent by linked hospitals.</p></div><label className="text-xs font-bold text-ink/55">Hospital<select value={hospitalFilter} onChange={(event) => setHospitalFilter(event.target.value)} className="mt-2 block h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink"><option>All linked hospitals</option>{linkedHospitalNames.map((name) => <option key={name}>{name}</option>)}</select></label></div>
    <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{stats.map(([value, label]) => <div key={label} className="rounded-xl border border-line bg-white p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold text-ink/55">{label}</p></div>)}</section>
    {statusError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{statusError}</p>}
    <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Upcoming appointments</h2>{upcomingAppointments.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No appointments sent to this doctor</p><p className="mt-2 text-sm text-ink/55">Appointments appear here after the hospital reviews and sends them.</p></div> : <div className="mt-5 grid gap-3">{upcomingAppointments.map((item) => <article key={item.id} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center"><div><p className="text-sm font-extrabold">{item.patient}</p><p className="mt-1 text-xs text-ink/45">{item.concern}</p><p className="mt-1 text-xs font-bold text-accent-dark">{item.hospitalName ?? 'City General Hospital'}</p></div><div><p className="text-sm font-bold">{formatAppointmentDate(item.date)} · {formatAppointmentTime(item.time)}</p><p className="mt-1 text-xs text-ink/45">{item.department}</p></div><div className="flex flex-wrap gap-2">{item.status === 'Sent' || item.status === 'Pending' ? <><button type="button" onClick={() => updateStatus(item.id, 'Accepted')} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Accept</button><button type="button" onClick={() => updateStatus(item.id, 'Rejected')} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Reject</button></> : item.status === 'Accepted' ? <><button type="button" onClick={() => updateStatus(item.id, 'Completed')} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Mark complete</button><button type="button" onClick={() => setRescheduling(item)} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Reschedule</button></> : <span className={`rounded-full px-3 py-2 text-xs font-bold ${item.status === 'Completed' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{item.status}</span>}</div></article>)}</div>}</section>
    {rescheduling && <Modal title={`Reschedule ${rescheduling.patient}`} onClose={() => setRescheduling(null)}><form onSubmit={reschedule} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">New date<input required min={localDate(0)} type="date" name="date" defaultValue={rescheduling.date} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">New time<input required type="time" name="time" defaultValue={rescheduling.time} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">The updated time is visible in the hospital appointment list.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save new time</button></form></Modal>}
  </>
}

export function DoctorPatientsPage() {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [records, setRecords] = useStoredState<ConsultationRecord[]>('medifile-doctor-consultations', [])
  const [patientRecords] = useStoredState<LocalMedicalRecord[]>(medicalRecordsKey, initialMedicalRecords)
  const [doctorGrants] = useStoredState<DoctorPatientGrant[]>(doctorPatientGrantsKey, [])
  const [recordError, setRecordError] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<DoctorPatient | null>(null)
  const [recordType, setRecordType] = useState<'Consultation' | 'Prescription' | 'Test report'>('Consultation')
  const [recordPatientName, setRecordPatientName] = useState('')
  const [profile] = useStoredState('medifile-doctor-profile', { fullName: 'Dr. Sarah Johnson' })
  const [patientProfile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [conditions] = useStoredState<Array<{ name: string; status?: string; notes?: string }>>('medifile-conditions', [])
  const [allergies] = useStoredState<Array<{ name: string; reaction?: string; severity?: string }>>('medifile-allergies', [])
  const [medications] = useStoredState<Array<{ name: string; dosage?: string; frequency?: string; active?: boolean }>>('medifile-medications', [])
  const [symptoms] = useStoredState<Array<{ date: string; symptom: string; severity: string; notes?: string }>>('medifile-symptoms', [])
  const patients: DoctorPatient[] = [
    { name: 'Anika Sharma', id: 'MF-4821', summary: 'Hypertension · Chest pain follow-up', appointment: 'Today, 10:30 AM', status: 'Admitted' },
    { name: 'Rahul Verma', id: 'MF-3918', summary: 'Migraine · Neurology review', appointment: 'Today, 11:15 AM', status: 'Outpatient' },
    { name: 'Meera Patel', id: 'MF-7352', summary: 'Post-operative recovery', appointment: 'Today, 02:00 PM', status: 'Discharged' },
  ]
  const visible = patients.filter((patient) => `${patient.name} ${patient.id}`.toLowerCase().includes(search.toLowerCase()))

  const patientHasGrantedAccess = (patientName: string) => doctorGrants.some((grant) =>
    grant.patientName === patientName && grant.doctorName === profile.fullName && grant.status === 'Active')

  function openRecord(type: 'Consultation' | 'Prescription' | 'Test report', patientName = '') {
    setRecordType(type)
    setRecordPatientName(patientName)
    setRecordError('')
    setOpen(true)
  }

  async function addRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const recordId = Date.now()
    const patientName = String(data.get('patient')).trim()
    if (!patientHasGrantedAccess(patientName)) {
      setRecordError('The patient must grant you profile access before you can add a medical record.')
      return
    }
    const file = data.get('attachment')
    try {
      const attachment = file instanceof File && file.size > 0 ? await saveLocalFile(file) : undefined
      let description: string
      let status = 'Reviewed'
      let consultationRecord: ConsultationRecord | null = null
      if (recordType === 'Consultation') {
        const diagnosis = String(data.get('diagnosis')).trim()
        const notes = String(data.get('notes')).trim()
        const treatment = String(data.get('treatment')).trim()
        const followUp = String(data.get('followUp')).trim()
        description = `${diagnosis}. ${notes}${treatment ? ` Treatment: ${treatment}` : ''}${followUp ? ` Follow-up: ${followUp}` : ''}`
        consultationRecord = {
          id: recordId,
          patient: patientName,
          diagnosis,
          notes,
          treatment,
          prescriptions: '',
          tests: '',
          followUp,
          condition: String(data.get('condition')),
          date: localDate(0),
        }
      } else {
        description = String(data.get('description')).trim()
        status = recordType === 'Prescription' ? 'Active' : 'Recommended'
      }
      addLocalMedicalRecords([{
        id: recordId,
        date: localDate(0),
        type: recordType,
        description,
        doctor: profile.fullName,
        status,
        patientName,
        attachment,
      }])
      if (consultationRecord) setRecords([...records, consultationRecord])
      try {
        addLocalNotification('medifile-notifications', 'New medical record', `${profile.fullName} added a ${recordType.toLowerCase()} for ${patientName}. Review it in Medical Records.`)
        setRecordError('')
      } catch (cause) {
        setRecordError(cause instanceof Error ? `Record saved, but notification could not be saved: ${cause.message}` : 'Record saved, but notification could not be saved.')
      }
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : `Could not save this ${recordType.toLowerCase()}.`)
      return
    }
    setOpen(false)
  }

  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div><h1 className="text-2xl font-extrabold">My patients</h1><p className="mt-1 text-sm text-ink/55">Open patient profiles only after the patient grants access.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => openRecord('Consultation')} className="h-10 rounded-xl bg-accent-dark px-3 text-xs font-bold text-white">Add consultation</button>
        <button type="button" onClick={() => openRecord('Prescription')} className="h-10 rounded-xl border border-line px-3 text-xs font-bold">Add prescription</button>
        <button type="button" onClick={() => openRecord('Test report')} className="h-10 rounded-xl border border-line px-3 text-xs font-bold">Add test report</button>
      </div>
    </div>
    {recordError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{recordError}</p>}
    <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm" placeholder="Search assigned patients" /></label>
    {visible.length === 0
      ? <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No patients found</p></div>
      : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">{patient.id}</p></div><span className="rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{patient.status}</span></div>
            <p className="mt-3 text-sm text-ink/55">{patientHasGrantedAccess(patient.name) ? patient.summary : 'Patient history is hidden until access is granted.'}</p>
            <p className="mt-3 text-xs font-bold text-accent-dark">{patient.appointment}</p>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs text-ink/45">{records.filter((record) => record.patient === patient.name).length} consultation records</span>
              <button type="button" onClick={() => setSelectedPatient(patient)} className="text-xs font-bold text-accent-dark">Open patient profile</button>
            </div>
          </div>
        </div>
      </article>)}</div>}
    {records.length > 0 && <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Recent consultation records</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{records.slice().reverse().map((record) => <article key={record.id} className="rounded-lg border border-line p-4"><div><p className="text-sm font-extrabold">{record.patient}</p><p className="mt-1 text-xs text-ink/45">{record.date} · {record.condition}</p></div><p className="mt-3 text-sm font-bold">{record.diagnosis}</p><p className="mt-2 line-clamp-2 text-sm text-ink/55">{record.notes}</p></article>)}</div></section>}
    {open && <Modal title={`Add ${recordType.toLowerCase()}`} onClose={() => setOpen(false)}>
      <form onSubmit={addRecord} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold sm:col-span-2">Patient name<input required name="patient" list="assigned-patient-names" autoComplete="off" defaultValue={recordPatientName} placeholder="Type the patient’s full name" className="mt-2 h-11 w-full rounded-xl border border-line px-3" /><datalist id="assigned-patient-names">{patients.map((patient) => <option key={patient.id} value={patient.name} />)}</datalist></label>
        {recordType === 'Consultation' ? <>
          <label className="text-sm font-bold">Diagnosis<input required name="diagnosis" className="mt-2 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="text-sm font-bold">Patient condition<select name="condition" className="mt-2 h-11 w-full rounded-xl border border-line px-3"><option>Stable</option><option>Improving</option><option>Monitoring</option><option>Needs follow-up</option></select></label>
          <label className="text-sm font-bold sm:col-span-2">Consultation notes<textarea required name="notes" className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3" /></label>
          <label className="text-sm font-bold sm:col-span-2">Treatment details<textarea name="treatment" className="mt-2 h-20 w-full rounded-xl border border-line px-3 py-3" /></label>
          <label className="text-sm font-bold sm:col-span-2">Follow-up instructions<textarea name="followUp" className="mt-2 h-20 w-full rounded-xl border border-line px-3 py-3" /></label>
        </> : <label className="text-sm font-bold sm:col-span-2">{recordType === 'Prescription' ? 'Medication, dosage, and instructions' : 'Test or report details'}<textarea required name="description" className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3" /></label>}
        <label className="text-sm font-bold sm:col-span-2">Attach file (optional)<input type="file" name="attachment" accept="image/*,.pdf,.doc,.docx,.txt" className="mt-2 block w-full text-sm" /></label>
        <p className="rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Patient consent is required. Records and attachments are stored in this browser preview and are not encrypted or server-backed.</p>
        <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save {recordType.toLowerCase()}</button>
      </form>
    </Modal>}
    {selectedPatient && <Modal title={`${selectedPatient.name} · Patient profile`} onClose={() => setSelectedPatient(null)}>
      <p className="text-sm text-ink/55">{selectedPatient.id} · {selectedPatient.status} · {selectedPatient.appointment}</p>
      {patientHasGrantedAccess(selectedPatient.name) ? <>
        <div className="mt-4 rounded-lg bg-surface p-4"><p className="text-xs font-bold text-accent-dark">SHORT MEDICAL HISTORY</p><p className="mt-2 text-sm leading-6">{selectedPatient.summary}</p></div>
        {selectedPatient.name === patientProfile.name && <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Conditions</h3><p className="mt-2 text-sm text-ink/60">{conditions.map((item) => `${item.name}${item.status ? ` (${item.status})` : ''}`).join(', ') || 'No conditions recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Allergies</h3><p className="mt-2 text-sm text-ink/60">{allergies.map((item) => `${item.name}${item.severity ? ` (${item.severity})` : ''}${item.reaction ? `: ${item.reaction}` : ''}`).join('; ') || 'No allergies recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Current medications</h3><p className="mt-2 text-sm text-ink/60">{medications.filter((item) => item.active !== false).map((item) => `${item.name}${item.dosage ? ` ${item.dosage}` : ''}${item.frequency ? ` · ${item.frequency}` : ''}`).join('; ') || 'No medications recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Recent symptoms</h3><p className="mt-2 text-sm text-ink/60">{symptoms.slice(-3).reverse().map((item) => `${item.date}: ${item.symptom} (${item.severity})${item.notes ? ` — ${item.notes}` : ''}`).join('; ') || 'No symptoms recorded.'}</p></div>
        </div>}
        <h3 className="mt-5 font-extrabold">Medical records</h3>
        <div className="mt-3 grid gap-3">{patientRecords.filter((record) => record.patientName === selectedPatient.name || (!record.patientName && selectedPatient.name === patientProfile.name)).map((record) => <article key={record.id} className="rounded-lg border border-line p-3"><p className="text-xs font-bold text-ink/45">{record.date} · {record.type}</p><p className="mt-1 text-sm font-semibold">{record.description}</p><p className="mt-1 text-xs text-ink/45">{record.doctor} · {record.status}</p>{record.attachment && <div className="mt-2"><LocalFileActions attachment={record.attachment} /></div>}</article>)}</div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => { openRecord('Consultation', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Add consultation</button>
          <button type="button" onClick={() => { openRecord('Prescription', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg border border-line px-3 text-xs font-bold">Add prescription</button>
          <button type="button" onClick={() => { openRecord('Test report', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg border border-line px-3 text-xs font-bold">Add test report</button>
        </div>
      </> : <p className="mt-5 rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm leading-6 text-ink/65">This patient has not granted you access to their medical history. Ask them to open Shared Access in the patient portal and scan or enter your active profile code.</p>}
    </Modal>}
  </>
}

export function DoctorProfilePage() {
  const [saved, setSaved] = useState(false)
  const [profile, setProfile] = useStoredState('medifile-doctor-profile', {
    fullName: 'Dr. Sarah Johnson',
    phone: '+91 98765 43210',
    qualification: 'MBBS, MD Cardiology',
    experience: '12',
    registrationNumber: 'MCI-REG-45821',
    specialization: 'Cardiology',
    availability: 'Available',
    history: 'Consultant cardiologist with experience in interventional cardiology and preventive heart care.',
  })
  const [localHospitalLinks] = useStoredState<DoctorHospitalLink[]>(doctorHospitalLinksKey, [])
  const [shareCode, setShareCode] = useState<DoctorProfileShareCode | null>(() => readDoctorProfileShareCode())
  const [now, setNow] = useState(0)
  const [shareError, setShareError] = useState('')
  const [copied, setCopied] = useState(false)
  const { hospitalMemberships } = useAuth()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setProfile({
      ...profile,
      fullName: String(data.get('fullName')).trim(),
      phone: String(data.get('phone')).trim(),
      qualification: String(data.get('qualification')).trim(),
      experience: String(data.get('experience')),
      specialization: String(data.get('specialization')).trim(),
      availability: String(data.get('availability')),
      history: String(data.get('history')).trim(),
    })
    revokeDoctorProfileShareCode()
    setShareCode(null)
    setShareError('')
    setSaved(true)
  }
  const localLinks = localHospitalLinks.map((item) => ({ ...item, staffRole: 'Linked doctor' }))
  const allLinks = [...hospitalMemberships, ...localLinks].filter((item, index, list) =>
    list.findIndex((other) => other.hospitalId === item.hospitalId || other.hospitalName === item.hospitalName) === index)
  const linkedHospitals = allLinks.length ? allLinks : [
    { hospitalId: 'demo-1', hospitalName: 'City General Hospital', staffRole: 'doctor' },
    { hospitalId: 'demo-2', hospitalName: 'Metro Care Hospital', staffRole: 'doctor' },
  ]
  const shareExpired = Boolean(shareCode && now >= shareCode.expiresAt)

  async function copyShareCode() {
    if (!shareCode || shareExpired) return
    try {
      await navigator.clipboard.writeText(shareCode.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      setShareError('')
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not copy the doctor code.')
    }
  }

  function createShareCode() {
    try {
      const publicProfile: DoctorProfileSummary = {
        fullName: profile.fullName,
        phone: profile.phone,
        qualification: profile.qualification,
        experience: profile.experience,
        registrationNumber: profile.registrationNumber,
        specialization: profile.specialization,
        availability: profile.availability,
      }
      const nextCode = createDoctorProfileShareCode(publicProfile)
      setShareCode(nextCode)
      setNow(Date.now())
      setShareError('')
      setCopied(false)
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not generate the doctor code.')
    }
  }

  function revokeShareCode() {
    revokeDoctorProfileShareCode()
    setShareCode(null)
    setShareError('')
    setCopied(false)
  }

  return <>
    <div><h1 className="text-2xl font-extrabold">Doctor profile</h1><p className="mt-1 text-sm text-ink/55">Professional details and linked hospitals.</p></div>
    {saved && <p className="mt-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Profile changes saved. Generate a new sharing code to share updated details.</p>}
    <div className="mt-7 grid gap-5 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-xl border border-line bg-white p-6 text-center"><div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-accent-dark text-2xl font-extrabold text-white">{profile.fullName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div><p className="mt-4 font-extrabold">{profile.fullName}</p><p className="mt-1 text-xs text-ink/45">{profile.specialization} · {profile.availability}</p></aside>
      <form onSubmit={save} className="rounded-xl border border-line bg-white p-5 sm:p-7">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" name="fullName"><input name="fullName" required defaultValue={profile.fullName} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" defaultValue={profile.phone} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Qualification" name="qualification"><input name="qualification" defaultValue={profile.qualification} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Experience (years)" name="experience"><input name="experience" type="number" min="0" defaultValue={profile.experience} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Medical registration number" name="registrationNumber" required={false}><input name="registrationNumber" readOnly defaultValue={profile.registrationNumber} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm" /></Field>
          <Field label="Specialization" name="specialization"><input name="specialization" defaultValue={profile.specialization} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
          <Field label="Availability" name="availability"><select name="availability" defaultValue={profile.availability} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Available</option><option>Busy</option><option>Offline</option></select></Field>
        </div>
        <label className="mt-5 block text-sm font-bold">Professional history<textarea name="history" defaultValue={profile.history} className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3 text-sm" /></label>
        <button type="submit" className="mt-5 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Save profile</button>
      </form>
    </div>
    <section className="mt-5 grid gap-5 lg:grid-cols-[1fr_auto] rounded-xl border border-line bg-white p-5">
      <div><h2 className="font-extrabold">Share doctor profile with a hospital or patient</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink/55">Hospitals can scan or enter this code to add your profile to their staff list. A patient can use it to grant you access to their medical summary.</p>
        {shareCode && !shareExpired && <><p className="mt-4 break-all rounded-lg bg-surface p-3 font-mono text-lg font-bold">{shareCode.code}</p><p className="mt-2 text-xs text-ink/50">Expires at {new Date(shareCode.expiresAt).toLocaleTimeString()} · code is valid for five minutes.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void copyShareCode()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-bold"><Copy size={15} />{copied ? 'Copied' : 'Copy code'}</button><button type="button" onClick={revokeShareCode} className="h-10 rounded-lg border border-error px-3 text-sm font-bold text-error">Revoke code</button></div></>}
        {shareExpired && <p role="status" className="mt-4 text-sm font-bold text-warning">This code has expired. Generate a new one to share your profile.</p>}
        {shareError && <p role="alert" className="mt-3 text-sm text-error">{shareError}</p>}
        <p className="mt-4 rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55">Preview only: codes and links are stored in this browser. Backend verification and cross-device linking are not connected.</p>
        <button type="button" onClick={createShareCode} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><RefreshCw size={15} />{shareCode ? 'Generate new code' : 'Generate sharing code'}</button>
      </div>
      {shareCode && !shareExpired ? <div className="grid place-items-center rounded-lg border border-line p-4"><QRCodeSVG value={shareCode.code} size={148} /><p className="mt-3 inline-flex items-center gap-1 text-xs font-bold"><QrCode size={14} />Scan to share profile</p></div> : <div className="grid min-h-44 min-w-44 place-items-center rounded-lg bg-surface text-ink/35"><QrCode size={40} /></div>}
    </section>
    <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Linked hospitals</h2><div className="mt-4">{linkedHospitals.map((item) => <div key={item.hospitalId} className="flex items-center gap-3 border-t border-line py-4 first:border-0"><Building2 size={18} className="text-accent-dark" /><div className="flex-1"><p className="text-sm font-bold">{item.hospitalName}</p><p className="mt-1 text-xs text-ink/45">{item.staffRole}</p></div><span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span></div>)}</div></section>
  </>
}
