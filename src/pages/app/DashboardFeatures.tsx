import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Activity, CalendarDays, Check, Download, Eye, FileText, HeartPulse, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react'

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

function Modal({ title, onClose, children }: { title: string, onClose: () => void, children: ReactNode }) {
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section role="dialog" aria-modal="true" aria-labelledby="modal-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6">
      <div className="flex items-center justify-between"><h2 id="modal-title" className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Close dialog"><X size={18} /></button></div>
      <div className="mt-5">{children}</div>
    </section>
  </div>
}

const field = 'mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-accent'

export function RecordsManager() {
  const [records, setRecords] = useStoredState('medifile-records', [
    { id: '1', date: '2026-04-08', type: 'Lab Results', description: 'Complete Blood Count (CBC)', doctor: 'Dr. Sarah Johnson', status: 'Reviewed' },
    { id: '2', date: '2026-03-22', type: 'Consultation', description: 'Annual Physical Examination', doctor: 'Dr. Michael Chen', status: 'Completed' },
    { id: '3', date: '2026-03-15', type: 'Prescription', description: 'Lisinopril 10mg', doctor: 'Dr. Sarah Johnson', status: 'Active' },
  ])
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof records)[number] | null>(null)
  const visible = records.filter((record) => `${record.description} ${record.doctor} ${record.type}`.toLowerCase().includes(search.toLowerCase()))
  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setRecords([...records, { id: String(Date.now()), date: String(data.get('date')), type: String(data.get('type')), description: String(data.get('description')), doctor: String(data.get('doctor')), status: 'Reviewed' }])
    setOpen(false)
  }
  return <>
    <PageHeader title="Medical Records" subtitle="View, add and manage your medical records." action="Add record" onAdd={() => setOpen(true)} />
    <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><span className="sr-only">Search records</span><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search records..." /></label>
    <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-line text-xs text-ink/55"><th className="px-5 py-4">Date</th><th className="px-5 py-4">Type</th><th className="px-5 py-4">Description</th><th className="px-5 py-4">Doctor</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Actions</th></tr></thead><tbody>{visible.map((record) => <tr key={record.id} className="border-b border-line last:border-0"><td className="px-5 py-4 text-sm">{record.date}</td><td className="px-5 py-4"><span className="rounded-md bg-[#EEF4FF] px-2 py-1 text-xs font-bold text-[#3973C6]">{record.type}</span></td><td className="px-5 py-4 text-sm font-semibold">{record.description}</td><td className="px-5 py-4 text-sm text-ink/65">{record.doctor}</td><td className="px-5 py-4"><span className="rounded-md bg-surface px-2 py-1 text-xs font-bold text-ink/55">{record.status}</span></td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => setSelected(record)} aria-label={`View ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><Eye size={15} /></button><button type="button" onClick={() => setRecords(records.filter((row) => row.id !== record.id))} aria-label={`Delete ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg text-error hover:bg-error/10"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div></div>
    {open && <Modal title="Add medical record" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Date<input required type="date" name="date" className={field} /></label><label className="text-sm font-bold">Type<select name="type" className={field}><option>Lab Results</option><option>Consultation</option><option>Prescription</option><option>X-Ray</option><option>Other</option></select></label><label className="text-sm font-bold sm:col-span-2">Description<input required name="description" className={field} /></label><label className="text-sm font-bold sm:col-span-2">Doctor or provider<input required name="doctor" className={field} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save record</button></form></Modal>}
    {selected && <Modal title={selected.description} onClose={() => setSelected(null)}><div className="grid gap-3 text-sm"><p><b>Date:</b> {selected.date}</p><p><b>Type:</b> {selected.type}</p><p><b>Doctor:</b> {selected.doctor}</p><p><b>Status:</b> {selected.status}</p><button type="button" className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-bold"><Download size={16} /> Download record</button></div></Modal>}
  </>
}

export function DashboardOverview() {
  return <>
    <div><h1 className="text-2xl font-extrabold">Good morning, Anika</h1><p className="mt-1 text-sm text-ink/55">Here is a summary of your health account.</p></div>
    <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {[['12', 'Medical records', '/app/records'], ['4', 'Access requests', '/app/shared-access'], ['3', 'Family profiles', '/app/profile'], ['2', 'Upcoming visits', '/app/appointments'], ['1', 'Recent symptoms', '/app/symptoms']].map(([value, label, path]) => <Link key={label} to={path} className="rounded-xl border border-line bg-white p-5 transition hover:border-accent"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-sm font-bold">{label}</p></Link>)}
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_.6fr]">
      <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Recent activity</h2><Link to="/app/notifications" className="text-xs font-bold text-accent-dark">View all</Link></div>{[['Complete Blood Count', 'Lab report added', 'Today'], ['City General Hospital', 'Access request received', 'Yesterday'], ['Annual physical', 'Consultation completed', 'Mar 22']].map(([name, detail, date]) => <div key={name} className="mt-4 flex items-center gap-3 border-t border-line pt-4"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><FileText size={16} /></span><div className="flex-1"><p className="text-sm font-bold">{name}</p><p className="mt-1 text-xs text-ink/45">{detail}</p></div><p className="text-xs text-ink/45">{date}</p></div>)}</div>
      <Link to="/app/card" className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">MediFile card</h2><div className="mt-5 rounded-xl bg-accent-dark p-5 text-white"><QrCodeMini /><p className="mt-8 text-sm font-bold">Anika Sharma</p><p className="mt-1 text-xs text-white/60">MF-ANIKA-2026-4821</p></div></Link>
    </div>
  </>
}

function QrCodeMini() { return <QRCodeSVG value="https://medifile.app/share/MF-ANIKA-2026-4821" size={62} fgColor="#FFFFFF" bgColor="#5B1343" /> }

export function ProfilePage() {
  const [profile, setProfile] = useStoredState('medifile-profile', { name: 'Anika Sharma', dob: '1998-08-14', age: '28', height: '165', weight: '58', phone: '+91 98765 43210', email: 'anika@example.com', bloodGroup: 'O+' })
  const [saved, setSaved] = useState(false)
  function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setProfile(Object.fromEntries(data) as typeof profile); setSaved(true); window.setTimeout(() => setSaved(false), 2500) }
  return <><div><h1 className="text-2xl font-extrabold">Profile</h1><p className="mt-1 text-sm text-ink/55">Manage your personal and health details.</p></div>
    <form onSubmit={submit} className="mt-7 grid gap-5 lg:grid-cols-[260px_1fr]"><aside className="rounded-xl border border-line bg-white p-6 text-center"><div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-accent-dark text-2xl font-extrabold text-white">AS</div><p className="mt-4 font-extrabold">{profile.name}</p><p className="mt-1 text-xs text-ink/45">@anika.sharma</p><button type="button" className="mt-5 h-10 w-full rounded-xl border border-line text-sm font-bold">Change photo</button></aside>
      <div className="rounded-xl border border-line bg-white p-5 sm:p-7"><div className="flex items-center justify-between"><h2 className="font-extrabold">Personal information</h2>{saved && <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><Check size={14} /> Saved</span>}</div><div className="mt-5 grid gap-5 sm:grid-cols-2"><label className="text-sm font-bold">Full name<input name="name" required defaultValue={profile.name} className={field} /></label><label className="text-sm font-bold">Date of birth<input name="dob" type="date" defaultValue={profile.dob} className={field} /></label><label className="text-sm font-bold">Age<input name="age" type="number" min="0" defaultValue={profile.age} className={field} /></label><label className="text-sm font-bold">Blood group<select name="bloodGroup" defaultValue={profile.bloodGroup} className={field}><option>O+</option><option>O-</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option></select></label><label className="text-sm font-bold">Height (cm)<input name="height" type="number" min="30" defaultValue={profile.height} className={field} /></label><label className="text-sm font-bold">Weight (kg)<input name="weight" type="number" min="1" step="0.1" defaultValue={profile.weight} className={field} /></label><label className="text-sm font-bold">Phone<input name="phone" type="tel" defaultValue={profile.phone} className={field} /></label><label className="text-sm font-bold">Email<input name="email" type="email" defaultValue={profile.email} className={field} /></label></div><button type="submit" className="mt-6 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Save profile</button></div>
    </form></>
}

export function MediFileCardPage() {
  const [copied, setCopied] = useState(false)
  const shareCode = 'MF-ANIKA-2026-4821'
  async function copy() { await navigator.clipboard?.writeText(shareCode); setCopied(true); window.setTimeout(() => setCopied(false), 2000) }
  return <><div><h1 className="text-2xl font-extrabold">MediFile Card</h1><p className="mt-1 text-sm text-ink/55">Share your identity securely with approved hospitals.</p></div><div className="mt-7 grid gap-5 lg:grid-cols-[420px_1fr]"><div className="rounded-2xl bg-accent-dark p-7 text-white"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-extrabold"><HeartPulse size={20} /> MediFile</span><span className="rounded-md border border-white/20 px-2 py-1 text-[10px] font-bold">PATIENT</span></div><div className="mt-8 flex items-end justify-between"><div><p className="text-xl font-extrabold">Anika Sharma</p><p className="mt-2 text-sm text-white/65">@anika.sharma</p></div><QRCodeSVG value={`https://medifile.app/share/${shareCode}`} size={118} fgColor="#00050D" bgColor="#FFFFFF" /></div></div><div className="rounded-xl border border-line bg-white p-6"><p className="text-xs font-extrabold uppercase text-ink/45">Unique share code</p><p className="mt-3 text-2xl font-extrabold tracking-wider">{shareCode}</p><p className="mt-3 text-sm leading-6 text-ink/55">Hospitals use this code or QR to request access. The request is not access by itself.</p><div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={copy} className="h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">{copied ? 'Code copied' : 'Copy code'}</button><button type="button" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-bold"><Download size={16} /> Download card</button></div></div></div></>
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useStoredState('medifile-notifications', [
    { id: 1, title: 'Access request received', detail: 'City General Hospital requested your lab records.', time: '12 min ago', unread: true },
    { id: 2, title: 'Record reviewed', detail: 'Dr. Sarah Johnson marked CBC as reviewed.', time: 'Yesterday', unread: true },
    { id: 3, title: 'Medication reminder', detail: 'Take Lisinopril 10mg at 8:00 AM.', time: 'Yesterday', unread: false },
  ])
  return <><div className="flex items-center justify-between"><div><h1 className="text-2xl font-extrabold">Notifications</h1><p className="mt-1 text-sm text-ink/55">Access requests, reminders and account updates.</p></div><button type="button" onClick={() => setNotifications(notifications.map((item) => ({ ...item, unread: false })))} className="text-sm font-bold text-accent-dark">Mark all read</button></div><div className="mt-7 overflow-hidden rounded-xl border border-line bg-white">{notifications.map((item) => <button type="button" key={item.id} onClick={() => setNotifications(notifications.map((row) => row.id === item.id ? { ...row, unread: false } : row))} className="flex w-full items-start gap-4 border-b border-line p-5 text-left last:border-0 hover:bg-[#FCFCFD]"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.unread ? 'bg-accent' : 'bg-line'}`} /><div className="flex-1"><p className="text-sm font-extrabold">{item.title}</p><p className="mt-1 text-sm text-ink/55">{item.detail}</p></div><p className="text-xs text-ink/45">{item.time}</p></button>)}</div></>
}

export function AppointmentsPage() {
  const [items, setItems] = useStoredState('medifile-appointments', [{ id: 1, title: 'General consultation', doctor: 'Dr. Sarah Johnson', date: '2026-12-14', time: '10:30' }])
  const [open, setOpen] = useState(false)
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), title: String(data.get('title')), doctor: String(data.get('doctor')), date: String(data.get('date')), time: String(data.get('time')) }]); setOpen(false) }
  return <><PageHeader title="Appointments" subtitle="Schedule and manage upcoming medical visits." action="Add appointment" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4 sm:grid-cols-2">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><CalendarDays size={19} /></span><h2 className="mt-5 font-extrabold">{item.title}</h2><p className="mt-2 text-sm text-ink/55">{item.doctor}</p><p className="mt-4 text-xs font-bold">{item.date} · {item.time}</p><button type="button" onClick={() => setItems(items.filter((row) => row.id !== item.id))} className="mt-5 text-xs font-bold text-error">Cancel appointment</button></article>)}</div>{open && <Modal title="Add appointment" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Purpose<input required name="title" className={field} /></label><label className="text-sm font-bold sm:col-span-2">Doctor or hospital<input required name="doctor" className={field} /></label><label className="text-sm font-bold">Date<input required type="date" name="date" className={field} /></label><label className="text-sm font-bold">Time<input required type="time" name="time" className={field} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save appointment</button></form></Modal>}</>
}

function PageHeader({ title, subtitle, action, onAdd }: { title: string, subtitle: string, action: string, onAdd: () => void }) { return <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">{title}</h1><p className="mt-1 text-sm text-ink/55">{subtitle}</p></div><button type="button" onClick={onAdd} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> {action}</button></div> }

export function MedicationsPage() {
  const [items, setItems] = useStoredState('medifile-medications', [{ id: 1, name: 'Lisinopril', dosage: '10mg', quantity: '1 tablet', times: '08:00', frequency: 'Every day', active: true }])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), name: String(data.get('name')), dosage: String(data.get('dosage')), quantity: String(data.get('quantity')), times: String(data.get('times')), frequency: String(data.get('frequency')), active: true }]); setOpen(false) }
  return <><PageHeader title="Medications" subtitle="Add pills, schedules and daily quantities." action="Add medication" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><Activity size={19} /></span><button type="button" onClick={() => setSelected(item)} className="text-xs font-bold text-accent-dark">Open</button></div><h2 className="mt-5 font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">{item.dosage} · {item.quantity}</p><div className="mt-4 flex items-center justify-between border-t border-line pt-4"><p className="text-xs font-bold">{item.times}</p><button type="button" onClick={() => setItems(items.map((row) => row.id === item.id ? { ...row, active: !row.active } : row))} className={`rounded-md px-2 py-1 text-xs font-bold ${item.active ? 'bg-success/10 text-success' : 'bg-surface text-ink/45'}`}>{item.active ? 'Active' : 'Paused'}</button></div></article>)}</div>{open && <Modal title="Add medication" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Medication name<input required name="name" className={field} /></label><label className="text-sm font-bold">Dosage<input required name="dosage" placeholder="10mg" className={field} /></label><label className="text-sm font-bold">Quantity<input required name="quantity" placeholder="1 tablet" className={field} /></label><label className="text-sm font-bold">Time to take<input required type="time" name="times" className={field} /></label><label className="text-sm font-bold">Frequency<select name="frequency" className={field}><option>Every day</option><option>Every other day</option><option>Weekly</option><option>As needed</option></select></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save medication</button></form></Modal>}{selected && <Modal title={selected.name} onClose={() => setSelected(null)}><div className="grid gap-4 text-sm"><p><b>Dosage:</b> {selected.dosage}</p><p><b>Quantity:</b> {selected.quantity}</p><p><b>Time:</b> {selected.times}</p><p><b>Frequency:</b> {selected.frequency}</p><button type="button" onClick={() => { setItems(items.filter((row) => row.id !== selected.id)); setSelected(null) }} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete medication</button></div></Modal>}</>
}

export function AllergiesPage() {
  const [items, setItems] = useStoredState('medifile-allergies', [{ id: 1, name: 'Penicillin', reaction: 'Anaphylaxis risk', severity: 'High' }, { id: 2, name: 'Pollen', reaction: 'Sneezing and wheezing', severity: 'Moderate' }])
  const [open, setOpen] = useState(false)
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), name: String(data.get('name')), reaction: String(data.get('reaction')), severity: String(data.get('severity')) }]); setOpen(false) }
  return <><PageHeader title="Allergies" subtitle="Track allergens and the reactions you experience." action="Add allergy" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><ShieldAlert size={19} /></span><span className={`rounded-md px-2 py-1 text-xs font-bold ${item.severity === 'High' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.severity}</span></div><h2 className="mt-5 font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">Reaction: {item.reaction}</p><button type="button" onClick={() => setItems(items.filter((row) => row.id !== item.id))} className="mt-5 text-xs font-bold text-error">Remove</button></article>)}</div>{open && <Modal title="Add allergy" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Allergen<input required name="name" placeholder="Peanuts, pollen, medicine..." className={field} /></label><label className="text-sm font-bold">Reaction<input required name="reaction" placeholder="Describe the reaction" className={field} /></label><label className="text-sm font-bold">Severity<select name="severity" className={field}><option>Moderate</option><option>High</option><option>Severe</option></select></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save allergy</button></form></Modal>}</>
}

