import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, Bell, Building2, CalendarDays, CheckCircle2, Copy, Eye, EyeOff, LockKeyhole, Mail, Menu, QrCode, RefreshCw, Search, Stethoscope, UserRound, Users, X } from 'lucide-react'
import { ensureAccountProfile, signInWithPassword, signUpWithPassword } from '@/services/authService'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { formatAppointmentDate, formatAppointmentTime, localDate, type Appointment } from '@/lib/appointments'
import { getDoctorProfile, registerDoctorProfile, saveDoctorProfile } from '@/services/profileService'
import { createShareToken, resolveShare, revokeShareToken } from '@/services/sharingService'
import { createDoctorRecord, getDoctorPatientSummary, listDoctorPatients, listMedicalRecords } from '@/services/patientDataService'
import type { ClinicalSummary } from '@/services/patientDataService'
import { getDoctorAppointmentPatientSummary, listDoctorAppointmentNotifications, listDoctorAppointments, markDoctorNotificationRead, rescheduleDoctorAppointment, respondToHospitalAppointment } from '@/services/appointmentService'

function Field({ label, name, type = 'text', required = true, children }: { label: string; name: string; type?: string; required?: boolean; children?: ReactNode }) {
  return <label className="block text-sm font-bold">{label}{children ? <span className="mt-2 block">{children}</span> : <input required={required} type={type} name={name} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm font-normal outline-none focus:border-accent" />}</label>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><div className="mt-5">{children}</div></section></div>
}

type DoctorAppointment = Appointment & {
  hospitalId: string
  doctorProfileId: string | null
  patientProfileId: string | null
  familyMemberId: string | null
}

type DoctorPatient = {
  name: string
  id: string
  patientProfileId: string
  familyMemberId: string | null
  expiresAt: string
}

type DoctorNotification = {
  id: string
  title: string
  detail: string
  time: string
  unread: boolean
}

export function DoctorAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function finishDoctorAuthentication(user: User) {
    const profile = await ensureAccountProfile(user)
    if (profile.role !== 'patient' && profile.role !== 'doctor') {
      throw new Error('This account is not eligible for doctor profile setup.')
    }

    const { data: doctorProfile, error: doctorProfileError } = await supabase
      .from('doctor_profiles')
      .select('profile_id')
      .eq('profile_id', user.id)
      .maybeSingle()
    if (doctorProfileError) throw doctorProfileError

    if (!doctorProfile) {
      const metadata = user.user_metadata
      if (!metadata?.doctor_registration_number) {
        throw new Error('Your doctor profile is not set up. Contact support to complete registration.')
      }
      await registerDoctorProfile({
        qualification: String(metadata.doctor_qualification ?? ''),
        experienceYears: Number(metadata.doctor_experience ?? 0),
        registrationNumber: String(metadata.doctor_registration_number),
        specialization: String(metadata.doctor_specialization ?? ''),
      })
    }

    await refresh()
    navigate('/doctor')
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      if (isRegister) {
        const qualification = String(form.get('qualification'))
        const experience = Number(form.get('experience'))
        const registrationNumber = String(form.get('registrationNumber')).trim()
        const specialization = String(form.get('specialization')).trim()
        const result = await signUpWithPassword({
          name: String(form.get('fullName')),
          email: String(form.get('email')),
          password: String(form.get('password')),
          metadata: { doctor_qualification: qualification, doctor_experience: experience, doctor_registration_number: registrationNumber, doctor_specialization: specialization },
        })
        if (!result.session) {
          setNotice('Account created. Confirm your email, then log in to finish setting up your doctor profile.')
          return
        }
        if (!result.user) throw new Error('Your account was created but could not be loaded. Please log in to continue.')
        await ensureAccountProfile(result.user)
        await registerDoctorProfile({ qualification, experienceYears: experience, registrationNumber, specialization })
        await refresh()
        navigate('/doctor')
        return
      } else {
        const { user } = await signInWithPassword(String(form.get('email')), String(form.get('password')))
        if (!user) throw new Error('Could not load your doctor account.')
        await finishDoctorAuthentication(user)
        return
      }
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
        <section className="flex items-center px-6 py-10 sm:px-12 lg:px-16"><div className="w-full"><p className="text-xs font-extrabold uppercase text-accent-dark">{isRegister ? 'Doctor registration' : 'Doctor login'}</p><h2 className="mt-3 text-3xl font-extrabold">{isRegister ? 'Create your doctor account' : 'Welcome back, doctor'}</h2><p className="mt-3 text-sm leading-6 text-ink/55">{isRegister ? 'Create an account and add your professional profile details.' : 'Access hospitals and patient records only where authorized.'}</p>
          <form className="mt-7 space-y-4" onSubmit={submit}>
            {isRegister && <>
              <Field label="Full name" name="fullName"><input required name="fullName" autoComplete="name" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" autoComplete="tel" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Qualification" name="qualification"><select name="qualification" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"><option>MBBS</option><option>BDS</option><option>BAMS</option><option>Other</option></select></Field><Field label="Experience (years)" name="experience"><input required type="number" min="0" name="experience" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field></div>
              <Field label="Medical registration number" name="registrationNumber"><input required name="registrationNumber" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Specialization" name="specialization"><input required name="specialization" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
            </>}
            <label className="block text-sm font-bold">Email address<span className="relative mt-2 block"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required type="email" name="email" autoComplete="email" className="h-11 w-full rounded-xl border border-line pl-11 pr-4 text-sm" /></span></label>
            <label className="block text-sm font-bold">Password<span className="relative mt-2 block"><LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required minLength={8} type={showPassword ? 'text' : 'password'} name="password" autoComplete={isRegister ? 'new-password' : 'current-password'} className="h-11 w-full rounded-xl border border-line pl-11 pr-12 text-sm" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-ink/45" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            {!isRegister && <Link to="/reset-password?returnTo=%2Fdoctor%2Flogin" className="block text-right text-xs font-bold text-accent-dark hover:underline">Forgot password?</Link>}
            {error && <p role="alert" className="rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm font-bold text-error">{error}</p>}
            <button disabled={busy} type="submit" className="h-12 w-full rounded-xl bg-accent-dark text-sm font-extrabold text-white disabled:opacity-60">{busy ? 'Please wait...' : isRegister ? 'Create doctor account' : 'Log in'}</button>
          </form>
          {notice && <p role="status" className="mt-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">{notice}</p>}
          <p className="mt-7 text-center text-sm text-ink/55">{isRegister ? 'Already have an account?' : 'New doctor?'} <Link to={isRegister ? '/doctor/login' : '/doctor/register'} className="font-extrabold text-accent-dark">{isRegister ? 'Log in' : 'Register'}</Link></p>
        </div></section>
      </div>
    </main>
  )
}

