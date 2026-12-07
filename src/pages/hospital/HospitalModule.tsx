import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  Activity, Bell, Building2, CalendarDays, CheckCircle2, ChevronRight,
  Menu, Search, ShieldCheck, Upload, Users, UserRound, X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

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
  const location = useLocation()
  const { hospitalMemberships, activeHospitalId, setActiveHospitalId, signOut } = useAuth()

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
            <Link to="/hospital/profile" className="grid h-10 w-10 place-items-center rounded-lg border border-line" aria-label="Hospital notifications"><Bell size={18} /></Link>
            <button type="button" onClick={() => void signOut()} className="h-10 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white">Sign out</button>
          </div>
        </header>
        <main className="p-5 lg:p-8">{children}</main>
      </div>
    </div>
  )
}

export function HospitalDashboardPage() {
  const { activeHospitalId, hospitalMemberships } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]

  const stats = [
    ['18', 'Patient entries today'],
    ['42', 'Currently admitted'],
    ['7', 'Discharged today'],
    ['24', "Today's appointments"],
    ['9', 'Available doctors'],
    ['36', 'Available beds'],
  ]
  return (
    <>
      <div><h1 className="text-2xl font-extrabold">Hospital dashboard</h1><p className="mt-1 text-sm text-ink/55">{membership?.hospitalName ?? 'City General Hospital'} <span className="ml-2 rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Verified</span></p></div>
          <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {stats.map(([value, label]) => <div key={label} className="rounded-xl border border-line bg-white p-4"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-xs font-bold leading-5 text-ink/55">{label}</p></div>)}
          </section>
          <section className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Department capacity</h2><div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Department</th><th>Total</th><th>Occupied</th><th>Available</th></tr></thead><tbody>{[['General Ward', '50', '38', '12'], ['Cardiology', '20', '13', '7'], ['Emergency', '30', '21', '9'], ['ICU', '12', '10', '2']].map((row) => <tr key={row[0]} className="border-b border-line last:border-0"><td className="py-3 font-bold">{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td className="font-bold text-success">{row[3]}</td></tr>)}</tbody></table></div></div>
            <div className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Recent activity</h2><div className="mt-4 space-y-3">{[['New admission', 'Anika Sharma · General Ward', '10 min'], ['Appointment booked', 'Rahul Verma · Cardiology', '24 min'], ['Patient discharged', 'Meera Patel · Ward 12', '1 hr']].map(([title, detail, time]) => <div key={title} className="flex items-start gap-3 border-t border-line pt-3 first:border-0"><span className="mt-1 h-2 w-2 rounded-full bg-accent" /><div className="flex-1"><p className="text-sm font-bold">{title}</p><p className="mt-1 text-xs text-ink/45">{detail}</p></div><p className="text-xs text-ink/45">{time}</p></div>)}</div></div>
          </section>
          <section className="mt-5 rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Upcoming appointments</h2><Link to="/hospital/appointments" className="text-xs font-bold text-accent-dark">View all</Link></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="py-3">Patient</th><th>Department</th><th>Doctor</th><th>Time</th><th>Status</th></tr></thead><tbody>{[['Anika Sharma', 'Cardiology', 'Dr. Sarah Johnson', '10:30 AM', 'Pending'], ['Rahul Verma', 'Neurology', 'Dr. Amit Rao', '11:15 AM', 'Accepted'], ['Meera Patel', 'General', 'Dr. Neha Singh', '02:00 PM', 'Pending']].map((row) => <tr key={row[0]} className="border-b border-line last:border-0"><td className="py-3 font-bold">{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td>{row[3]}</td><td><span className="rounded-full bg-warning/10 px-2 py-1 text-xs font-bold text-warning">{row[4]}</span></td></tr>)}</tbody></table></div></section>
          <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">Hospital notifications</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{['3 new appointment requests', '2 patient access requests', '1 doctor linking request', 'Sharing expiry in 24 hours'].map((text) => <div key={text} className="flex items-center gap-3 rounded-lg border border-line p-3"><Bell size={16} className="text-accent-dark" /><p className="text-sm font-bold">{text}</p></div>)}</div></section>
    </>
  )
}

export function HospitalPatientsPage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [selected, setSelected] = useState<string | null>(null)
  const filters = ['All', 'Today', 'Tomorrow', 'Yesterday', 'Admitted', 'Discharged', 'Shared but Never Visited']
  const patients = [
    { name: 'Anika Sharma', id: 'MF-4821', status: 'Admitted', summary: 'Hypertension · O+', room: 'Ward 4 / Room 12', updated: '10 min ago' },
    { name: 'Rahul Verma', id: 'MF-3918', status: 'Today', summary: 'Cardiac consultation', room: 'Outpatient', updated: '24 min ago' },
    { name: 'Meera Patel', id: 'MF-7352', status: 'Discharged', summary: 'Post-surgery follow-up', room: 'Discharged', updated: '1 hr ago' },
  ]
  const visible = patients.filter((patient) => `${patient.name} ${patient.id}`.toLowerCase().includes(search.toLowerCase()))
  return (
    <>
      <div><h1 className="text-2xl font-extrabold">Patient directory</h1><p className="mt-1 text-sm text-ink/55">Only patients with a hospital relationship or active permission are shown.</p></div>
      <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search by name, MediFile code or patient ID" /></label>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">{filters.map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${filter === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
      {visible.length === 0 ? <div className="mt-5"><EmptyState title="No matching patients" detail="Try another name or MediFile code." /></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">{visible.map((patient) => <article key={patient.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{patient.name.split(' ').map((part) => part[0]).join('')}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{patient.name}</h2><p className="mt-1 text-xs text-ink/45">{patient.id}</p></div><span className="shrink-0 rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{patient.status}</span></div><p className="mt-3 text-sm text-ink/55">{patient.summary}</p><div className="mt-4 flex items-center justify-between border-t border-line pt-3"><p className="text-xs font-bold text-ink/55">{patient.room}</p><button type="button" onClick={() => setSelected(patient.name)} className="text-xs font-extrabold text-accent-dark">Open profile</button></div></div></div></article>)}</div>}
      {selected && <Modal title={selected} onClose={() => setSelected(null)}><div className="grid gap-4 sm:grid-cols-2">{[['Personal information', 'Name, DOB, gender and contact'], ['Medical summary', 'Conditions, allergies and medications'], ['Visit history', '3 hospital visits'], ['Medical reports', '12 authorized reports']].map(([title, detail]) => <div key={title} className="rounded-xl border border-line p-4"><p className="text-sm font-extrabold">{title}</p><p className="mt-2 text-xs leading-5 text-ink/55">{detail}</p></div>)}</div></Modal>}
    </>
  )
}

export function HospitalAppointmentsPage() {
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const filters = ['All', 'Today', 'Upcoming', 'Pending', 'Accepted', 'Completed', 'Cancelled']
  const appointments = [
    { patient: 'Anika Sharma', concern: 'Chest pain follow-up', department: 'Cardiology', doctor: 'Dr. Sarah Johnson', date: 'Today', time: '10:30 AM', status: 'Pending' },
    { patient: 'Rahul Verma', concern: 'Migraine evaluation', department: 'Neurology', doctor: 'Dr. Amit Rao', date: 'Today', time: '11:15 AM', status: 'Accepted' },
    { patient: 'Meera Patel', concern: 'Post-surgery check', department: 'Orthopedics', doctor: 'Unassigned', date: 'Tomorrow', time: '02:00 PM', status: 'Pending' },
  ]
  const visible = filter === 'All' ? appointments : appointments.filter((item) => item.status === filter || item.date === filter)
  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaved(true)
    setOpen(false)
  }
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Appointments</h1><p className="mt-1 text-sm text-ink/55">Manage hospital consultations and assignment.</p></div><button type="button" onClick={() => setOpen(true)} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">New appointment</button></div>
      {saved && <p className="mt-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Appointment added to the frontend preview.</p>}
      <div className="mt-7 flex gap-2 overflow-x-auto pb-2">{filters.map((item) => <button type="button" key={item} onClick={() => setFilter(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${filter === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
      {visible.length === 0 ? <div className="mt-5"><EmptyState title={`No ${filter.toLowerCase()} appointments`} detail="Try another appointment category." /></div> : <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-ink/45"><th className="px-5 py-4">Patient</th><th>Concern</th><th>Department</th><th>Doctor</th><th>Date & time</th><th>Status</th></tr></thead><tbody>{visible.map((item) => <tr key={`${item.patient}-${item.time}`} className="border-b border-line last:border-0"><td className="px-5 py-4 font-bold">{item.patient}</td><td>{item.concern}</td><td>{item.department}</td><td>{item.doctor}</td><td>{item.date}<br /><span className="text-xs text-ink/45">{item.time}</span></td><td><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{item.status}</span></td></tr>)}</tbody></table></div></div>}
      {open && <Modal title="New appointment" onClose={() => setOpen(false)}><form onSubmit={save} className="grid gap-4 sm:grid-cols-2"><Field label="Patient" name="patient"><input required name="patient" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Department" name="department"><select name="department" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>General</option><option>Cardiology</option><option>Neurology</option><option>Orthopedics</option></select></Field><Field label="Preferred doctor" name="doctor" required={false}><input name="doctor" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Priority" name="priority"><select name="priority" className="h-11 w-full rounded-xl border border-line px-3 text-sm"><option>Normal</option><option>Priority</option><option>Emergency</option></select></Field><Field label="Date" name="date" type="date"><input required type="date" name="date" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Time" name="time" type="time"><input required type="time" name="time" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field><Field label="Reason" name="reason" required={false}><input name="reason" className="h-11 w-full rounded-xl border border-line px-3 text-sm sm:col-span-2" /></Field><label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" className="mt-2 h-24 w-full rounded-xl border border-line px-3 py-3 text-sm" /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Create appointment</button></form></Modal>}
    </>
  )
}

export function HospitalStaffPage() {
  const [tab, setTab] = useState('Doctors')
  const staff = [
    { id: '1', name: 'Dr. Sarah Johnson', role: 'doctor', detail: 'MBBS · Cardiologist · 12 years', status: true },
    { id: '2', name: 'Dr. Amit Rao', role: 'doctor', detail: 'MBBS · Neurologist · 9 years', status: true },
    { id: '3', name: 'Priya Iyer', role: 'nurse', detail: 'BSc Nursing · ICU · 6 years', status: true },
    { id: '4', name: 'Karan Shah', role: 'paramedical', detail: 'Radiography · X-Ray · 5 years', status: true },
  ]
  const tabs = ['Doctors', 'Nurses', 'Paramedical Staff', 'Departments', 'Link requests']
  const visible = staff.filter((item) => tab === 'Doctors' ? item.role === 'doctor' : tab === 'Nurses' ? item.role === 'nurse' : tab === 'Paramedical Staff' ? item.role === 'paramedical' : false)
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Staff management</h1><p className="mt-1 text-sm text-ink/55">Manage individual staff accounts and departments.</p></div>{tab !== 'Departments' && tab !== 'Link requests' && <button type="button" className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Invite staff</button>}</div>
      <div className="mt-7 flex gap-2 overflow-x-auto border-b border-line">{tabs.map((item) => <button type="button" key={item} onClick={() => setTab(item)} className={`shrink-0 border-b-2 px-3 pb-3 text-sm font-bold ${tab === item ? 'border-accent-dark text-accent-dark' : 'border-transparent text-ink/50'}`}>{item}</button>)}</div>
      {tab === 'Departments' ? <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{['General Ward', 'Cardiology', 'Neurology', 'Emergency', 'ICU', 'Radiology'].map((department) => <article key={department} className="rounded-xl border border-line bg-white p-5"><Building2 size={20} className="text-accent-dark" /><h2 className="mt-4 font-extrabold">{department}</h2><p className="mt-1 text-sm text-ink/55">Department capacity and assigned staff</p><button type="button" className="mt-4 text-xs font-bold text-accent-dark">Manage department</button></article>)}</div> : tab === 'Link requests' ? <div className="mt-5 grid gap-4">{[{ name: 'Dr. Neha Singh', qualification: 'MBBS · Gynecologist', action: 'Doctor requested a link' }, { name: 'City Diagnostic Centre', qualification: 'Hospital invitation', action: 'Pending doctor response' }].map((request) => <article key={request.name} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center"><div className="grid h-11 w-11 place-items-center rounded-full bg-accent-dark text-xs font-bold text-white">{request.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}</div><div className="flex-1"><h2 className="font-extrabold">{request.name}</h2><p className="mt-1 text-sm text-ink/55">{request.qualification}</p></div><p className="text-xs text-ink/45">{request.action}</p><button type="button" className="h-9 rounded-lg border border-line px-3 text-xs font-bold">Review</button></article>)}</div> : visible.length === 0 ? <div className="mt-5"><EmptyState title={`No ${tab.toLowerCase()} found`} detail="Add staff to populate this section." /></div> : <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="grid h-12 w-12 place-items-center rounded-full bg-accent-dark text-sm font-extrabold text-white">{item.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}</div><h2 className="mt-4 font-extrabold">{item.name}</h2><p className="mt-1 text-sm text-ink/55">{item.detail}</p><div className="mt-4 flex items-center justify-between"><span className="rounded-full bg-success/10 px-2 py-1 text-xs font-bold text-success">Active</span><button type="button" className="inline-flex items-center gap-1 text-xs font-bold text-accent-dark">View <ChevronRight size={14} /></button></div></article>)}</div>}
    </>
  )
}

export function HospitalProfilePage() {
  const { hospitalMemberships, activeHospitalId } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]
  const hospital = {
    name: membership?.hospitalName ?? 'City General Hospital',
    registration_number: 'CGH-REG-2026-018',
    address: '24 Central Avenue, Mumbai',
    phone: '+91 98765 43210',
    email: 'admin@citygeneral.example',
    status: 'verified',
  }
  const [saved, setSaved] = useState(false)

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
            {saved && <p className="mb-5 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">Profile saved locally. Database update will use the hospital profile migration.</p>}
            <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
              <Field label="Hospital name" name="name"><input name="name" required defaultValue={hospital.name} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Registration number" name="registration_number" required={false}><input name="registration_number" readOnly defaultValue={hospital.registration_number} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm" /></Field>
              <Field label="Address" name="address" required={false}><input name="address" defaultValue={hospital.address ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Phone" name="phone" required={false}><input name="phone" type="tel" defaultValue={hospital.phone ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Email" name="email" required={false}><input name="email" type="email" defaultValue={hospital.email ?? ''} className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <Field label="Hospital website" name="website" required={false}><input name="website" type="url" placeholder="https://" className="h-11 w-full rounded-xl border border-line px-3 text-sm" /></Field>
              <label className="text-sm font-bold sm:col-span-2">Verification documents<span className="mt-2 flex h-28 cursor-pointer items-center justify-center rounded-xl border border-dashed border-line text-center text-ink/55"><span><Upload className="mx-auto" size={20} /><span className="mt-2 block text-xs">Choose private verification documents</span></span><input type="file" multiple className="sr-only" /></span></label>
              <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save hospital profile</button>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