export function ConditionsPage() {
  const [items, setItems] = useStoredState('medifile-conditions', [{ id: 1, name: 'Hypertension', diagnosed: '2022-05-10', status: 'Managed', notes: 'Follow-up every 6 months.' }, { id: 2, name: 'Type 2 diabetes', diagnosed: '2024-03-18', status: 'Monitoring', notes: 'Continue diet and glucose checks.' }])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), name: String(data.get('name')), diagnosed: String(data.get('diagnosed')), status: String(data.get('status')), notes: String(data.get('notes')) }]); setOpen(false) }
  return <><PageHeader title="Conditions" subtitle="Add and manage ongoing medical conditions." action="Add condition" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4 sm:grid-cols-2">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><div><h2 className="font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">Diagnosed {item.diagnosed}</p></div><span className="rounded-md bg-success/10 px-2 py-1 text-xs font-bold text-success">{item.status}</span></div><button type="button" onClick={() => setSelected(item)} className="mt-5 text-xs font-bold text-accent-dark">View / manage</button></article>)}</div>{open && <Modal title="Add condition" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Condition name<input required name="name" className={field} /></label><label className="text-sm font-bold">Diagnosed date<input required type="date" name="diagnosed" className={field} /></label><label className="text-sm font-bold">Status<select name="status" className={field}><option>Managed</option><option>Monitoring</option><option>Active</option><option>Resolved</option></select></label><label className="text-sm font-bold">Notes<textarea name="notes" className={`${field} h-24 py-3`} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save condition</button></form></Modal>}{selected && <Modal title={selected.name} onClose={() => setSelected(null)}><p className="text-sm text-ink/55">Diagnosed {selected.diagnosed}</p><p className="mt-4 rounded-lg bg-surface p-4 text-sm leading-6">{selected.notes || 'No notes added.'}</p><button type="button" onClick={() => { setItems(items.filter((row) => row.id !== selected.id)); setSelected(null) }} className="mt-5 h-11 w-full rounded-xl border border-error text-sm font-bold text-error">Delete condition</button></Modal>}</>
}

