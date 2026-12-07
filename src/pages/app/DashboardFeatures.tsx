import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Activity, CalendarDays, Check, Download, Eye, FileText, HeartPulse, Pencil, Plus, QrCode, RefreshCw, Search, ShieldAlert, Trash2, Users, X } from 'lucide-react'
import { LocalFileActions } from '@/components/LocalFileActions'
import { QrScanner } from '@/components/QrScanner'
import { demoAppointmentsKey, formatAppointmentTime, initialDemoAppointments, localDate, type DemoAppointment } from '@/lib/demoAppointments'
import { findDoctorProfileShareCode, doctorPatientGrantsKey, type DoctorPatientGrant } from '@/lib/doctorProfileSharing'
import { saveLocalFile, type LocalFileAttachment } from '@/lib/localFiles'
import { initialMedicalRecords, medicalRecordsKey, type LocalMedicalRecord } from '@/lib/localMedicalRecords'
import { addLocalNotification } from '@/lib/localNotifications'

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
const todayDate = new Date().toISOString().slice(0, 10)
const moduleLoadTime = Date.now()

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function RecordsManager() {
  const [records, setRecords] = useStoredState<LocalMedicalRecord[]>(medicalRecordsKey, initialMedicalRecords)
  const [profile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<LocalMedicalRecord | null>(null)
  const [recordError, setRecordError] = useState('')
  const visible = records.filter((record) =>
    (!record.patientName || record.patientName === profile.name)
    && (category === 'All' || record.type === category)
    && `${record.description} ${record.doctor} ${record.type}`.toLowerCase().includes(search.toLowerCase()))
  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const file = data.get('attachment')
    try {
      const attachment = file instanceof File && file.size > 0 ? await saveLocalFile(file) : undefined
      setRecords([...records, { id: String(Date.now()), date: String(data.get('date')), type: String(data.get('type')), description: String(data.get('description')), doctor: String(data.get('doctor')), status: 'Reviewed', patientName: profile.name, attachment }])
      setRecordError('')
      setOpen(false)
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : 'Could not save this medical record attachment.')
    }
  }
  return <>
    <PageHeader title="Medical Records" subtitle="View, add and manage your medical records." action="Add record" onAdd={() => setOpen(true)} />
    {recordError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{recordError}</p>}
    <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><span className="sr-only">Search records</span><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search records..." /></label>
    <div className="mt-4 flex gap-2 overflow-x-auto">{['All', 'Prescription', 'Test report'].map((item) => <button type="button" key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${category === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
    <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-line text-xs text-ink/55"><th className="px-5 py-4">Date</th><th className="px-5 py-4">Type</th><th className="px-5 py-4">Description</th><th className="px-5 py-4">Doctor</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Actions</th></tr></thead><tbody>{visible.map((record) => <tr key={record.id} className="border-b border-line last:border-0"><td className="px-5 py-4 text-sm">{record.date}</td><td className="px-5 py-4"><span className="rounded-md bg-[#EEF4FF] px-2 py-1 text-xs font-bold text-[#3973C6]">{record.type}</span></td><td className="px-5 py-4 text-sm font-semibold">{record.description}</td><td className="px-5 py-4 text-sm text-ink/65">{record.doctor}</td><td className="px-5 py-4"><span className="rounded-md bg-surface px-2 py-1 text-xs font-bold text-ink/55">{record.status}</span></td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => setSelected(record)} aria-label={`View ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><Eye size={15} /></button><button type="button" onClick={() => setRecords(records.filter((row) => row.id !== record.id))} aria-label={`Delete ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg text-error hover:bg-error/10"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div></div>
    {open && <Modal title="Add medical record" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={todayDate} className={field} /></label><label className="text-sm font-bold">Type<select name="type" className={field}><option>Test report</option><option>Consultation</option><option>Prescription</option><option>Imaging report</option><option>Other</option></select></label><label className="text-sm font-bold sm:col-span-2">Description<input required name="description" className={field} /></label><label className="text-sm font-bold sm:col-span-2">Doctor or provider<input required name="doctor" className={field} /></label><label className="text-sm font-bold sm:col-span-2">Attach report, prescription, photo, or PDF<input type="file" name="attachment" accept="image/*,.pdf,.doc,.docx,.txt" className="mt-2 block w-full text-sm" /></label><p className="rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Attachments are stored in this browser only and are not encrypted or backed up to a server.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save record</button></form></Modal>}
    {selected && <Modal title={selected.description} onClose={() => setSelected(null)}><div className="grid gap-3 text-sm"><p><b>Date:</b> {selected.date}</p><p><b>Type:</b> {selected.type}</p><p><b>Doctor:</b> {selected.doctor}</p><p><b>Status:</b> {selected.status}</p>{selected.attachment && <div className="rounded-lg bg-surface p-3"><p className="mb-2 text-xs font-bold">Attached file · {selected.attachment.name}</p><LocalFileActions attachment={selected.attachment} /></div>}<button type="button" onClick={() => downloadText(`${selected.description.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`, `MediFile medical record details\nDescription: ${selected.description}\nDate: ${selected.date}\nType: ${selected.type}\nProvider: ${selected.doctor}\nStatus: ${selected.status}\n\nThis file contains record details only. It is not the original medical document.`)} className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-bold"><Download size={16} /> Download record details</button></div></Modal>}
  </>
}

export function DashboardOverview() {
  const [profile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [allRecords] = useStoredState<LocalMedicalRecord[]>(medicalRecordsKey, initialMedicalRecords)
  const [appointments] = useStoredState<DemoAppointment[]>(demoAppointmentsKey, initialDemoAppointments)
  const [family] = useStoredState('medifile-family-members', initialFamilyMembers)
  const [access] = useStoredState('medifile-shared-access', [{ status: 'Active' }])
  const [symptoms] = useStoredState<Array<{ id: number; date?: string }>>('medifile-symptoms', [{ id: 1 }])
  const records = allRecords.filter((record) => !record.patientName || record.patientName === profile.name)
  const upcomingAppointments = appointments.filter((item) => item.patient === profile.name
    && item.date >= localDate(0) && item.status !== 'Completed' && item.status !== 'Cancelled' && item.status !== 'Rejected')
  const recentRecords = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const symptomEntries = symptoms.filter((item: { date?: string }) => item.date)
  const stats = [
    [String(records.length), 'Medical records', '/app/records'],
    [String(access.filter((item: { status?: string }) => item.status === 'Active').length), 'Active shares', '/app/shared-access'],
    [String(family.length), 'Family profiles', '/app/family'],
    [String(upcomingAppointments.length), 'Upcoming visits', '/app/appointments'],
    [String(symptomEntries.length), 'Recent symptoms', '/app/symptoms'],
  ]
  return <>
    <div><h1 className="text-2xl font-extrabold">Good morning, {profile.name.split(' ')[0]}</h1><p className="mt-1 text-sm text-ink/55">Here is a summary of your health account.</p></div>
    <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {stats.map(([value, label, path]) => <Link key={label} to={path} className="rounded-xl border border-line bg-white p-5 transition hover:border-accent"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-sm font-bold">{label}</p></Link>)}
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_.6fr]">
      <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Recent medical records</h2><Link to="/app/records" className="text-xs font-bold text-accent-dark">View all</Link></div>{recentRecords.map((record) => <div key={record.id} className="mt-4 flex items-center gap-3 border-t border-line pt-4"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><FileText size={16} /></span><div className="flex-1"><p className="text-sm font-bold">{record.description}</p><p className="mt-1 text-xs text-ink/45">{record.type} · {record.doctor}</p></div><p className="text-xs text-ink/45">{record.date}</p></div>)}{recentRecords.length === 0 && <p className="mt-4 text-sm text-ink/55">New records will appear here.</p>}</div>
      <Link to="/app/card" className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">MediFile card</h2><div className="mt-5 rounded-xl bg-accent-dark p-5 text-white"><div className="grid h-16 w-16 place-items-center rounded-xl bg-white text-accent-dark"><QrCode size={34} /></div><p className="mt-6 text-sm font-bold">{profile.name}</p><p className="mt-1 text-xs text-white/60">Temporary QR code · refreshes every 5 minutes</p><p className="mt-4 text-xs font-bold">Open card to share</p></div></Link>
    </div>
  </>
}

export function ProfilePage() {
  const [profile, setProfile] = useStoredState('medifile-profile', { name: 'Anika Sharma', dob: '1998-08-14', age: '28', height: '165', weight: '58', phone: '+91 98765 43210', email: 'anika@example.com', bloodGroup: 'O+' })
  const [saved, setSaved] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState('')
  useEffect(() => {
    if (!avatarUrl) return
    return () => URL.revokeObjectURL(avatarUrl)
  }, [avatarUrl])
  function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setProfile(Object.fromEntries(data) as typeof profile); setSaved(true); window.setTimeout(() => setSaved(false), 2500) }
  return <><div><h1 className="text-2xl font-extrabold">Profile</h1><p className="mt-1 text-sm text-ink/55">Manage your personal and health details.</p></div>
    <form onSubmit={submit} className="mt-7 grid gap-5 lg:grid-cols-[260px_1fr]"><aside className="rounded-xl border border-line bg-white p-6 text-center"><div className="mx-auto grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-accent-dark text-2xl font-extrabold text-white">{avatarUrl ? <img src={avatarUrl} alt="Profile preview" className="h-full w-full object-cover" /> : 'AS'}</div><p className="mt-4 font-extrabold">{profile.name}</p><p className="mt-1 text-xs text-ink/45">@anika.sharma</p><label className="mt-5 flex h-10 cursor-pointer items-center justify-center rounded-xl border border-line text-sm font-bold">Choose photo<input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; setAvatarError(''); if (!file) return; if (file.size > 5 * 1024 * 1024) { setAvatarError('Choose an image smaller than 5 MB.'); event.currentTarget.value = ''; return } setAvatarUrl(URL.createObjectURL(file)) }} /></label>{avatarError && <p role="alert" className="mt-2 text-xs font-bold text-error">{avatarError}</p>}<p className="mt-2 text-xs text-ink/45">Preview only; not uploaded.</p></aside>
      <div className="rounded-xl border border-line bg-white p-5 sm:p-7"><div className="flex items-center justify-between"><h2 className="font-extrabold">Personal information</h2>{saved && <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><Check size={14} /> Saved</span>}</div><div className="mt-5 grid gap-5 sm:grid-cols-2"><label className="text-sm font-bold">Full name<input name="name" required defaultValue={profile.name} className={field} /></label><label className="text-sm font-bold">Date of birth<input name="dob" type="date" defaultValue={profile.dob} className={field} /></label><label className="text-sm font-bold">Age<input name="age" type="number" min="0" defaultValue={profile.age} className={field} /></label><label className="text-sm font-bold">Blood group<select name="bloodGroup" defaultValue={profile.bloodGroup} className={field}><option>O+</option><option>O-</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option></select></label><label className="text-sm font-bold">Height (cm)<input name="height" type="number" min="30" defaultValue={profile.height} className={field} /></label><label className="text-sm font-bold">Weight (kg)<input name="weight" type="number" min="1" step="0.1" defaultValue={profile.weight} className={field} /></label><label className="text-sm font-bold">Phone<input name="phone" type="tel" defaultValue={profile.phone} className={field} /></label><label className="text-sm font-bold">Email<input name="email" type="email" defaultValue={profile.email} className={field} /></label></div><button type="submit" className="mt-6 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Save profile</button></div>
    </form></>
}

type FamilyMember = {
    id: number
    name: string
    relation: string
    dateOfBirth: string
    gender: string
    records: number
    healthStatus: string
    allergies: string
    medications: string
    conditions: string
}

const initialFamilyMembers: FamilyMember[] = [
    { id: 1, name: 'Aarav Sharma', relation: 'Child', dateOfBirth: '2014-06-02', gender: 'Male', records: 4, healthStatus: 'Good', allergies: 'None recorded', medications: 'None', conditions: 'None' },
    { id: 2, name: 'Kavita Sharma', relation: 'Parent', dateOfBirth: '1968-01-21', gender: 'Female', records: 2, healthStatus: 'Monitoring', allergies: 'Pollen', medications: 'Lisinopril 10 mg', conditions: 'Hypertension' },
]

function getAge(dateOfBirth: string) {
    const birthDate = new Date(`${dateOfBirth}T00:00:00`)
    const today = new Date()
    let age = today.getFullYear() - birthDate.getFullYear()
    const beforeBirthday = today.getMonth() < birthDate.getMonth()
      || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
    if (beforeBirthday) age -= 1
    return age
}

export function FamilyProfilesPage() {
    const [members, setMembers] = useStoredState<FamilyMember[]>('medifile-family-members', initialFamilyMembers)
    const [open, setOpen] = useState(false)
    const [editing, setEditing] = useState<FamilyMember | null>(null)
    const [removing, setRemoving] = useState<FamilyMember | null>(null)

    function closeForm() {
      setOpen(false)
      setEditing(null)
    }

    function save(event: React.FormEvent<HTMLFormElement>) {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const member: FamilyMember = {
        id: editing?.id ?? Date.now(),
        name: String(data.get('name')).trim(),
        relation: String(data.get('relation')),
        dateOfBirth: String(data.get('dateOfBirth')),
        gender: String(data.get('gender')),
        records: editing?.records ?? 0,
        healthStatus: String(data.get('healthStatus')),
        allergies: String(data.get('allergies')).trim(),
        medications: String(data.get('medications')).trim(),
        conditions: String(data.get('conditions')).trim(),
      }
      setMembers(editing
        ? members.map((item) => item.id === editing.id ? member : item)
        : [...members, member])
      closeForm()
    }

    function removeMember() {
      if (!removing) return
      setMembers(members.filter((member) => member.id !== removing.id))
      setRemoving(null)
    }

    return <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-extrabold">Family profiles</h1><p className="mt-1 text-sm text-ink/55">Manage dependant profiles separately from your own health record.</p></div>
        <button type="button" onClick={() => { setEditing(null); setOpen(true) }} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> Add family member</button>
      </div>
      <div className="mt-5 rounded-xl border border-warning/30 bg-warning/5 p-4 text-sm leading-6 text-ink/65">
        This is a local frontend preview. Adding a profile here does not create or share a medical record. Confirm you are an authorised caregiver before managing someone else’s information.
      </div>
      {members.length === 0
        ? <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-12 text-center"><Users className="mx-auto text-ink/35" size={28} /><p className="mt-3 font-extrabold">No family profiles yet</p><p className="mt-2 text-sm text-ink/55">Add a dependant profile to keep their information separate.</p></div>
        : <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{members.map((member) => {
          const age = getAge(member.dateOfBirth)
          return <article key={member.id} className="rounded-xl border border-line bg-white p-5">
            <div className="flex items-start justify-between gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-surface text-accent-dark"><Users size={19} /></span><span className="rounded-full bg-surface px-2 py-1 text-xs font-bold text-ink/55">{member.relation}</span></div>
            <h2 className="mt-4 font-extrabold">{member.name}</h2>
            <p className="mt-1 text-sm text-ink/55">{age} years · {member.gender}</p>
            <p className="mt-4 border-t border-line pt-4 text-sm"><span className="font-bold">{member.records}</span> records</p>
            <div className="mt-3 space-y-2 text-xs leading-5 text-ink/60">
              <p><b>Health status:</b> {member.healthStatus || 'Not recorded'}</p>
              <p><b>Allergies:</b> {member.allergies || 'Not recorded'}</p>
              <p><b>Medications:</b> {member.medications || 'Not recorded'}</p>
              <p><b>Conditions:</b> {member.conditions || 'Not recorded'}</p>
            </div>
            {age >= 18 && <p className="mt-3 rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55">Adult dependant: record their consent before managing their profile.</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => { setEditing(member); setOpen(true) }} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-line text-xs font-bold"><Pencil size={14} /> Edit profile</button>
              <button type="button" onClick={() => setRemoving(member)} className="h-9 rounded-lg border border-error/30 px-3 text-xs font-bold text-error">Remove</button>
            </div>
          </article>
        })}</div>}
      {open && <Modal title={editing ? 'Edit family profile' : 'Add family profile'} onClose={closeForm}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold sm:col-span-2">Full name<input required name="name" defaultValue={editing?.name ?? ''} autoComplete="name" className={field} /></label>
          <label className="text-sm font-bold">Relationship<select name="relation" defaultValue={editing?.relation ?? 'Child'} className={field}><option>Child</option><option>Parent</option><option>Spouse</option><option>Sibling</option><option>Other</option></select></label>
          <label className="text-sm font-bold">Date of birth<input required type="date" name="dateOfBirth" defaultValue={editing?.dateOfBirth ?? ''} className={field} /></label>
          <label className="text-sm font-bold sm:col-span-2">Gender<select name="gender" defaultValue={editing?.gender ?? 'Prefer not to say'} className={field}><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></label>
          <label className="text-sm font-bold sm:col-span-2">Current health status<select name="healthStatus" defaultValue={editing?.healthStatus ?? 'Good'} className={field}><option>Good</option><option>Monitoring</option><option>Needs follow-up</option><option>Unwell</option></select></label>
          <label className="text-sm font-bold sm:col-span-2">Allergies<textarea name="allergies" defaultValue={editing?.allergies ?? ''} placeholder="List known allergies or enter none known" className={`${field} h-20 py-3`} /></label>
          <label className="text-sm font-bold sm:col-span-2">Medications and schedule<textarea name="medications" defaultValue={editing?.medications ?? ''} placeholder="Medicine, dose, and when it is taken" className={`${field} h-20 py-3`} /></label>
          <label className="text-sm font-bold sm:col-span-2">Disorders or ongoing conditions<textarea name="conditions" defaultValue={editing?.conditions ?? ''} placeholder="List diagnosed conditions or enter none known" className={`${field} h-20 py-3`} /></label>
          <label className="flex items-start gap-3 text-sm leading-5 text-ink/65 sm:col-span-2"><input required type="checkbox" className="mt-1 h-4 w-4 accent-[#5B1343]" /><span>I confirm I am the legal guardian or authorised caregiver for this person.</span></label>
          <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">{editing ? 'Save changes' : 'Add family member'}</button>
        </form>
      </Modal>}
      {removing && <Modal title="Remove family profile" onClose={() => setRemoving(null)}>
        <p className="text-sm leading-6 text-ink/60">Remove <strong>{removing.name}</strong> from this local preview? This does not delete any medical records.</p>
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRemoving(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">Keep profile</button><button type="button" onClick={removeMember} className="h-10 rounded-xl bg-error px-4 text-sm font-bold text-white">Remove</button></div>
      </Modal>}
    </>
}

function createShareCode() {
  const bytes = new Uint8Array(16)
  window.crypto.getRandomValues(bytes)
  return `MF-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export function MediFileCardPage() {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [shareCode, setShareCode] = useState('')
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(moduleLoadTime)

  function rotateCode() {
    const code = createShareCode()
    const expires = Date.now() + 5 * 60 * 1000
    setShareCode(code)
    setExpiresAt(expires)
    localStorage.setItem('medifile-active-share-code', JSON.stringify({ code, expiresAt: expires, patientName: 'Anika Sharma' }))
  }

  useEffect(() => {
    const initialRotation = window.requestAnimationFrame(rotateCode)
    const rotation = window.setInterval(rotateCode, 5 * 60 * 1000)
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.cancelAnimationFrame(initialRotation)
      window.clearInterval(rotation)
      window.clearInterval(clock)
    }
  }, [])

  async function copy() {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(shareCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyError('Clipboard access is unavailable. You can select and copy the code above.')
    }
  }

  const remainingSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  const remainingTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`

  return <><div><h1 className="text-2xl font-extrabold">MediFile Card</h1><p className="mt-1 text-sm text-ink/55">Share a temporary code to request access from an approved hospital.</p></div><div className="mt-7 grid gap-5 lg:grid-cols-[420px_1fr]"><div className="rounded-2xl bg-accent-dark p-7 text-white"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-extrabold"><HeartPulse size={20} /> MediFile</span><span className="rounded-md border border-white/20 px-2 py-1 text-[10px] font-bold">PATIENT</span></div><div className="mt-8 flex items-end justify-between"><div><p className="text-xl font-extrabold">Anika Sharma</p><p className="mt-2 text-sm text-white/65">@anika.sharma</p></div><QRCodeSVG value={shareCode || 'MediFile'} size={118} fgColor="#00050D" bgColor="#FFFFFF" /></div></div><div className="rounded-xl border border-line bg-white p-6"><p className="text-xs font-extrabold uppercase text-ink/45">Temporary share code</p><p className="mt-3 break-all text-xl font-extrabold tracking-wider">{shareCode || 'Generating…'}</p><p className="mt-3 text-sm font-bold">Refreshes in {remainingTime}</p><p className="mt-3 text-sm leading-6 text-ink/55">The code rotates every five minutes. Scanning creates an access request; patient approval is still required.</p><p className="mt-3 rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55">Frontend preview only: server-side code validation, expiration enforcement, and access grants will be connected during backend work.</p><div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={copy} disabled={!shareCode} className="h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white disabled:opacity-50">{copied ? 'Code copied' : 'Copy code'}</button><button type="button" onClick={rotateCode} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-bold"><RefreshCw size={16} /> Generate new QR</button><button type="button" onClick={() => downloadText('medifile-card-details.txt', `MediFile Card\nName: Anika Sharma\nUsername: @anika.sharma\nTemporary share code: ${shareCode}\nExpires in: ${remainingTime}\n\nPatient approval is required before records can be accessed.`)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-bold"><Download size={16} /> Download card details</button></div>{copyError && <p role="alert" className="mt-3 text-xs font-bold text-error">{copyError}</p>}</div></div></>
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useStoredState('medifile-notifications', [
    { id: 1, title: 'Access request received', detail: 'City General Hospital requested your lab records.', time: '12 min ago', unread: true },
    { id: 2, title: 'Record reviewed', detail: 'Dr. Sarah Johnson marked CBC as reviewed.', time: 'Yesterday', unread: true },
    { id: 3, title: 'Medication reminder', detail: 'Take Lisinopril 10mg at 8:00 AM.', time: 'Yesterday', unread: false },
  ])
  const [selected, setSelected] = useState<(typeof notifications)[number] | null>(null)
  return <><div className="flex items-center justify-between"><div><h1 className="text-2xl font-extrabold">Notifications</h1><p className="mt-1 text-sm text-ink/55">Access requests, reminders and account updates.</p></div><button type="button" onClick={() => setNotifications(notifications.map((item) => ({ ...item, unread: false })))} className="text-sm font-bold text-accent-dark">Mark all read</button></div><div className="mt-7 overflow-hidden rounded-xl border border-line bg-white">{notifications.map((item) => <button type="button" key={item.id} onClick={() => { setSelected(item); setNotifications(notifications.map((row) => row.id === item.id ? { ...row, unread: false } : row)) }} className="flex w-full items-start gap-4 border-b border-line p-5 text-left last:border-0 hover:bg-[#FCFCFD]"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.unread ? 'bg-accent' : 'bg-line'}`} /><div className="flex-1"><p className="text-sm font-extrabold">{item.title}</p><p className="mt-1 text-sm text-ink/55">{item.detail}</p></div><p className="text-xs text-ink/45">{item.time}</p></button>)}</div>{selected && <Modal title={selected.title} onClose={() => setSelected(null)}><p className="text-sm leading-6 text-ink/65">{selected.detail}</p><p className="mt-4 text-xs text-ink/45">{selected.time}</p><button type="button" onClick={() => setSelected(null)} className="mt-5 h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Close</button></Modal>}</>
}

export function AppointmentsPage() {
  const [items, setItems] = useStoredState<DemoAppointment[]>(demoAppointmentsKey, initialDemoAppointments)
  const [profile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const visible = items.filter((item) => item.patient === profile.name)

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const hospitalName = String(data.get('hospitalName')).trim()
    const appointment: DemoAppointment = {
      id: Date.now(),
      patient: profile.name,
      concern: String(data.get('concern')).trim(),
      department: String(data.get('department')),
      doctor: 'Unassigned',
      date: String(data.get('date')),
      time: String(data.get('time')),
      status: 'Pending',
      priority: 'Normal',
      hospitalName,
      sentToDoctor: false,
      requestedBy: 'patient',
    }
    try {
      addLocalNotification('medifile-hospital-notifications', 'New patient appointment request', `${profile.name} requested ${appointment.concern} at ${hospitalName} for ${appointment.date} at ${formatAppointmentTime(appointment.time)}. Review it in Appointments.`)
      setItems([...items, appointment])
      setFormError('')
      setOpen(false)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save this appointment request.')
    }
  }

  function cancel(id: number) {
    setItems(items.map((item) => item.id === id ? { ...item, status: 'Cancelled' } : item))
  }

  return <><PageHeader title="Appointments" subtitle="Book a visit with a hospital. The hospital reviews your request before sending it to a doctor." action="Book appointment" onAdd={() => setOpen(true)} /><div className="mt-7 grid gap-4 sm:grid-cols-2">{visible.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><CalendarDays size={19} /></span><h2 className="mt-5 font-extrabold">{item.concern}</h2><p className="mt-2 text-sm text-ink/55">{item.hospitalName} · {item.department}</p><p className="mt-2 text-sm text-ink/55">Doctor: {item.doctor}{item.acceptedBy ? ` · Accepted by ${item.acceptedBy}` : ''}</p><p className="mt-4 text-xs font-bold">{item.date} · {formatAppointmentTime(item.time)}</p><span className={`mt-3 inline-flex rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' ? 'bg-success/10 text-success' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.status === 'Sent' ? 'Sent to doctor' : item.status}</span>{item.status === 'Pending' && <p className="mt-3 text-xs text-ink/55">Waiting for hospital review.</p>}{item.status !== 'Completed' && item.status !== 'Cancelled' && item.status !== 'Rejected' && <button type="button" onClick={() => cancel(item.id)} className="mt-5 block text-xs font-bold text-error">Cancel appointment</button>}</article>)}</div>{visible.length === 0 && <div className="mt-7 rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink/55">No appointments yet. Book a visit to send a request to a hospital.</div>}{open && <Modal title="Book an appointment" onClose={() => { setOpen(false); setFormError('') }}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Reason for visit<input required name="concern" className={field} /></label><label className="text-sm font-bold">Hospital<input required name="hospitalName" defaultValue="City General Hospital" className={field} /></label><label className="text-sm font-bold">Department<select name="department" className={field}><option>General</option><option>Cardiology</option><option>Neurology</option><option>Orthopedics</option><option>Emergency</option></select></label><label className="text-sm font-bold">Date<input required min={localDate(0)} type="date" name="date" defaultValue={localDate(1)} className={field} /></label><label className="text-sm font-bold">Time<input required type="time" name="time" className={field} /></label>{formError && <p role="alert" className="rounded-lg bg-error/5 p-3 text-sm text-error sm:col-span-2">{formError}</p>}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">This request first goes to the hospital for review. A doctor sees it only after the hospital sends it onward.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Send request to hospital</button></form></Modal>}</>
}

function PageHeader({ title, subtitle, action, onAdd }: { title: string, subtitle: string, action: string, onAdd: () => void }) { return <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">{title}</h1><p className="mt-1 text-sm text-ink/55">{subtitle}</p></div><button type="button" onClick={onAdd} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> {action}</button></div> }

type MedicationItem = {
  id: number
  name: string
  dosage: string
  quantity: string
  times: string[] | string
  frequency: string
  active: boolean
}

function medicationTimes(item: MedicationItem) {
  return Array.isArray(item.times) ? item.times : [item.times]
}

function timesPerDay(frequency: string) {
  if (frequency === 'Twice a day') return 2
  if (frequency === 'Three times a day') return 3
  if (frequency === 'Four times a day') return 4
  return 1
}

export function MedicationsPage() {
  const [items, setItems] = useStoredState<MedicationItem[]>('medifile-medications', [{ id: 1, name: 'Lisinopril', dosage: '10mg', quantity: '1 tablet', times: ['08:00'], frequency: 'Once a day', active: true }])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<MedicationItem | null>(null)
  const [frequency, setFrequency] = useState('Once a day')
  const [reminderStatus, setReminderStatus] = useState('')

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    function checkReminders() {
      const now = new Date()
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      items.filter((item) => item.active && medicationTimes(item).includes(time)).forEach((item) => {
        const key = `medifile-reminder-${date}-${item.id}-${time}`
        if (localStorage.getItem(key)) return
        new Notification(`Medicine reminder: ${item.name}`, { body: `${item.dosage} · ${item.quantity}` })
        localStorage.setItem(key, 'sent')
      })
    }
    checkReminders()
    const timer = window.setInterval(checkReminders, 15000)
    return () => window.clearInterval(timer)
  }, [items])

  async function enableReminders() {
    if (!('Notification' in window)) {
      setReminderStatus('This browser does not support notifications.')
      return
    }
    const permission = await Notification.requestPermission()
    setReminderStatus(permission === 'granted' ? 'Medicine reminders are enabled.' : 'Notification permission was not granted.')
  }

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const times = data.getAll('times').map(String)
    setItems([...items, {
      id: Date.now(),
      name: String(data.get('name')).trim(),
      dosage: String(data.get('dosage')).trim(),
      quantity: String(data.get('quantity')).trim(),
      times,
      frequency: String(data.get('frequency')),
      active: true,
    }])
    setOpen(false)
  }

  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Medications</h1><p className="mt-1 text-sm text-ink/55">Manage doses and set reminders for each scheduled time.</p></div><div className="flex gap-2"><button type="button" onClick={() => void enableReminders()} className="h-11 rounded-xl border border-line px-4 text-sm font-bold">Enable reminders</button><button type="button" onClick={() => { setFrequency('Once a day'); setOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white"><Plus className="mr-1 inline" size={16} /> Add medication</button></div></div>
    {reminderStatus && <p role="status" className="mt-4 rounded-lg bg-surface p-3 text-sm text-ink/65">{reminderStatus}</p>}
    <p className="mt-4 rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">Browser reminders run while this page is open and notification permission is enabled. Background and locked-screen reminders require backend push notifications.</p>
    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><Activity size={19} /></span><button type="button" onClick={() => setSelected(item)} className="text-xs font-bold text-accent-dark">Open</button></div><h2 className="mt-5 font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">{item.dosage} · {item.quantity}</p><p className="mt-3 text-xs font-bold">{item.frequency}</p><div className="mt-3 flex flex-wrap gap-2">{medicationTimes(item).map((time, index) => <span key={`${item.id}-${index}`} className="rounded-full bg-surface px-2 py-1 text-xs font-bold">{formatAppointmentTime(time)}</span>)}</div><div className="mt-4 flex items-center justify-between border-t border-line pt-4"><span className="text-xs text-ink/50">{medicationTimes(item).length} reminder{medicationTimes(item).length === 1 ? '' : 's'} per dose cycle</span><button type="button" onClick={() => setItems(items.map((row) => row.id === item.id ? { ...row, active: !row.active } : row))} className={`rounded-md px-2 py-1 text-xs font-bold ${item.active ? 'bg-success/10 text-success' : 'bg-surface text-ink/45'}`}>{item.active ? 'Active' : 'Paused'}</button></div></article>)}</div>
    {open && <Modal title="Add medication" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Medication name<input required name="name" className={field} /></label><label className="text-sm font-bold">Dosage<input required name="dosage" placeholder="10 mg" className={field} /></label><label className="text-sm font-bold">Quantity per dose<input required name="quantity" placeholder="1 tablet" className={field} /></label><label className="text-sm font-bold sm:col-span-2">Frequency<select name="frequency" value={frequency} onChange={(event) => setFrequency(event.target.value)} className={field}><option>Once a day</option><option>Twice a day</option><option>Three times a day</option><option>Four times a day</option><option>Every other day</option><option>Weekly</option><option>As needed</option></select></label>{Array.from({ length: timesPerDay(frequency) }, (_, index) => <label key={index} className="text-sm font-bold">Dose {index + 1} time<input required type="time" name="times" className={field} /></label>)}<button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">Save medication schedule</button></form></Modal>}
    {selected && <Modal title={selected.name} onClose={() => setSelected(null)}><div className="grid gap-4 text-sm"><p><b>Dosage:</b> {selected.dosage}</p><p><b>Quantity per dose:</b> {selected.quantity}</p><p><b>Frequency:</b> {selected.frequency}</p><div><b>Reminder times:</b><ul className="mt-2 list-inside list-disc">{medicationTimes(selected).map((time, index) => <li key={`${selected.id}-${index}`}>{formatAppointmentTime(time)}</li>)}</ul></div><button type="button" onClick={() => { setItems(items.filter((row) => row.id !== selected.id)); setSelected(null) }} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete medication</button></div></Modal>}
  </>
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
  const [items, setItems] = useStoredState<Array<{ id: number; date: string; symptom: string; severity: string; activity: string; duration: string; water: string; notes: string; attachment?: LocalFileAttachment }>>('medifile-symptoms', [
    { id: 1, date: '2026-12-05', symptom: 'Headache', severity: 'Moderate', activity: 'Walking', duration: '30', water: '1800', notes: 'Improved after rest and water.' },
  ])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)
  const [attachmentError, setAttachmentError] = useState('')

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const file = data.get('attachment')
    try {
      const attachment = file instanceof File && file.size > 0 ? await saveLocalFile(file) : undefined
      setItems([...items, {
        id: Date.now(),
        date: String(data.get('date')),
        symptom: String(data.get('symptom')),
        severity: String(data.get('severity')),
        activity: String(data.get('activity')),
        duration: String(data.get('duration')),
        water: String(data.get('water')),
        notes: String(data.get('notes') ?? ''),
        attachment,
      }])
      setAttachmentError('')
      setOpen(false)
    } catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : 'Could not save this symptom attachment.')
    }
  }

  return <>
    <PageHeader title="Symptoms" subtitle="Track symptoms, activity, hydration and personal notes." action="Add symptom" onAdd={() => setOpen(true)} />
    {attachmentError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{attachmentError}</p>}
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
        <label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={todayDate} className={field} /></label>
        <label className="text-sm font-bold">Symptom<input required name="symptom" placeholder="Headache, fever, cough..." className={field} /></label>
        <label className="text-sm font-bold">Severity<select name="severity" className={field}><option>Mild</option><option>Moderate</option><option>Severe</option></select></label>
        <label className="text-sm font-bold">Physical activity<select name="activity" className={field}><option>Did not exercise</option><option>Exercise - unspecified</option><option>Yoga</option><option>Aerobic</option><option>Dance</option><option>Swimming</option><option>Sports</option><option>Running</option><option>Cycling</option><option>Walking</option></select></label>
        <label className="text-sm font-bold">Activity duration (minutes)<input name="duration" type="number" min="0" placeholder="30" className={field} /></label>
        <label className="text-sm font-bold">Water intake (ml)<input name="water" type="number" min="0" placeholder="2000" className={field} /></label>
        <label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" placeholder="How did you feel? What helped or triggered the symptom?" className={`${field} h-24 py-3`} /></label>
        <label className="text-sm font-bold sm:col-span-2">Attach symptom photo or report<input type="file" name="attachment" accept="image/*,.pdf,.doc,.docx,.txt" className="mt-2 block w-full text-sm" /></label>
        <p className="rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Attachments are stored in this browser only and are not encrypted or backed up to a server.</p>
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
        {selected.attachment && <div className="rounded-lg bg-surface p-3"><p className="mb-2 text-xs font-bold">Attached file · {selected.attachment.name}</p><LocalFileActions attachment={selected.attachment} /></div>}
        <button type="button" onClick={() => { setItems(items.filter((row) => row.id !== selected.id)); setSelected(null) }} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete symptom</button>
      </div>
    </Modal>}
  </>
}