export function DoctorLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState<DoctorNotification | null>(null)
  const [notifications, setNotifications] = useState<DoctorNotification[]>([])
  const [notificationError, setNotificationError] = useState('')
  const [signOutError, setSignOutError] = useState('')
  const { signOut, userId } = useAuth()
  const navigation = [{ label: 'Dashboard', path: '/doctor', icon: CalendarDays }, { label: 'My Patients', path: '/doctor/patients', icon: Users }, { label: 'Profile', path: '/doctor/profile', icon: UserRound }]
  useEffect(() => {
    if (!userId) return
    let active = true
    async function refreshNotifications() {
      const rows = await listDoctorAppointmentNotifications()
      if (!active) return
      setNotifications(rows.map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.body,
        time: new Date(item.created_at).toLocaleString(),
        unread: item.read_at === null,
      })))
    }
    void refreshNotifications().catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not load doctor notifications.'))
    const channel = supabase.channel(`doctor-notifications-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_profile_id=eq.${userId}`,
      }, () => {
        void refreshNotifications().catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not refresh doctor notifications.'))
      })
      .subscribe()
    const refreshTimer = window.setInterval(() => {
      void refreshNotifications().catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not refresh doctor notifications.'))
    }, 30000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
      void supabase.removeChannel(channel)
    }
  }, [userId])
  function openNotification(item: DoctorNotification) {
    setSelectedNotification(item)
    if (!item.unread || typeof item.id !== 'string') return
    setNotifications((current) => current.map((row) => row.id === item.id ? { ...row, unread: false } : row))
    void markDoctorNotificationRead(item.id)
      .then(() => setNotificationError(''))
      .catch((cause) => setNotificationError(cause instanceof Error ? cause.message : 'Could not mark notification as read.'))
  }
  return <div className="min-h-screen bg-[#FAFAFB] text-ink"><aside className="fixed inset-y-0 left-0 z-50 hidden w-64 border-r border-line bg-white md:block"><div className="flex h-24 items-center border-b border-line px-6"><Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-dark text-white"><Stethoscope size={19} /></span><div><p className="text-lg font-extrabold">MediFile</p><p className="mt-0.5 text-xs text-ink/45">Doctor Portal</p></div></Link></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65 hover:bg-surface'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside>
    {menuOpen && <><button type="button" className="fixed inset-0 z-[60] bg-ink/30 md:hidden" onClick={() => setMenuOpen(false)} /><aside className="fixed inset-y-0 left-0 z-[70] w-[280px] bg-white shadow-subtle md:hidden"><div className="flex h-20 items-center justify-between border-b border-line px-5"><Link to="/" className="flex items-center gap-2"><Stethoscope size={21} className="text-accent-dark" /><span className="font-extrabold">MediFile Doctor</span></Link><button type="button" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} onClick={() => setMenuOpen(false)} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside></>}
    <div className="md:pl-64"><header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-line bg-white px-5 lg:px-8"><button type="button" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-line md:hidden"><Menu size={19} /></button><p className="hidden text-sm font-bold text-ink/55 sm:block">Doctor Portal</p><div className="flex items-center gap-2"><button type="button" onClick={() => setNotificationsOpen(true)} aria-label="Doctor notifications" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line"><Bell size={18} />{notifications.some((item) => item.unread) && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-error" />}</button><button type="button" onClick={() => { setSignOutError(''); void signOut().catch((cause) => setSignOutError(cause instanceof Error ? cause.message : 'Could not sign out.')) }} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button></div></header><main className="p-5 lg:p-8">{signOutError && <p role="alert" className="mb-4 rounded-lg bg-error/5 p-3 text-sm text-error">{signOutError}</p>}{children}{notificationsOpen && <Modal title="Doctor notifications" onClose={() => setNotificationsOpen(false)}>{notificationError && <p role="alert" className="mb-3 text-sm text-error">{notificationError}</p>}{notifications.length === 0 ? <p className="text-sm text-ink/55">No notifications yet.</p> : <div className="grid gap-3">{notifications.map((item) => <button type="button" key={item.id} onClick={() => openNotification(item)} className="flex w-full items-start gap-3 rounded-lg border border-line p-3 text-left hover:bg-surface"><Bell size={16} className="mt-1 shrink-0 text-accent-dark" /><span className="flex-1"><span className="block text-sm font-bold">{item.title}</span><span className="mt-1 block text-sm text-ink/55">{item.detail}</span></span><span className="text-xs text-ink/45">{item.time}</span></button>)}</div>}</Modal>}{selectedNotification && <Modal title={selectedNotification.title} onClose={() => setSelectedNotification(null)}><p className="text-sm leading-6 text-ink/65">{selectedNotification.detail}</p><p className="mt-4 text-xs text-ink/45">{selectedNotification.time}</p>{notificationError && <p role="alert" className="mt-3 text-sm text-error">{notificationError}</p>}<Link to="/doctor" onClick={() => setSelectedNotification(null)} className="mt-5 inline-flex h-10 items-center rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Open doctor schedule</Link></Modal>}</main></div></div>
}