export function MedicalHistoryPage() {
  const [items, setItems] = useStoredState('medifile-history', [{ id: 1, date: '2026-08-12', title: 'Flu', category: 'Illness', details: 'Fever and fatigue for 4 days.' }, { id: 2, date: '2026-09-03', title: 'Stomach ache', category: 'Symptom', details: 'Lower abdominal discomfort.' }, { id: 3, date: '2026-07-18', title: 'Seasonal flu', category: 'Illness', details: 'Symptoms resolved after a week.' }])
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState('2026')
  const visible = items.filter((item) => item.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date))
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), date: String(data.get('date')), title: String(data.get('title')), category: String(data.get('category')), details: String(data.get('details')) }]); setOpen(false) }
  return <><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="text-2xl font-extrabold">Medical History</h1><p className="mt-1 text-sm text-ink/55">Review health events and symptoms by year.</p></div><div className="flex gap-3"><label><span className="sr-only">History year</span><select value={year} onChange={(event) => setYear(event.target.value)} className="h-11 rounded-xl border border-line bg-white px-3 text-sm font-bold"><option>2026</option><option>2025</option><option>2024</option></select></label><button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> Add history</button></div></div><div className="mt-7 rounded-xl border border-line bg-white p-5 sm:p-7"><p className="text-sm font-extrabold">{year} timeline</p><div className="mt-5 border-l-2 border-line pl-5">{visible.map((item) => <article key={item.id} className="relative mb-5 rounded-xl border border-line p-4 last:mb-0"><span className="absolute -left-[29px] top-5 h-3 w-3 rounded-full border-2 border-white bg-accent" /><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold text-accent-dark">{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</p><h2 className="mt-2 font-extrabold">{item.title}</h2><p className="mt-1 text-sm text-ink/55">{item.details}</p></div><button type="button" onClick={() => setItems(items.filter((row) => row.id !== item.id))} aria-label={`Delete ${item.title}`} className="grid h-9 w-9 place-items-center rounded-lg text-error hover:bg-error/10"><Trash2 size={15} /></button></div></article>)}</div></div>{open && <Modal title="Add medical history" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Date<input required type="date" name="date" className={field} /></label><label className="text-sm font-bold">Problem or event<input required name="title" className={field} /></label><label className="text-sm font-bold">Category<select name="category" className={field}><option>Illness</option><option>Symptom</option><option>Surgery</option><option>Visit</option><option>Other</option></select></label><label className="text-sm font-bold">Details<textarea required name="details" className={`${field} h-24 py-3`} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save history</button></form></Modal>}</>
}

export function SymptomsPage() {
  const [items, setItems] = useStoredState('medifile-symptoms', [
    { id: 1, date: '2026-12-05', symptom: 'Headache', severity: 'Moderate', activity: 'Walking', duration: '30', water: '1800', notes: 'Improved after rest and water.' },
  ])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setItems([...items, {
      id: Date.now(),
      date: String(data.get('date')),
      symptom: String(data.get('symptom')),
      severity: String(data.get('severity')),
      activity: String(data.get('activity')),
      duration: String(data.get('duration')),
      water: String(data.get('water')),
      notes: String(data.get('notes') ?? ''),
    }])
    setOpen(false)
  }

  return <>
    <PageHeader title="Symptoms" subtitle="Track symptoms, activity, hydration and personal notes." action="Add symptom" onAdd={() => setOpen(true)} />
    <div className="mt-7 grid gap-4 lg:grid-cols-2">
      {items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-xs font-bold text-accent-dark">{item.date}</p><h2 className="mt-2 text-lg font-extrabold">{item.symptom}</h2></div>
          <span className={`rounded-md px-2 py-1 text-xs font-bold ${item.severity === 'Severe' ? 'bg-error/10 text-error' : item.severity === 'Moderate' ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'}`}>{item.severity}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm"><p><span className="block text-xs text-ink/45">Activity</span><span className="mt-1 block font-bold">{item.activity}</span></p><p><span className="block text-xs text-ink/45">Duration</span><span className="mt-1 block font-bold">{item.duration ? `${item.duration} min` : 'Not set'}</span></p><p><span className="block text-xs text-ink/45">Water intake</span><span className="mt-1 block font-bold">{item.water ? `${item.water} ml` : 'Not set'}</span></p><p><span className="block text-xs text-ink/45">Notes</span><span className="mt-1 block font-bold">{item.notes ? 'Added' : 'None'}</span></p></div>
        <button type="button" onClick={() => setSelected(item)} className="mt-5 text-xs font-bold text-accent-dark">View / manage entry</button>
      </article>)}
    </div>

    {open && <Modal title="Add symptom" onClose={() => setOpen(false)}>
      <form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} className={field} /></label>
        <label className="text-sm font-bold">Symptom<input required name="symptom" placeholder="Headache, fever, cough..." className={field} /></label>
        <label className="text-sm font-bold">Severity<select name="severity" className={field}><option>Mild</option><option>Moderate</option><option>Severe</option></select></label>
        <label className="text-sm font-bold">Physical activity<select name="activity" className={field}><option>Did not exercise</option><option>Exercise - unspecified</option><option>Yoga</option><option>Aerobic</option><option>Dance</option><option>Swimming</option><option>Sports</option><option>Running</option><option>Cycling</option><option>Walking</option></select></label>
        <label className="text-sm font-bold">Activity duration (minutes)<input name="duration" type="number" min="0" placeholder="30" className={field} /></label>
        <label className="text-sm font-bold">Water intake (ml)<input name="water" type="number" min="0" placeholder="2000" className={field} /></label>
        <label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" placeholder="How did you feel? What helped or triggered the symptom?" className={`${field} h-24 py-3`} /></label>
        <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save symptom</button>
      </form>
    </Modal>}

    {selected && <Modal title={selected.symptom} onClose={() => setSelected(null)}>
      <div className="grid gap-4 text-sm">
        <p><b>Date:</b> {selected.date}</p>
        <p><b>Severity:</b> {selected.severity}</p>
        <p><b>Physical activity:</b> {selected.activity}</p>
        <p><b>Duration:</b> {selected.duration ? `${selected.duration} minutes` : 'Not recorded'}</p>
        <p><b>Water intake:</b> {selected.water ? `${selected.water} ml` : 'Not recorded'}</p>
        <div className="rounded-lg bg-surface p-4"><b>Notes</b><p className="mt-2 leading-6 text-ink/65">{selected.notes || 'No notes added.'}</p></div>
        <button type="button" onClick={() => { setItems(items.filter((row) => row.id !== selected.id)); setSelected(null) }} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete symptom</button>
      </div>
    </Modal>}
  </>
}