export function SharedAccessPage() {
  const [items, setItems] = useStoredState('medifile-shared-access', [{ id: 1, hospital: 'City General Hospital', scope: 'Lab results and prescriptions', expires: '2026-12-12', status: 'Active' }])
  const [doctorGrants, setDoctorGrants] = useStoredState<DoctorPatientGrant[]>(doctorPatientGrantsKey, [])
  const [profile] = useStoredState('medifile-profile', { name: 'Anika Sharma' })
  const [open, setOpen] = useState(false)
  const [revoking, setRevoking] = useState<(typeof items)[number] | null>(null)
  const [doctorCode, setDoctorCode] = useState('')
  const [grantError, setGrantError] = useState('')
  const [scanOpen, setScanOpen] = useState(false)
  const doctorPreview = doctorCode ? findDoctorProfileShareCode(doctorCode) : null
  function add(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); setItems([...items, { id: Date.now(), hospital: String(data.get('hospital')), scope: String(data.get('scope')), expires: String(data.get('expires')), status: 'Active' }]); setOpen(false) }
  function grantDoctorAccess() {
    const shared = findDoctorProfileShareCode(doctorCode)
    if (!shared) {
      setGrantError('This doctor code is invalid or expired. Ask the doctor to generate a new five-minute code.')
      return
    }
    if (doctorGrants.some((grant) => grant.patientName === profile.name && grant.doctorName === shared.profile.fullName && grant.status === 'Active')) {
      setGrantError(`You already granted ${shared.profile.fullName} access. Revoke the current grant before creating another.`)
      return
    }
    setDoctorGrants([...doctorGrants, {
      id: `${Date.now()}-${shared.code}`,
      patientName: profile.name,
      doctorName: shared.profile.fullName,
      doctorCode: shared.code,
      status: 'Active',
    }])
    setDoctorCode('')
    setGrantError('')
  }
  return <>
    <PageHeader title="Shared Access" subtitle="Control which hospital can view records and until when." action="Share access" onAdd={() => setOpen(true)} />
    <p className="mt-4 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm leading-6 text-ink/60">Frontend preview only. Changes are stored in this browser and do not grant real access.</p>
    <section className="mt-5 rounded-xl border border-line bg-white p-5">
      <h2 className="font-extrabold">Grant a doctor access to your patient profile</h2>
      <p className="mt-1 text-sm text-ink/55">Enter or scan a doctor’s active five-minute profile code. Only grant access to a doctor you trust.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input value={doctorCode} onChange={(event) => { setDoctorCode(event.target.value); setGrantError('') }} aria-label="Doctor access code" placeholder="DOC-…" className="h-11 flex-1 rounded-xl border border-line px-3 text-sm" />
        <button type="button" onClick={() => setScanOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-bold"><QrCode size={16} />Scan code</button>
        <button type="button" onClick={grantDoctorAccess} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Grant access</button>
      </div>
      {doctorPreview && <p className="mt-3 rounded-lg bg-success/5 p-3 text-sm text-success">Code verified for {doctorPreview.profile.fullName} · {doctorPreview.profile.specialization}.</p>}
      {doctorCode && !doctorPreview && <p className="mt-3 text-xs text-ink/45">Code has not been verified yet. It may be expired or invalid.</p>}
      {grantError && <p role="alert" className="mt-3 text-sm text-error">{grantError}</p>}
      <p className="mt-3 text-xs text-ink/50">Preview access is browser-local and is not server-enforced. Revoking removes the doctor’s preview access on this device.</p>
      <div className="mt-5 grid gap-3">
        {doctorGrants.filter((grant) => grant.patientName === profile.name).map((grant) => <article key={grant.id} className="flex flex-col gap-3 rounded-lg border border-line p-4 sm:flex-row sm:items-center">
          <div className="flex-1"><p className="font-bold">{grant.doctorName}</p><p className="mt-1 text-xs text-ink/50">Doctor profile code · {grant.status}</p></div>
          {grant.status === 'Active' ? <button type="button" onClick={() => setDoctorGrants(doctorGrants.map((item) => item.id === grant.id ? { ...item, status: 'Revoked' } : item))} className="h-9 rounded-lg border border-error px-3 text-xs font-bold text-error">Revoke doctor access</button> : <span className="text-xs text-ink/45">Access revoked</span>}
        </article>)}
      </div>
    </section>
    <div className="mt-7 grid gap-4">{items.map((item) => <article key={item.id} className="grid gap-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-[1fr_auto] sm:items-center"><div><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><HeartPulse size={16} /></span><h2 className="font-extrabold">{item.hospital}</h2><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Active' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{item.status}</span></div><p className="mt-3 text-sm text-ink/55">{item.scope}</p><p className="mt-2 text-xs font-bold">Access until {item.expires}</p></div>{item.status === 'Active' ? <button type="button" onClick={() => setRevoking(item)} className="h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Revoke access</button> : <span className="text-xs text-ink/45">Access ended</span>}</article>)}</div>
    {items.length === 0 && <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No active sharing</p><p className="mt-2 text-sm text-ink/55">Share limited access when you want a hospital to request your records.</p></div>}
    {open && <Modal title="Share access" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Hospital name<input required name="hospital" className={field} /></label><label className="text-sm font-bold">Records to share<select name="scope" className={field}><option>Lab results and prescriptions</option><option>All medical records</option><option>Consultations only</option><option>Selected records</option></select></label><label className="text-sm font-bold">Access expires on<input required min={todayDate} type="date" name="expires" className={field} /></label><p className="rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55">A frontend-only preview entry will be created. Patient approval and backend permission controls are not connected yet.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Create preview entry</button></form></Modal>}
    {scanOpen && <Modal title="Scan doctor profile code" onClose={() => setScanOpen(false)}><QrScanner instructions="Allow camera access and hold the doctor’s five-minute profile QR code inside the frame." onScan={(code) => { setDoctorCode(code); setGrantError(''); setScanOpen(false) }} /></Modal>}
    {revoking && <Modal title="Revoke access" onClose={() => setRevoking(null)}><p className="text-sm leading-6 text-ink/60">End the preview access entry for <strong>{revoking.hospital}</strong>? This action cannot be restored; create a new entry if needed.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRevoking(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">Keep access</button><button type="button" onClick={() => { setItems(items.map((item) => item.id === revoking.id ? { ...item, status: 'Revoked' } : item)); setRevoking(null) }} className="h-10 rounded-xl bg-error px-4 text-sm font-bold text-white">Confirm revoke</button></div></Modal>}
  </>
}
