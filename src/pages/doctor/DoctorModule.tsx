import { useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, Building2, CalendarDays, CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, Menu, Search, Stethoscope, UserRound, Users, X } from 'lucide-react'
import { signInWithPassword, signUpWithPassword } from '@/services/authService'
import { useAuth } from '@/contexts/AuthContext'

function Field({ label, name, type = 'text', required = true, children }: { label: string; name: string; type?: string; required?: boolean; children?: ReactNode }) {
  return <label className="block text-sm font-bold">{label}{children ? <span className="mt-2 block">{children}</span> : <input required={required} type={type} name={name} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm font-normal outline-none focus:border-accent" />}</label>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><div className="mt-5">{children}</div></section></div>
}

export function DoctorAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      if (isRegister) {
        await signUpWithPassword({ name: String(form.get('fullName')), email: String(form.get('email')), password: String(form.get('password')) })
        await signInWithPassword(String(form.get('email')), String(form.get('password')))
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
  const { signOut } = useAuth()
  const navigation = [{ label: 'Dashboard', path: '/doctor', icon: CalendarDays }, { label: 'My Patients', path: '/doctor/patients', icon: Users }, { label: 'Profile', path: '/doctor/profile', icon: UserRound }]
  return <div className="min-h-screen bg-[#FAFAFB] text-ink"><aside className="fixed inset-y-0 left-0 z-50 hidden w-64 border-r border-line bg-white md:block"><div className="flex h-24 items-center border-b border-line px-6"><Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-dark text-white"><Stethoscope size={19} /></span><div><p className="text-lg font-extrabold">MediFile</p><p className="mt-0.5 text-xs text-ink/45">Doctor Portal</p></div></Link></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65 hover:bg-surface'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside>
    {menuOpen && <><button type="button" className="fixed inset-0 z-[60] bg-ink/30 md:hidden" onClick={() => setMenuOpen(false)} /><aside className="fixed inset-y-0 left-0 z-[70] w-[280px] bg-white shadow-subtle md:hidden"><div className="flex h-20 items-center justify-between border-b border-line px-5"><Link to="/" className="flex items-center gap-2"><Stethoscope size={21} className="text-accent-dark" /><span className="font-extrabold">MediFile Doctor</span></Link><button type="button" onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={18} /></button></div><nav className="p-3">{navigation.map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === '/doctor'} onClick={() => setMenuOpen(false)} className={({ isActive }) => `mb-1 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold ${isActive ? 'bg-[#07091A] text-white' : 'text-ink/65'}`}><Icon size={17} />{label}</NavLink>)}</nav></aside></>}
    <div className="md:pl-64"><header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-line bg-white px-5 lg:px-8"><button type="button" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-line md:hidden"><Menu size={19} /></button><p className="hidden text-sm font-bold text-ink/55 sm:block">Doctor Portal</p><div className="flex items-center gap-2"><button type="button" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line"><Bell size={18} /></button><button type="button" onClick={() => void signOut()} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button></div></header><main className="p-5 lg:p-8">{children}</main></div></div>
}