export function SharedAccessPage() {
  const [items, setItems] = useStoredState('medifile-shared-access', [{ id: 1, hospital: 'City General Hospital', scope: 'Lab results and prescriptions', expires: '2026-12-12', status: 'Active' }])
  const [open, setOpen] = useState(false)
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), hospital: String(data.get('hospital')), scope: String(data.get('scope')), expires: String(data.get('expires')), status: 'Active' }]); setOpen(false) }
  return <><PageHeader title="Shared Access" subtitle="Control which hospital can view records and until when." action="Share access" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4">{items.map((item) => <article key={item.id} className="grid gap-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-[1fr_auto] sm:items-center"><div><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><HeartPulse size={16} /></span><h2 className="font-extrabold">{item.hospital}</h2></div><p className="mt-3 text-sm text-ink/55">{item.scope}</p><p className="mt-2 text-xs font-bold">Access until {item.expires}</p></div><button type="button" onClick={() => setItems(items.map((row) => row.id === item.id ? { ...row, status: row.status === 'Active' ? 'Revoked' : 'Active' } : row))} className={`h-10 rounded-xl border px-4 text-sm font-bold ${item.status === 'Active' ? 'border-error text-error' : 'border-success text-success'}`}>{item.status === 'Active' ? 'Revoke access' : 'Restore access'}</button></article>)}</div>{open && <Modal title="Share access" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Hospital name<input required name="hospital" className={field} /></label><label className="text-sm font-bold">Records to share<select name="scope" className={field}><option>Lab results and prescriptions</option><option>All medical records</option><option>Consultations only</option><option>Selected records</option></select></label><label className="text-sm font-bold">Access expires on<input required type="date" name="expires" className={field} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Create limited access</button></form></Modal>}</>
}