export function DoctorDashboardPage() {
  const [hospitalFilter, setHospitalFilter] = useState('All linked hospitals')
  const [appointments, setAppointments] = useState<DoctorAppointment[]>([])
  const [rescheduling, setRescheduling] = useState<DoctorAppointment | null>(null)
  const [historyAppointment, setHistoryAppointment] = useState<DoctorAppointment | null>(null)
  const [patientSummary, setPatientSummary] = useState<ClinicalSummary | null>(null)
  const [patientRecords, setPatientRecords] = useState<Array<{ date: string; title: string; description: string | null }>>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [patientCode, setPatientCode] = useState('')
  const [patientCodeBusy, setPatientCodeBusy] = useState(false)
  const [patientCodeError, setPatientCodeError] = useState('')
  const [statusError, setStatusError] = useState('')
  const { hospitalMemberships, membershipError, userId, refresh } = useAuth()
  const [loading, setLoading] = useState(true)
  const refreshAppointments = useCallback(async () => {
    setAppointments(await listDoctorAppointments())
  }, [])
  useEffect(() => {
    let active = true
    listDoctorAppointments()
      .then((rows) => {
        if (!active) return
        setAppointments(rows)
      })
      .catch((cause) => { if (active) setStatusError(cause instanceof Error ? cause.message : 'Could not load doctor appointments.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
      if (!userId) return
      const refresh = () => {
        void refreshAppointments().catch((cause) => setStatusError(cause instanceof Error ? cause.message : 'Could not refresh appointments.'))
      }
      const channel = supabase.channel(`doctor-appointments-${userId}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'hospital_appointments',
          filter: `doctor_profile_id=eq.${userId}`,
        }, refresh)
        .subscribe()
      const refreshTimer = window.setInterval(refresh, 15000)
      return () => {
        window.clearInterval(refreshTimer)
        void supabase.removeChannel(channel)
      }
  }, [refreshAppointments, userId])
  const linkedHospitalNames = hospitalMemberships.map((item) => item.hospitalName)
  const todayAppointments = appointments.filter((item) =>
    item.date === localDate(0)
    && item.status !== 'Rejected'
    && item.status !== 'Cancelled'
    && (hospitalFilter === 'All linked hospitals' || item.hospitalName === hospitalFilter))
  const upcomingAppointments = appointments.filter((item) =>
    item.date >= localDate(0)
    && item.status !== 'Rejected'
    && item.status !== 'Cancelled'
    && (hospitalFilter === 'All linked hospitals' || item.hospitalName === hospitalFilter))
  const stats = [
    [String(todayAppointments.length), "Today's appointments"],
    [String(todayAppointments.filter((item) => item.status === 'Pending' || item.status === 'Sent').length), 'Pending'],
    [String(todayAppointments.filter((item) => item.status === 'Accepted').length), 'Accepted'],
    [String(todayAppointments.filter((item) => item.status === 'Completed').length), 'Completed'],
    [String(new Set(appointments.filter((item) => item.status === 'Accepted' || item.status === 'Completed').map((item) => item.patient)).size), 'Assigned patients'],
    [String(appointments.filter((item) => item.status === 'Accepted' && item.department.toLowerCase().includes('surgery')).length), 'Surgeries'],
  ]

  async function updateStatus(id: string | number, status: 'Accepted' | 'Rejected' | 'Completed') {
    try {
      await respondToHospitalAppointment(id, status)
      await refreshAppointments()
      setStatusError('')
    } catch (cause) {
      setStatusError(cause instanceof Error ? cause.message : 'Could not update the appointment.')
    }
  }

  async function reschedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rescheduling) return
    const data = new FormData(event.currentTarget)
    try {
      await rescheduleDoctorAppointment(
        rescheduling.id,
        String(data.get('date')),
        String(data.get('time')),
      )
      await refreshAppointments()
      setStatusError('')
      setRescheduling(null)
    } catch (cause) {
      setStatusError(cause instanceof Error ? cause.message : 'Could not reschedule the appointment.')
    }
  }

  async function openPatientHistory(appointment: DoctorAppointment) {
    if (!appointment.patientProfileId) return
    setHistoryAppointment(appointment)
    setPatientSummary(null)
    setPatientRecords([])
    setHistoryError('')
    setHistoryLoading(true)
    try {
      const [summary, records] = await Promise.all([
        getDoctorAppointmentPatientSummary(appointment.id),
        listMedicalRecords(),
      ])
      setPatientSummary(summary)
      setPatientRecords(records
        .filter((record) => record.owner_profile_id === appointment.patientProfileId && record.family_member_id === appointment.familyMemberId)
        .map((record) => ({ date: record.record_date, title: record.title, description: record.description })))
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Could not load the patient’s shared medical history.')
    } finally {
      setHistoryLoading(false)
    }
  }

  async function lookupPatientByCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPatientCodeBusy(true)
    setPatientCodeError('')
    try {
      const code = patientCode.trim()
      const share = await resolveShare(code, 'patient')
      if (share.type !== 'patient') throw new Error('Enter a valid patient code or MediFile link.')

      const latestAppointments = await listDoctorAppointments()
      setAppointments(latestAppointments)
      const appointment = latestAppointments.find((item) =>
        item.patientProfileId === share.profileId
        && item.familyMemberId === share.familyMemberId
        && (item.status === 'Accepted' || item.status === 'Completed'))
      if (!appointment) {
        throw new Error('No accepted or completed appointment for this patient is assigned to you. A patient code does not grant record access.')
      }

      setPatientCode('')
      await openPatientHistory(appointment)
    } catch (cause) {
      setPatientCodeError(cause instanceof Error ? cause.message : 'Could not find an accepted appointment for this patient.')
    } finally {
      setPatientCodeBusy(false)
    }
  }

  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Doctor dashboard</h1><p className="mt-1 text-sm text-ink/55">Appointments sent by linked hospitals.</p></div><label className="text-xs font-bold text-ink/55">Hospital<select value={hospitalFilter} onChange={(event) => setHospitalFilter(event.target.value)} className="mt-2 block h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink"><option>All linked hospitals</option>{linkedHospitalNames.map((name) => <option key={name}>{name}</option>)}</select></label></div>
    <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{stats.map(([value, label]) => <div key={label} className="rounded-xl border border-line bg-white p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold text-ink/55">{label}</p></div>)}</section>
    {membershipError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">Could not load linked hospital details: {membershipError} <button type="button" onClick={() => void refresh()} className="ml-2 font-bold underline">Retry</button></p>}
    {statusError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{statusError}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading appointments...</p>}
    <section className="mt-5 rounded-xl border border-line bg-white p-5">
      <h2 className="font-extrabold">Find an appointment patient</h2>
      <p className="mt-1 text-sm text-ink/55">Enter a patient’s temporary MediFile code or link to open history for an appointment you accepted.</p>
      <form onSubmit={(event) => void lookupPatientByCode(event)} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="doctor-patient-code">Patient code or link</label>
        <input id="doctor-patient-code" required value={patientCode} onChange={(event) => setPatientCode(event.target.value)} placeholder="Paste patient code or MediFile link" className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3 text-sm" />
        <button type="submit" disabled={patientCodeBusy} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-60">{patientCodeBusy ? 'Checking...' : 'Find patient'}</button>
      </form>
      {patientCodeError && <p role="alert" className="mt-3 text-sm text-error">{patientCodeError}</p>}
    </section>
    <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Upcoming appointments</h2>{upcomingAppointments.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No appointments sent to this doctor</p><p className="mt-2 text-sm text-ink/55">Appointments appear here after the hospital reviews and sends them.</p></div> : <div className="mt-5 grid gap-3">{upcomingAppointments.map((item) => <article key={item.id} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center"><div><p className="text-sm font-extrabold">{item.patient}</p><p className="mt-1 text-xs text-ink/45">{item.concern}</p>    <p className="mt-1 text-xs font-bold text-accent-dark">{item.hospitalName || 'Hospital details unavailable'}</p></div><div><p className="text-sm font-bold">{formatAppointmentDate(item.date)} · {formatAppointmentTime(item.time)}</p><p className="mt-1 text-xs text-ink/45">{item.department}</p></div><div className="flex flex-wrap gap-2">{item.status === 'Sent' || item.status === 'Pending' ? <><button type="button" onClick={() => updateStatus(item.id, 'Accepted')} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Accept</button><button type="button" onClick={() => updateStatus(item.id, 'Rejected')} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Reject</button></> : item.status === 'Accepted' ? <><button type="button" onClick={() => updateStatus(item.id, 'Completed')} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Mark complete</button><button type="button" onClick={() => setRescheduling(item)} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Reschedule</button></> : <span className={`rounded-full px-3 py-2 text-xs font-bold ${item.status === 'Completed' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{item.status}</span>}{(item.status === 'Accepted' || item.status === 'Completed') && item.patientProfileId && <button type="button" onClick={() => void openPatientHistory(item)} className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Patient history</button>}</div></article>)}</div>}</section>
    {rescheduling && <Modal title={`Reschedule ${rescheduling.patient}`} onClose={() => setRescheduling(null)}><form onSubmit={reschedule} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">New date<input required min={localDate(0)} type="date" name="date" defaultValue={rescheduling.date} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><label className="text-sm font-bold">New time<input required type="time" name="time" defaultValue={rescheduling.time} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label><p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">The updated time is visible in the hospital appointment list.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save new time</button></form></Modal>}
    {historyAppointment && <Modal title={`Shared health history · ${historyAppointment.patient}`} onClose={() => setHistoryAppointment(null)}>{historyLoading ? <p role="status" className="text-sm text-ink/55">Checking hospital consent and loading health history...</p> : historyError ? <p role="alert" className="text-sm text-error">{historyError}</p> : patientSummary && <div className="grid gap-3 text-sm"><p className="text-xs text-ink/50">Available only while this patient’s hospital access consent is active.</p><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Medical history</h3><div className="mt-2 grid gap-2 text-ink/65">{patientSummary.history.length ? patientSummary.history.map((item, index) => <p key={`${item.title}-${index}`}>{item.title}{item.details ? `: ${item.details}` : ''}</p>) : <p>No history recorded.</p>}</div></section><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Symptoms</h3><p className="mt-2 text-ink/65">{patientSummary.symptoms.map((item) => `${item.symptom}${item.severity ? ` (${item.severity})` : ''}`).join('; ') || 'No symptoms recorded.'}</p></section><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Allergies</h3><p className="mt-2 text-ink/65">{[...patientSummary.allergies.map((item) => `${item.name}${item.reaction ? `: ${item.reaction}` : ''}`), patientSummary.allergies_summary].filter(Boolean).join('; ') || 'No allergies recorded.'}</p></section><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Medications</h3><p className="mt-2 text-ink/65">{[...patientSummary.medications.map((item) => `${item.name}${item.dosage ? ` ${item.dosage}` : ''}${item.frequency ? ` · ${item.frequency}` : ''}`), patientSummary.medications_summary].filter(Boolean).join('; ') || 'No medications recorded.'}</p></section><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Conditions</h3><p className="mt-2 text-ink/65">{[...patientSummary.conditions.map((item) => `${item.name}${item.status ? ` (${item.status})` : ''}`), patientSummary.conditions_summary].filter(Boolean).join('; ') || 'No conditions recorded.'}</p></section><section className="rounded-lg border border-line p-3"><h3 className="font-extrabold">Previous records</h3>{patientRecords.length ? <div className="mt-2 grid gap-2">{patientRecords.map((record, index) => <p key={`${record.date}-${record.title}-${index}`}><b>{record.title}</b> · {record.date}{record.description ? ` — ${record.description}` : ''}</p>)}</div> : <p className="mt-2 text-ink/65">No previous records available.</p>}</section></div>}</Modal>}
  </>
}

export function DoctorPatientsPage() {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [patients, setPatients] = useState<DoctorPatient[]>([])
  const [patientRecords, setPatientRecords] = useState<Array<{ id: string; date: string; type: string; title: string; description: string | null; provider: string; status: string }>>([])
  const [patientSummary, setPatientSummary] = useState<Awaited<ReturnType<typeof getDoctorPatientSummary>> | null>(null)
  const [recordError, setRecordError] = useState('')
  const [loading, setLoading] = useState(true)
  const [selectedPatient, setSelectedPatient] = useState<DoctorPatient | null>(null)
  const [recordType, setRecordType] = useState<'Consultation' | 'Prescription' | 'Test report'>('Consultation')
  const [recordPatientName, setRecordPatientName] = useState('')
  useEffect(() => {
    let active = true
    listDoctorPatients()
      .then((rows) => { if (active) setPatients(rows.map((row) => ({ id: `${row.patient_profile_id}:${row.family_member_id ?? 'self'}`, patientProfileId: row.patient_profile_id, familyMemberId: row.family_member_id, name: row.full_name, expiresAt: row.expires_at }))) })
      .catch((cause) => { if (active) setRecordError(cause instanceof Error ? cause.message : 'Could not load consented patients.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const visible = patients.filter((patient) => `${patient.name} ${patient.id}`.toLowerCase().includes(search.toLowerCase()))

  function openRecord(type: 'Consultation' | 'Prescription' | 'Test report', patientName = '') {
    setRecordType(type)
    setRecordPatientName(patientName)
    setRecordError('')
    setOpen(true)
  }

  async function addRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const patientName = String(data.get('patient')).trim()
    const patient = patients.find((item) => item.name.toLowerCase() === patientName.toLowerCase())
    if (!patient) {
      setRecordError('The patient must grant you profile access before you can add a medical record.')
      return
    }
    try {
      let description: string
      if (recordType === 'Consultation') {
        const diagnosis = String(data.get('diagnosis')).trim()
        const notes = String(data.get('notes')).trim()
        const treatment = String(data.get('treatment')).trim()
        const followUp = String(data.get('followUp')).trim()
        description = `${diagnosis}. ${notes}${treatment ? ` Treatment: ${treatment}` : ''}${followUp ? ` Follow-up: ${followUp}` : ''}`
      } else {
        description = String(data.get('description')).trim()
      }
      await createDoctorRecord({
        patientId: patient.patientProfileId,
        familyMemberId: patient.familyMemberId,
        category: recordType === 'Prescription' ? 'prescription' : recordType === 'Test report' ? 'blood_test' : 'other',
        title: recordType,
        description,
        date: localDate(0),
      })
      await refreshSelectedPatient(patient)
      setRecordError('')
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : `Could not save this ${recordType.toLowerCase()}.`)
      return
    }
    setOpen(false)
  }

  async function refreshSelectedPatient(patient: DoctorPatient) {
    const [summary, rows] = await Promise.all([
      getDoctorPatientSummary(patient.patientProfileId, patient.familyMemberId),
      listMedicalRecords(),
    ])
    setPatientSummary(summary)
    setPatientRecords(rows.filter((row) => row.owner_profile_id === patient.patientProfileId && row.family_member_id === patient.familyMemberId).map((row) => ({
      id: row.id,
      date: row.record_date,
      type: row.category,
      title: row.title,
      description: row.description,
      provider: row.provider_name ?? 'Not specified',
      status: row.verification_status,
    })))
  }

  async function openPatient(patient: DoctorPatient) {
    setSelectedPatient(patient)
    setPatientSummary(null)
    setRecordError('')
    try {
      await refreshSelectedPatient(patient)
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : 'Could not load patient information.')
    }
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
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading patients who granted consent...</p>}
    <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm" placeholder="Search assigned patients" /></label>
    {visible.length === 0
      ? <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No patients found</p></div>
      : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">Consent expires {new Date(patient.expiresAt).toLocaleString()}</p></div><span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Access granted</span></div>
            <p className="mt-3 text-sm text-ink/55">Patient has granted time-limited access to their medical summary and records.</p>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs text-ink/45">Consent-based access</span>
              <button type="button" onClick={() => void openPatient(patient)} className="text-xs font-bold text-accent-dark">Open patient profile</button>
            </div>
          </div>
        </div>
      </article>)}</div>}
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
        <p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Patient consent is checked by the database when this record is saved.</p>
        <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save {recordType.toLowerCase()}</button>
      </form>
    </Modal>}
    {selectedPatient && <Modal title={`${selectedPatient.name} · Patient profile`} onClose={() => setSelectedPatient(null)}>
      <p className="text-sm text-ink/55">Consent expires {new Date(selectedPatient.expiresAt).toLocaleString()}</p>
      {patientSummary ? <>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Medical history</h3><p className="mt-2 text-sm text-ink/60">{patientSummary.history.map((item) => `${item.title}${item.type ? ` (${item.type})` : ''}${item.details ? `: ${item.details}` : ''}`).join('; ') || 'No medical history recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Symptoms</h3><p className="mt-2 text-sm text-ink/60">{patientSummary.symptoms.map((item) => `${item.recorded_at}: ${item.symptom ?? 'Symptom'}${item.severity ? ` (${item.severity})` : ''}${item.notes ? ` · ${item.notes}` : ''}`).join('; ') || 'No symptoms recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Conditions</h3><p className="mt-2 text-sm text-ink/60">{[...patientSummary.conditions.map((item) => `${item.name}${item.status ? ` (${item.status})` : ''}`), patientSummary.conditions_summary].filter(Boolean).join(', ') || 'No conditions recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Allergies</h3><p className="mt-2 text-sm text-ink/60">{[...patientSummary.allergies.map((item) => `${item.name}${item.severity ? ` (${item.severity})` : ''}${item.reaction ? `: ${item.reaction}` : ''}`), patientSummary.allergies_summary].filter(Boolean).join('; ') || 'No allergies recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Current medications</h3><p className="mt-2 text-sm text-ink/60">{[...patientSummary.medications.map((item) => `${item.name}${item.dosage ? ` ${item.dosage}` : ''}${item.frequency ? ` · ${item.frequency}` : ''}`), patientSummary.medications_summary].filter(Boolean).join('; ') || 'No medications recorded.'}</p></div>
          <div className="rounded-lg border border-line p-3"><h3 className="text-sm font-extrabold">Profile</h3><p className="mt-2 text-sm text-ink/60">DOB: {patientSummary.profile.dob ?? 'Not provided'} · Blood group: {patientSummary.profile.blood_group ?? 'Not provided'}</p></div>
        </div>
        <h3 className="mt-5 font-extrabold">Medical records</h3>
        <div className="mt-3 grid gap-3">{patientRecords.map((record) => <article key={record.id} className="rounded-lg border border-line p-3"><p className="text-xs font-bold text-ink/45">{record.date} · {record.type}</p><p className="mt-1 text-sm font-semibold">{record.title}</p>{record.description && <p className="mt-1 text-sm text-ink/60">{record.description}</p>}<p className="mt-1 text-xs text-ink/45">{record.provider} · {record.status}</p></article>)}</div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => { openRecord('Consultation', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Add consultation</button>
          <button type="button" onClick={() => { openRecord('Prescription', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg border border-line px-3 text-xs font-bold">Add prescription</button>
          <button type="button" onClick={() => { openRecord('Test report', selectedPatient.name); setSelectedPatient(null) }} className="h-10 rounded-lg border border-line px-3 text-xs font-bold">Add test report</button>
        </div>
      </> : <p role="status" className="mt-5 text-sm text-ink/55">Loading consented patient summary...</p>}
    </Modal>}
  </>
}

export function DoctorProfilePage() {
  const [saved, setSaved] = useState(false)
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof getDoctorProfile>> | null>(null)
  const [shareCode, setShareCode] = useState<{ code: string; expiresAt: number } | null>(null)
  const [now, setNow] = useState(0)
  const [shareError, setShareError] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const { hospitalMemberships, membershipError, refresh } = useAuth()

  useEffect(() => {
    let active = true
    getDoctorProfile()
      .then((doctor) => { if (active) setProfile(doctor) })
      .catch((cause) => { if (active) setShareError(cause instanceof Error ? cause.message : 'Could not load doctor profile.') })
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) return
    const data = new FormData(event.currentTarget)
    const updated = {
      ...profile,
      fullName: String(data.get('fullName')).trim(),
      phone: String(data.get('phone')).trim(),
      qualification: String(data.get('qualification')).trim(),
      experience: String(data.get('experience')),
      specialization: String(data.get('specialization')).trim(),
      availability: String(data.get('availability')),
      history: String(data.get('history')).trim(),
    }
    try {
      if (shareCode) await revokeShareToken(shareCode.code)
      await saveDoctorProfile(updated)
      setProfile(updated)
      setShareCode(null)
      setShareError('')
      setSaved(true)
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not save doctor profile.')
    }
  }
  const linkedHospitals = hospitalMemberships
  const shareExpired = Boolean(shareCode && now >= shareCode.expiresAt)
  const shareLink = shareCode ? `${window.location.origin}/share/doctor/${shareCode.code}` : ''

  async function copyShareCode() {
    if (!shareCode || shareExpired) return
    try {
      await navigator.clipboard.writeText(shareCode.code)
      setCopied('code')
      window.setTimeout(() => setCopied(null), 2000)
      setShareError('')
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not copy the doctor code.')
    }
  }

  async function copyShareLink() {
    if (!shareCode || shareExpired) return
    try {
      await navigator.clipboard.writeText(shareLink)
      setCopied('link')
      window.setTimeout(() => setCopied(null), 2000)
      setShareError('')
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not copy the doctor share link.')
    }
  }

  async function createShareCode() {
    try {
      const nextCode = await createShareToken('doctor')
      setShareCode({ code: nextCode.token, expiresAt: nextCode.expiresAt })
      setNow(Date.now())
      setShareError('')
      setCopied(null)
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not generate the doctor code.')
    }
  }

  async function revokeShareCode() {
    if (!shareCode) return
    try {
      await revokeShareToken(shareCode.code)
      setShareCode(null)
      setShareError('')
      setCopied(null)
    } catch (cause) {
      setShareError(cause instanceof Error ? cause.message : 'Could not revoke doctor share link.')
    }
  }

  if (!profile) return <>{shareError && <p role="alert" className="rounded-lg bg-error/5 p-3 text-sm text-error">{shareError}</p>}{!shareError && <p role="status" className="text-sm text-ink/55">Loading doctor profile...</p>}</>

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
        {shareCode && !shareExpired && <><label className="mt-4 block text-xs font-bold text-ink/55">Temporary doctor code<input readOnly value={shareCode.code} className="mt-2 h-11 w-full rounded-xl border border-line bg-surface px-3 font-mono text-xs" /></label><p className="mt-2 text-xs text-ink/50">Expires at {new Date(shareCode.expiresAt).toLocaleTimeString()} · code is valid for five minutes.</p><label className="mt-3 block text-xs font-bold text-ink/55">Share link<input readOnly value={shareLink} className="mt-2 h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs" /></label><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void copyShareCode()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-bold"><Copy size={15} />{copied === 'code' ? 'Code copied' : 'Copy code'}</button><button type="button" onClick={() => void copyShareLink()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-bold"><Copy size={15} />{copied === 'link' ? 'Link copied' : 'Copy link'}</button><button type="button" onClick={revokeShareCode} className="h-10 rounded-lg border border-error px-3 text-sm font-bold text-error">Revoke code</button></div></>}
        {shareExpired && <p role="status" className="mt-4 text-sm font-bold text-warning">This code has expired. Generate a new one to share your profile.</p>}
        {shareError && <p role="alert" className="mt-3 text-sm text-error">{shareError}</p>}
        <p className="mt-4 rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">Hospitals can scan the QR, enter the code, or paste the link in Staff Management → Doctors. The secure share expires after five minutes.</p>
        <button type="button" onClick={createShareCode} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><RefreshCw size={15} />{shareCode ? 'Generate new code' : 'Generate sharing code'}</button>
      </div>
      {shareCode && !shareExpired ? <div className="grid place-items-center rounded-lg border border-line p-4"><QRCodeSVG value={shareLink} size={148} /><p className="mt-3 inline-flex items-center gap-1 text-xs font-bold"><QrCode size={14} />Scan to link doctor to hospital</p></div> : <div className="grid min-h-44 min-w-44 place-items-center rounded-lg bg-surface text-ink/35"><QrCode size={40} /></div>}
    </section>
    {membershipError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">Could not load linked hospital details: {membershipError} <button type="button" onClick={() => void refresh()} className="ml-2 font-bold underline">Retry</button></p>}
    <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Linked hospitals</h2><div className="mt-4">{linkedHospitals.map((item) => <div key={item.hospitalId} className="flex items-center gap-3 border-t border-line py-4 first:border-0"><Building2 size={18} className="text-accent-dark" /><div className="flex-1"><p className="text-sm font-bold">{item.hospitalName}</p><p className="mt-1 text-xs text-ink/45">{item.staffRole}</p></div><span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span></div>)}</div></section>
  </>
}