export function DoctorDashboardPage() {
  const [hospitalFilter, setHospitalFilter] = useState('All linked hospitals')
  const { hospitalMemberships } = useAuth()
  const stats = [['6', "Today's appointments"], ['2', 'Pending'], ['3', 'Accepted'], ['1', 'Completed'], ['18', 'Assigned patients'], ['4', 'Surgeries']]
  const appointments = [
    { patient: 'Anika Sharma', concern: 'Chest pain follow-up', time: '10:30 AM', department: 'Cardiology', status: 'Pending' },
    { patient: 'Rahul Verma', concern: 'Migraine evaluation', time: '11:15 AM', department: 'Neurology', status: 'Accepted' },
    { patient: 'Meera Patel', concern: 'Post-surgery check', time: '02:00 PM', department: 'Orthopedics', status: 'Accepted' },
  ]
  return <><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Doctor dashboard</h1><p className="mt-1 text-sm text-ink/55">Today’s consent-approved hospital workflow.</p></div><select value={hospitalFilter} onChange={(event) => setHospitalFilter(event.target.value)} className="h-11 rounded-xl border border-line bg-white px-3 text-sm"><option>All linked hospitals</option>{hospitalMemberships.length ? hospitalMemberships.map((item) => <option key={item.hospitalId}>{item.hospitalName}</option>) : <><option>City General Hospital</option><option>Metro Care Hospital</option></>}</select></div><section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{stats.map(([value, label]) => <div key={label} className="rounded-xl border border-line bg-white p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold text-ink/55">{label}</p></div>)}</section><section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Today’s appointments</h2><div className="mt-5 grid gap-3">{appointments.map((item) => <article key={item.patient} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center"><div><p className="text-sm font-extrabold">{item.patient}</p><p className="mt-1 text-xs text-ink/45">{item.concern}</p></div><div><p className="text-sm font-bold">{item.time}</p><p className="mt-1 text-xs text-ink/45">{item.department}</p></div><div className="flex gap-2">{item.status === 'Pending' ? <><button type="button" className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Accept</button><button type="button" className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Reject</button></> : <button type="button" className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Mark complete</button>}</div></article>)}</div></section></>
}

export function DoctorPatientsPage() {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const patients = [
    { name: 'Anika Sharma', id: 'MF-4821', summary: 'Hypertension · Chest pain follow-up', appointment: 'Today, 10:30 AM', status: 'Admitted' },
    { name: 'Rahul Verma', id: 'MF-3918', summary: 'Migraine · Neurology review', appointment: 'Today, 11:15 AM', status: 'Outpatient' },
    { name: 'Meera Patel', id: 'MF-7352', summary: 'Post-operative recovery', appointment: 'Today, 02:00 PM', status: 'Discharged' },
  ]
  const visible = patients.filter((patient) => `${patient.name} ${patient.id}`.toLowerCase().includes(search.toLowerCase()))
  return <><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">My patients</h1><p className="mt-1 text-sm text-ink/55">Only patients assigned through an approved hospital workflow.</p></div><button type="button" onClick={() => setOpen(true)} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Add consultation record</button></div><label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm" placeholder="Search assigned patients" /></label>{visible.length === 0 ? <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No assigned patients found</p></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">{patient.id}</p></div><span className="rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{patient.status}</span></div><p className="mt-3 text-sm text-ink/55">{patient.summary}</p><p className="mt-3 text-xs font-bold text-accent-dark">{patient.appointment}</p></div></div></article>)}</div>}{open && <Modal title="Add consultation record" onClose={() => setOpen(false)}><form onSubmit={(event) => { event.preventDefault(); setOpen(false) }} className="grid gap-4"><label className="text-sm font-bold">Patient<select required className="mt-2 h-11 w-full rounded-xl border border-line px-3"><option>Anika Sharma</option><option>Rahul Verma</option><option>Meera Patel</option></select></label><label className="text-sm font-bold">Diagnosis<input required className="mt-2 h-11 w-full rounded-xl border border-line px-3" /></label><label className="text-sm font-bold">Consultation notes<textarea required className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3" /></label><label className="text-sm font-bold">Prescriptions and tests<textarea className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3" /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save record</button></form></Modal>}</>
}

export function DoctorProfilePage() {
  const [saved, setSaved] = useState(false)
  const { hospitalMemberships } = useAuth()
  function save(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); setSaved(true) }
  const linkedHospitals = hospitalMemberships.length ? hospitalMemberships : [
    { hospitalId: 'demo-1', hospitalName: 'City General Hospital', staffRole: 'doctor' },
    { hospitalId: 'demo-2', hospitalName: 'Metro Care Hospital', staffRole: 'doctor' },
  ]
  return <><div><h1 className="text-2xl font-extrabold">Doctor profile</h1><p className="mt-1 text-sm text-ink/55">Professional details and linked hospitals.</p></div>{saved && <p className="mt-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Profile changes saved for this frontend preview.</p>}<div className="mt-7 grid gap-5 lg:grid-cols-[260px_1fr]"><aside className="rounded-xl border border-line bg-white p-6 text-center"><div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-accent-dark text-2xl font-extrabold text-white">SJ</div><p className="mt-4 font-extrabold">Dr. Sarah Johnson</p><p className="mt-1 text-xs text-ink/45">Cardiology · Available</p></aside><form onSubmit={save} className="rounded-xl border border-line bg-white p-5 sm:p-7"><div className="grid gap-5 sm:grid-cols-2"><Field label="Full name" name="fullName"><input name="fullName" required defaultValue="Dr. Sarah Johnson" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Phone" name="phone" required={false}><input name="phone" type="tel" defaultValue="+91 98765 43210" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Qualification" name="qualification"><input name="qualification" defaultValue="MBBS, MD Cardiology" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Experience (years)" name="experience"><input name="experience" type="number" min="0" defaultValue="12" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Medical registration number" name="registrationNumber" required={false}><input name="registrationNumber" readOnly defaultValue="MCI-REG-45821" className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm" /></Field><Field label="Specialization" name="specialization"><input name="specialization" defaultValue="Cardiology" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Availability" name="availability"><select name="availability" defaultValue="Available" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Available</option><option>Busy</option><option>Offline</option></select></Field></div><label className="mt-5 block text-sm font-bold">Professional history<textarea name="history" defaultValue="Consultant cardiologist with experience in interventional cardiology and preventive heart care." className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3 text-sm" /></label><button type="submit" className="mt-5 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Save profile</button></form></div><section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Linked hospitals</h2><div className="mt-4">{linkedHospitals.map((item) => <div key={item.hospitalId} className="flex items-center gap-3 border-t border-line py-4 first:border-0"><Building2 size={18} className="text-accent-dark" /><div className="flex-1"><p className="text-sm font-bold">{item.hospitalName}</p><p className="mt-1 text-xs text-ink/45">{item.staffRole}</p></div><span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span></div>)}</div></section></>
}
