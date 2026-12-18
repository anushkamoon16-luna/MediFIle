import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Activity, CalendarDays, Check, Download, Eye, FileText, HeartPulse, Pencil, Plus, QrCode, RefreshCw, Search, ShieldAlert, Trash2, Users, X } from 'lucide-react'
import { QrScanner } from '@/components/QrScanner'
import { formatAppointmentTime, localDate, localDateFromDate, type Appointment } from '@/lib/appointments'
import { hoursThroughLocalDate } from '@/lib/accessDuration'
import { type MedicalRecord } from '@/lib/medicalRecordTypes'
import { medicationIsDue } from '@/lib/medicationSchedule'
import { cancelPatientAppointment, createPatientAppointment, listPatientAppointments, listVerifiedHospitals } from '@/services/appointmentService'
import { createAllergy, createCondition, createMedicalHistory, createMedicalRecord, createMedication, createSymptomEntry, deleteAllergy, deleteCondition, deleteFamilyMember, deleteMedicalHistory, deleteMedicalRecord, deleteMedication, deleteSymptomEntry, getRecordSignedUrl, getSymptomAttachmentUrl, listAllergies, listConditions, listDailySymptoms, listFamilyMembers, listMedicalHistory, listMedicalRecords, listMedications, listNotifications, listSymptomEntries, markAllNotificationsRead, markNotificationRead, saveFamilyMember, updateCondition, updateMedicalHistory, updateMedication, updateMedicationActive, updateMedicalRecord } from '@/services/patientDataService'
import { getPatientProfile, savePatientProfile, uploadPatientAvatar, type PatientProfile } from '@/services/profileService'
import { requestSignInEmailChange } from '@/services/authService'
import { approveAccessRequest, createFamilyMemberShareToken, createShareToken, grantDoctorAccess, listDoctorPermissions, listHospitalPermissions, listPatientAccessRequests, rejectAccessRequest, resolveShare, revokeDoctorPermission, revokeHospitalPermission, revokeShareToken } from '@/services/sharingService'

function Modal({ title, onClose, children }: { title: string, onClose: () => void, children: ReactNode }) {
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/35 p-4" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section role="dialog" aria-modal="true" aria-labelledby="modal-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-6">
      <div className="flex items-center justify-between"><h2 id="modal-title" className="text-lg font-extrabold">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Close dialog"><X size={18} /></button></div>
      <div className="mt-5">{children}</div>
    </section>
  </div>
}

const field = 'mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-accent'
const todayDate = localDate(0)
const moduleLoadTime = Date.now()

function recordType(category: string) {
  if (category === 'prescription') return 'Prescription'
  if (category === 'blood_test') return 'Test report'
  if (category === 'xray') return 'Imaging report'
  return 'Other'
}

function historyCategory(type: string) {
  return type === 'family_history'
    ? 'Family history'
    : `${type[0]?.toUpperCase() ?? ''}${type.slice(1)}`
}

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function RecordsManager() {
  const [records, setRecords] = useState<MedicalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MedicalRecord | null>(null)
  const [selected, setSelected] = useState<MedicalRecord | null>(null)
  const [recordError, setRecordError] = useState('')
  const [fileError, setFileError] = useState('')
  const [familyMembers, setFamilyMembers] = useState<Awaited<ReturnType<typeof listFamilyMembers>>>([])
  useEffect(() => {
    let active = true
    listFamilyMembers()
      .then((members) => { if (active) setFamilyMembers(members) })
      .catch((cause) => { if (active) setRecordError(cause instanceof Error ? cause.message : 'Could not load family profiles.') })
    listMedicalRecords()
      .then((rows) => {
        if (!active) return
        setRecords(rows.map((row) => ({
          id: row.id,
          date: row.record_date,
          type: recordType(row.category),
          description: row.title,
          doctor: row.provider_name ?? 'Not specified',
          status: row.verification_status,
          filePath: row.file_path,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
        })))
      })
      .catch((cause) => setRecordError(cause instanceof Error ? cause.message : 'Could not load medical records.'))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const visible = records.filter((record) =>
    (category === 'All' || record.type === category)
    && `${record.description} ${record.doctor} ${record.type}`.toLowerCase().includes(search.toLowerCase()))
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new window.FormData(event.currentTarget)
    const file = event.currentTarget.querySelector<HTMLInputElement>('input[name="attachment"]')?.files?.[0]
    try {
      const input = {
        date: String(data.get('date')),
        type: String(data.get('type')),
        description: String(data.get('description')),
        provider: String(data.get('doctor')),
        file: file?.name ? file : undefined,
      }
      if (editing) await updateMedicalRecord(String(editing.id), input)
      else await createMedicalRecord({
        ...input,
        familyMemberId: String(data.get('familyMemberId') || '') || null,
      })
      const rows = await listMedicalRecords()
      setRecords(rows.map((row) => ({
        id: row.id,
        date: row.record_date,
        type: recordType(row.category),
        description: row.title,
        doctor: row.provider_name ?? 'Not specified',
        status: row.verification_status,
        filePath: row.file_path,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
      })))
      setRecordError('')
      setOpen(false)
      setEditing(null)
    } catch (cause) {
      setRecordError(cause instanceof Error ? cause.message : 'Could not save this medical record.')
    }
  }
  function closeForm() {
    setOpen(false)
    setEditing(null)
  }
  async function openAttachment(record: MedicalRecord) {
    if (!record.filePath) return
    try {
      const { signedUrl } = await getRecordSignedUrl(String(record.id))
      const link = document.createElement('a')
      link.href = signedUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
      setFileError('')
    } catch (cause) {
      setFileError(cause instanceof Error ? cause.message : 'Could not open this private file.')
    }
  }
  return <>
    <PageHeader title="Medical Records" subtitle="View, add, edit and manage your medical records." action="Add record" onAdd={() => { setEditing(null); setOpen(true) }} />
    {recordError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{recordError}</p>}
    {fileError && <p role="alert" className="mt-3 rounded-lg bg-error/5 p-3 text-sm text-error">{fileError}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading records...</p>}
    <label className="relative mt-7 block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" size={18} /><span className="sr-only">Search records</span><input value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-accent" placeholder="Search records..." /></label>
    <div className="mt-4 flex gap-2 overflow-x-auto">{['All', 'Prescription', 'Test report'].map((item) => <button type="button" key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${category === item ? 'bg-accent-dark text-white' : 'border border-line bg-white text-ink/60'}`}>{item}</button>)}</div>
    <div className="mt-5 overflow-hidden rounded-xl border border-line bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-line text-xs text-ink/55"><th className="px-5 py-4">Date</th><th className="px-5 py-4">Type</th><th className="px-5 py-4">Description</th><th className="px-5 py-4">Doctor</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Actions</th></tr></thead><tbody>{visible.map((record) => <tr key={record.id} className="border-b border-line last:border-0"><td className="px-5 py-4 text-sm">{record.date}</td><td className="px-5 py-4"><span className="rounded-md bg-[#EEF4FF] px-2 py-1 text-xs font-bold text-[#3973C6]">{record.type}</span></td><td className="px-5 py-4 text-sm font-semibold">{record.description}</td><td className="px-5 py-4 text-sm text-ink/65">{record.doctor}</td><td className="px-5 py-4"><span className="rounded-md bg-surface px-2 py-1 text-xs font-bold text-ink/55">{record.status}</span></td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => setSelected(record)} aria-label={`View ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><Eye size={15} /></button><button type="button" onClick={() => { setEditing(record); setOpen(true) }} aria-label={`Edit ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><Pencil size={15} /></button><button type="button" onClick={() => void deleteMedicalRecord(String(record.id)).then(() => setRecords((items) => items.filter((row) => row.id !== record.id))).catch((cause) => setRecordError(cause instanceof Error ? cause.message : 'Could not delete record.'))} aria-label={`Delete ${record.description}`} className="grid h-9 w-9 place-items-center rounded-lg text-error hover:bg-error/10"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div></div>
    {open && <Modal title={editing ? 'Edit medical record' : 'Add medical record'} onClose={closeForm}><form onSubmit={save} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={editing?.date ?? todayDate} className={field} /></label><label className="text-sm font-bold">Type<select name="type" defaultValue={editing?.type ?? 'Test report'} className={field}><option>Test report</option><option>Consultation</option><option>Prescription</option><option>Imaging report</option><option>Other</option></select></label>{!editing && familyMembers.length > 0 && <label className="text-sm font-bold sm:col-span-2">Record belongs to<select name="familyMemberId" defaultValue="" className={field}><option value="">My profile</option>{familyMembers.map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select></label>}<label className="text-sm font-bold sm:col-span-2">Description<input required name="description" defaultValue={editing?.description ?? ''} className={field} /></label><label className="text-sm font-bold sm:col-span-2">Doctor or provider<input required name="doctor" defaultValue={editing?.doctor === 'Not specified' ? '' : editing?.doctor ?? ''} className={field} /></label><label className="text-sm font-bold sm:col-span-2">{editing?.filePath ? 'Replace attached report, prescription, photo, or PDF' : 'Attach report, prescription, photo, or PDF'}<input type="file" name="attachment" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-2 block w-full text-sm" /></label>{editing?.filePath && <p className="text-xs text-ink/55 sm:col-span-2">Leave the file picker empty to keep the current attachment.</p>}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Attachments are stored in your private MediFile storage.</p><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">{editing ? 'Save changes' : 'Save record'}</button></form></Modal>}
    {selected && <Modal title={selected.description} onClose={() => setSelected(null)}><div className="grid gap-3 text-sm"><p><b>Date:</b> {selected.date}</p><p><b>Type:</b> {selected.type}</p><p><b>Doctor:</b> {selected.doctor}</p><p><b>Status:</b> {selected.status}</p>{selected.filePath && <button type="button" onClick={() => void openAttachment(selected)} className="h-10 rounded-lg border border-line text-sm font-bold">Open private attachment</button>}<button type="button" onClick={() => downloadText(`${selected.description.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`, `MediFile medical record details\nDescription: ${selected.description}\nDate: ${selected.date}\nType: ${selected.type}\nProvider: ${selected.doctor}\nStatus: ${selected.status}\n\nThis file contains record details only. It is not the original medical document.`)} className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-bold"><Download size={16} /> Download record details</button></div></Modal>}
  </>
}

export function DashboardOverview() {
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [records, setRecords] = useState<MedicalRecord[] | null>(null)
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [familyCount, setFamilyCount] = useState<number | null>(null)
  const [activeShareCount, setActiveShareCount] = useState<number | null>(null)
  const [symptomCount, setSymptomCount] = useState<number | null>(null)
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.allSettled([
      getPatientProfile(),
      listMedicalRecords(),
      listPatientAppointments(),
      listFamilyMembers(),
      listDailySymptoms(),
      listHospitalPermissions(),
      listDoctorPermissions(),
    ])
      .then(([patientResult, recordsResult, appointmentsResult, familyResult, symptomsResult, hospitalSharesResult, doctorSharesResult]) => {
        if (!active) return
        const errors: string[] = []
        const addError = (label: string, reason: unknown) => {
          errors.push(`${label}: ${reason instanceof Error ? reason.message : 'Could not load this information.'}`)
        }

        if (patientResult.status === 'fulfilled') setProfile(patientResult.value)
        else addError('Profile', patientResult.reason)

        if (recordsResult.status === 'fulfilled') {
          setRecords(recordsResult.value.map((row) => ({
            id: row.id,
            date: row.record_date,
            type: row.category === 'prescription' ? 'Prescription' : row.category === 'blood_test' ? 'Test report' : 'Other',
            description: row.title,
            doctor: row.provider_name ?? 'Not specified',
            status: row.verification_status,
          })))
        } else addError('Medical records', recordsResult.reason)

        if (appointmentsResult.status === 'fulfilled') setAppointments(appointmentsResult.value)
        else addError('Appointments', appointmentsResult.reason)

        if (familyResult.status === 'fulfilled') setFamilyCount(familyResult.value.length)
        else addError('Family profiles', familyResult.reason)

        if (symptomsResult.status === 'fulfilled') setSymptomCount(symptomsResult.value.length)
        else addError('Symptoms', symptomsResult.reason)

        if (hospitalSharesResult.status === 'fulfilled' && doctorSharesResult.status === 'fulfilled') {
          setActiveShareCount(
            hospitalSharesResult.value.filter((share: { status: string }) => share.status === 'active').length
            + doctorSharesResult.value.filter((share: { revoked_at: string | null; expires_at: string }) => !share.revoked_at && new Date(share.expires_at) > new Date()).length,
          )
        } else {
          if (hospitalSharesResult.status === 'rejected') addError('Hospital shares', hospitalSharesResult.reason)
          if (doctorSharesResult.status === 'rejected') addError('Doctor shares', doctorSharesResult.reason)
        }

        setLoadError(errors.join(' '))
      })
    return () => { active = false }
  }, [])
  const upcomingAppointments = (appointments ?? []).filter((item) => item.patientProfileId === profile?.id
    && item.date >= localDate(0) && item.status !== 'Completed' && item.status !== 'Cancelled' && item.status !== 'Rejected')
  const recentRecords = [...(records ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const stats = [
    [records === null ? '—' : String(records.length), 'Medical records', '/app/records'],
    [activeShareCount === null ? '—' : String(activeShareCount), 'Active shares', '/app/shared-access'],
    [familyCount === null ? '—' : String(familyCount), 'Family profiles', '/app/family'],
    [appointments === null ? '—' : String(upcomingAppointments.length), 'Upcoming visits', '/app/appointments'],
    [symptomCount === null ? '—' : String(symptomCount), 'Recent symptoms', '/app/symptoms'],
  ]
  return <>
    <div><h1 className="text-2xl font-extrabold">{profile ? `Good morning, ${profile.name.split(' ')[0]}` : 'Your MediFile dashboard'}</h1><p className="mt-1 text-sm text-ink/55">Here is a summary of your health account.</p></div>
    {loadError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">Some dashboard information could not be loaded. {loadError}</p>}
    <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {stats.map(([value, label, path]) => <Link key={label} to={path} className="rounded-xl border border-line bg-white p-5 transition hover:border-accent"><p className="text-2xl font-extrabold">{value}</p><p className="mt-2 text-sm font-bold">{label}</p></Link>)}
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_.6fr]">
      <div className="rounded-xl border border-line bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Recent medical records</h2><Link to="/app/records" className="text-xs font-bold text-accent-dark">View all</Link></div>{recentRecords.map((record) => <div key={record.id} className="mt-4 flex items-center gap-3 border-t border-line pt-4"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><FileText size={16} /></span><div className="flex-1"><p className="text-sm font-bold">{record.description}</p><p className="mt-1 text-xs text-ink/45">{record.type} · {record.doctor}</p></div><p className="text-xs text-ink/45">{record.date}</p></div>)}{records === null ? <p className="mt-4 text-sm text-ink/55">Medical records are unavailable.</p> : recentRecords.length === 0 && <p className="mt-4 text-sm text-ink/55">New records will appear here.</p>}</div>
      <Link to="/app/card" className="rounded-xl border border-line bg-white p-5"><h2 className="font-extrabold">MediFile card</h2><div className="mt-5 rounded-xl bg-accent-dark p-5 text-white"><div className="grid h-16 w-16 place-items-center rounded-xl bg-white text-accent-dark"><QrCode size={34} /></div><p className="mt-6 text-sm font-bold">{profile?.name ?? 'Your MediFile account'}</p><p className="mt-1 text-xs text-white/60">Temporary QR code · refreshes every 5 minutes</p><p className="mt-4 text-xs font-bold">Open card to share</p></div></Link>
    </div>
  </>
}

export function ProfilePage({ onNameChange }: { onNameChange: (name: string) => void }) {
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [saved, setSaved] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarSaving, setAvatarSaving] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const [newSignInEmail, setNewSignInEmail] = useState('')
  const [emailChangeBusy, setEmailChangeBusy] = useState(false)
  const [emailChangeError, setEmailChangeError] = useState('')
  const [emailChangeNotice, setEmailChangeNotice] = useState('')
  useEffect(() => {
    if (!avatarPreviewUrl) return
    return () => URL.revokeObjectURL(avatarPreviewUrl)
  }, [avatarPreviewUrl])
  useEffect(() => {
    let active = true
    getPatientProfile().then((result) => {
      if (!active) return
      setProfile(result)
      setAvatarUrl(result.avatarUrl)
    })
      .catch((cause) => setProfileError(cause instanceof Error ? cause.message : 'Could not load your profile.'))
    return () => { active = false }
  }, [])
  async function saveAvatar() {
    if (!avatarFile) return
    setAvatarSaving(true)
    setAvatarError('')
    try {
      const savedAvatar = await uploadPatientAvatar(avatarFile)
      setAvatarUrl(savedAvatar.url)
      setAvatarPreviewUrl(null)
      setAvatarFile(null)
      setProfile((current) => current ? { ...current, avatarUrl: savedAvatar.url } : current)
    } catch (cause) {
      setAvatarError(cause instanceof Error ? cause.message : 'Could not save your profile photo.')
    } finally {
      setAvatarSaving(false)
    }
  }
  async function changeSignInEmail() {
    const email = newSignInEmail.trim().toLowerCase()
    if (!email || email === profile?.authEmail.trim().toLowerCase()) {
      setEmailChangeError('Enter a different sign-in email address.')
      return
    }
    setEmailChangeBusy(true)
    setEmailChangeError('')
    setEmailChangeNotice('')
    try {
      await requestSignInEmailChange(email)
      setEmailChangeNotice('Follow the confirmation email instructions to finish changing your sign-in email. Your current sign-in email remains active until then.')
      setNewSignInEmail('')
    } catch (cause) {
      setEmailChangeError(cause instanceof Error ? cause.message : 'Could not request a sign-in email change.')
    } finally {
      setEmailChangeBusy(false)
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = {
      name: String(data.get('name')).trim(),
      dob: String(data.get('dob')),
      phone: String(data.get('phone')).trim(),
      email: String(data.get('email')).trim(),
      bloodGroup: String(data.get('bloodGroup')),
      height: String(data.get('height')),
      weight: String(data.get('weight')),
    }
    try {
      await savePatientProfile(next)
      setProfile({ ...next, id: profile?.id ?? '', authEmail: profile?.authEmail ?? '', avatarUrl })
      onNameChange(next.name)
      setSaved(true)
      setProfileError('')
      window.setTimeout(() => setSaved(false), 2500)
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Could not save your profile.')
    }
  }
  if (!profile) return <>{profileError && <p role="alert" className="rounded-lg bg-error/5 p-3 text-sm text-error">{profileError}</p>}{!profileError && <p role="status" className="text-sm text-ink/55">Loading your profile...</p>}</>
  return <><div><h1 className="text-2xl font-extrabold">Profile</h1><p className="mt-1 text-sm text-ink/55">Manage your personal and health details.</p></div>
    <form onSubmit={submit} className="mt-7 grid gap-5 lg:grid-cols-[260px_1fr]"><aside className="rounded-xl border border-line bg-white p-6 text-center"><div className="mx-auto grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-accent-dark text-2xl font-extrabold text-white">{avatarPreviewUrl || avatarUrl ? <img src={avatarPreviewUrl ?? avatarUrl ?? ''} alt="Profile photo" className="h-full w-full object-cover" /> : profile.name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'}</div><p className="mt-4 font-extrabold">{profile.name}</p><p className="mt-1 text-xs text-ink/45">{profile.email}</p><label className="mt-5 flex h-10 cursor-pointer items-center justify-center rounded-xl border border-line text-sm font-bold">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const file = event.currentTarget.files?.[0]; setAvatarError(''); if (!file) return; if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setAvatarError('Choose a JPEG, PNG, or WebP profile photo.'); event.currentTarget.value = ''; return } if (file.size > 2 * 1024 * 1024) { setAvatarError('Profile photos must be 2 MB or smaller.'); event.currentTarget.value = ''; return } setAvatarFile(file); setAvatarPreviewUrl(URL.createObjectURL(file)) }} /></label>{avatarFile && <button type="button" disabled={avatarSaving} onClick={() => void saveAvatar()} className="mt-3 h-10 w-full rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50">{avatarSaving ? 'Saving photo…' : 'Save photo'}</button>}{avatarError && <p role="alert" className="mt-2 text-xs font-bold text-error">{avatarError}</p>}<p className="mt-2 text-xs text-ink/45">Photos are saved privately to your MediFile account.</p></aside>
      <div className="rounded-xl border border-line bg-white p-5 sm:p-7"><div className="flex items-center justify-between"><h2 className="font-extrabold">Personal information</h2>{saved && <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><Check size={14} /> Saved</span>}</div>{profileError && <p role="alert" className="mt-3 text-sm text-error">{profileError}</p>}<div className="mt-5 grid gap-5 sm:grid-cols-2"><label className="text-sm font-bold">Full name<input name="name" required defaultValue={profile.name} className={field} /></label><label className="text-sm font-bold">Date of birth<input name="dob" type="date" defaultValue={profile.dob} className={field} /></label><label className="text-sm font-bold">Age<input type="number" readOnly value={profile.dob ? getAge(profile.dob) : ''} className={`${field} bg-surface`} /></label><label className="text-sm font-bold">Blood group<select name="bloodGroup" defaultValue={profile.bloodGroup || 'O+'} className={field}><option>O+</option><option>O-</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option></select></label><label className="text-sm font-bold">Height (cm)<input name="height" type="number" min="30" defaultValue={profile.height} className={field} /></label><label className="text-sm font-bold">Weight (kg)<input name="weight" type="number" min="1" step="0.1" defaultValue={profile.weight} className={field} /></label><label className="text-sm font-bold">Phone<input name="phone" type="tel" defaultValue={profile.phone} className={field} /></label><label className="text-sm font-bold">Contact email<input name="email" type="email" defaultValue={profile.email} className={field} /></label></div><button type="submit" className="mt-6 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Save profile</button><section className="mt-7 border-t border-line pt-5"><h3 className="font-extrabold">Sign-in email</h3><p className="mt-2 text-sm text-ink/55">Current sign-in email: {profile.authEmail || 'Not available'}. A change takes effect after you confirm the email instructions.</p><div className="mt-4 flex flex-col gap-3 sm:flex-row"><input type="email" autoComplete="email" value={newSignInEmail} onChange={(event) => setNewSignInEmail(event.target.value)} aria-label="New sign-in email" placeholder="New sign-in email" className="h-11 flex-1 rounded-xl border border-line px-3 text-sm" /><button type="button" disabled={emailChangeBusy || !newSignInEmail.trim()} onClick={() => void changeSignInEmail()} className="h-11 rounded-xl border border-line px-4 text-sm font-bold disabled:opacity-50">{emailChangeBusy ? 'Sending…' : 'Send confirmation email'}</button></div>{emailChangeError && <p role="alert" className="mt-3 text-sm text-error">{emailChangeError}</p>}{emailChangeNotice && <p role="status" className="mt-3 text-sm text-success">{emailChangeNotice}</p>}</section></div>
    </form></>
}

type FamilyMember = {
    id: string
    name: string
    relation: string
    dateOfBirth: string
    gender: string
    records: number
    healthStatus: string
    allergies: string
    medications: string
    conditions: string
    medicalHistory: string
    symptoms: string
}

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
    const [members, setMembers] = useState<FamilyMember[]>([])
    const [shareCodes, setShareCodes] = useState<Record<string, { token: string; expiresAt: number }>>({})
    const [open, setOpen] = useState(false)
    const [editing, setEditing] = useState<FamilyMember | null>(null)
    const [removing, setRemoving] = useState<FamilyMember | null>(null)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)

    useEffect(() => {
      let active = true
      listFamilyMembers()
        .then((rows) => {
          if (!active) return
          setMembers(rows.map((row) => ({
            id: row.id,
            name: row.full_name,
            relation: row.relationship,
            dateOfBirth: row.dob,
            gender: row.gender === 'male' ? 'Male' : row.gender === 'female' ? 'Female' : row.gender === 'prefer_not_to_say' ? 'Prefer not to say' : 'Non-binary',
            records: row.records,
            healthStatus: row.health_status ?? '',
            allergies: row.allergies_summary ?? '',
            medications: row.medications_summary ?? '',
            conditions: row.conditions_summary ?? '',
            medicalHistory: row.medical_history_summary ?? '',
            symptoms: row.symptoms_summary ?? '',
          })))
        })
        .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load family profiles.') })
        .finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [])

    function closeForm() {
      setOpen(false)
      setEditing(null)
    }

    async function save(event: React.FormEvent<HTMLFormElement>) {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      try {
        const row = await saveFamilyMember({
        id: editing?.id,
        name: String(data.get('name')).trim(),
        relation: String(data.get('relation')),
        dateOfBirth: String(data.get('dateOfBirth')),
        gender: String(data.get('gender')),
        healthStatus: String(data.get('healthStatus')),
        allergies: String(data.get('allergies')).trim(),
        medications: String(data.get('medications')).trim(),
        conditions: String(data.get('conditions')).trim(),
        medicalHistory: String(data.get('medicalHistory')).trim(),
        symptoms: String(data.get('symptoms')).trim(),
        })
        const member: FamilyMember = {
          id: row.id,
          name: row.full_name,
          relation: row.relationship,
          dateOfBirth: row.dob,
          gender: row.gender === 'male' ? 'Male' : row.gender === 'female' ? 'Female' : row.gender === 'prefer_not_to_say' ? 'Prefer not to say' : 'Non-binary',
          records: editing?.records ?? 0,
          healthStatus: row.health_status ?? '',
          allergies: row.allergies_summary ?? '',
          medications: row.medications_summary ?? '',
          conditions: row.conditions_summary ?? '',
          medicalHistory: row.medical_history_summary ?? '',
          symptoms: row.symptoms_summary ?? '',
        }
        setMembers((current) => editing
          ? current.map((item) => item.id === editing.id ? member : item)
          : [...current, member])
        setError('')
        closeForm()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not save this family profile.')
      }
    }

    async function removeMember() {
      if (!removing) return
      try {
        await deleteFamilyMember(removing.id)
        setMembers((current) => current.filter((member) => member.id !== removing.id))
        setRemoving(null)
        setError('')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not remove this family profile.')
      }
    }

    async function createMemberShareCode(member: FamilyMember) {
      try {
        const code = await createFamilyMemberShareToken(member.id)
        setShareCodes((current) => ({ ...current, [member.id]: code }))
        setError('')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not create a family member share code.')
      }
    }

    async function revokeMemberShareCode(memberId: string) {
      const current = shareCodes[memberId]
      if (!current) return
      try {
        await revokeShareToken(current.token)
        setShareCodes((codes) => {
          const next = { ...codes }
          delete next[memberId]
          return next
        })
        setError('')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not revoke the family member share code.')
      }
    }

    async function copyMemberShareLink(memberId: string) {
      const current = shareCodes[memberId]
      if (!current) return
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/share/patient/${current.token}`)
        setError('')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not copy the family member share link.')
      }
    }

    return <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-extrabold">Family profiles</h1><p className="mt-1 text-sm text-ink/55">Manage dependant profiles separately from your own health record.</p></div>
        <button type="button" onClick={() => { setEditing(null); setOpen(true) }} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> Add family member</button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
      <div className="mt-5 rounded-xl border border-warning/30 bg-warning/5 p-4 text-sm leading-6 text-ink/65">
        Family profiles are saved to your account. Adding a profile does not grant another person access to their records; manage only people you are authorised to represent.
      </div>
      {loading ? <p role="status" className="mt-5 text-sm text-ink/55">Loading family profiles...</p> : members.length === 0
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
              <p><b>Medical history:</b> {member.medicalHistory || 'Not recorded'}</p>
              <p><b>Symptoms:</b> {member.symptoms || 'Not recorded'}</p>
            </div>
            {age >= 18 && <p className="mt-3 rounded-lg bg-warning/5 p-3 text-xs leading-5 text-ink/55">For an adult family member, share information only when you have their permission or legal authority.</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => { setEditing(member); setOpen(true) }} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-line text-xs font-bold"><Pencil size={14} /> Edit profile</button>
              <button type="button" onClick={() => setRemoving(member)} className="h-9 rounded-lg border border-error/30 px-3 text-xs font-bold text-error">Remove</button>
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <button type="button" onClick={() => void createMemberShareCode(member)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white"><QrCode size={14} />Generate share code</button>
              {shareCodes[member.id] && <div className="mt-3 grid gap-3 rounded-lg bg-surface p-3 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0"><p className="text-xs font-bold">Only {member.name}’s profile</p><p className="mt-1 break-all font-mono text-xs">{shareCodes[member.id].token}</p><p className="mt-1 text-[11px] text-ink/50">Expires {new Date(shareCodes[member.id].expiresAt).toLocaleTimeString()}</p><div className="mt-2 flex gap-2"><button type="button" onClick={() => void copyMemberShareLink(member.id)} className="text-xs font-bold text-accent-dark">Copy link</button><button type="button" onClick={() => void revokeMemberShareCode(member.id)} className="text-xs font-bold text-error">Revoke</button></div></div>
                <QRCodeSVG value={`${window.location.origin}/share/patient/${shareCodes[member.id].token}`} size={104} />
              </div>}
              <p className="mt-2 text-[11px] leading-4 text-ink/50">Hospitals must still request access; you approve it separately. The code does not include your own health information.</p>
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
          <label className="text-sm font-bold sm:col-span-2">Medical history<textarea name="medicalHistory" defaultValue={editing?.medicalHistory ?? ''} placeholder="Previous illnesses, surgeries, and relevant medical history" className={`${field} h-20 py-3`} /></label>
          <label className="text-sm font-bold sm:col-span-2">Symptoms<textarea name="symptoms" defaultValue={editing?.symptoms ?? ''} placeholder="Current or recurring symptoms" className={`${field} h-20 py-3`} /></label>
          <label className="flex items-start gap-3 text-sm leading-5 text-ink/65 sm:col-span-2"><input required type="checkbox" className="mt-1 h-4 w-4 accent-[#5B1343]" /><span>I confirm I am the legal guardian or authorised caregiver for this person.</span></label>
          <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white sm:col-span-2">{editing ? 'Save changes' : 'Add family member'}</button>
        </form>
      </Modal>}
      {removing && <Modal title="Remove family profile" onClose={() => setRemoving(null)}>
        <p className="text-sm leading-6 text-ink/60">Remove <strong>{removing.name}</strong> from your family profiles? This does not delete any medical records.</p>
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRemoving(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">Keep profile</button><button type="button" onClick={removeMember} className="h-10 rounded-xl bg-error px-4 text-sm font-bold text-white">Remove</button></div>
      </Modal>}
    </>
}

export function MediFileCardPage() {
  const [copied, setCopied] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [shareCode, setShareCode] = useState('')
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(moduleLoadTime)
  const [profile, setProfile] = useState<PatientProfile | null>(null)

  async function rotateCode() {
    try {
      const [token, patient] = await Promise.all([createShareToken('patient'), getPatientProfile()])
      setShareCode(token.token)
      setExpiresAt(token.expiresAt)
      setProfile(patient)
      setCopyError('')
    } catch (cause) {
      setCopyError(cause instanceof Error ? cause.message : 'Could not create a secure sharing link.')
    }
  }

  useEffect(() => {
    void rotateCode()
    const rotation = window.setInterval(() => void rotateCode(), 5 * 60 * 1000)
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearInterval(rotation)
      window.clearInterval(clock)
    }
  }, [])

  async function copy() {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/share/patient/${shareCode}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyError('Clipboard access is unavailable. You can select and copy the code above.')
    }
  }

  async function copyCode() {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(shareCode)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      setCopyError('Clipboard access is unavailable. You can select and copy the code above.')
    }
  }

  const remainingSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  const remainingTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`

  const shareUrl = shareCode ? `${window.location.origin}/share/patient/${shareCode}` : 'MediFile'
  if (!profile) return <>{copyError && <p role="alert" className="text-sm text-error">{copyError}</p>}{!copyError && <p role="status" className="text-sm text-ink/55">Creating secure MediFile card...</p>}</>
  return <>
    <div>
      <h1 className="text-2xl font-extrabold">MediFile Card</h1>
      <p className="mt-1 text-sm text-ink/55">Share your temporary code, QR, or link with an approved hospital.</p>
    </div>
    <div className="mt-7 grid gap-5 lg:grid-cols-[420px_1fr]">
      <div className="rounded-2xl bg-accent-dark p-7 text-white">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-extrabold"><HeartPulse size={20} /> MediFile</span>
          <span className="rounded-md border border-white/20 px-2 py-1 text-[10px] font-bold">PATIENT</span>
        </div>
        <div className="mt-8 flex items-end justify-between">
          <div>
            <p className="text-xl font-extrabold">{profile.name}</p>
            <p className="mt-2 text-sm text-white/65">{shareCode || 'Generating…'}</p>
          </div>
          <QRCodeSVG value={shareUrl} size={118} fgColor="#00050D" bgColor="#FFFFFF" />
        </div>
      </div>
      <div className="rounded-xl border border-line bg-white p-6">
        <p className="text-xs font-extrabold uppercase text-ink/45">Temporary share code</p>
        <p className="mt-3 break-all text-xl font-extrabold tracking-wider">{shareCode || 'Generating…'}</p>
        <p className="mt-3 text-sm font-bold">Refreshes in {remainingTime}</p>
        <p className="mt-3 text-sm leading-6 text-ink/55">Show the QR or code to an approved hospital. The link opens an access request; patient approval is still required before records can be accessed.</p>
        <label className="mt-4 block text-xs font-bold text-ink/55">Link to share with hospital
          <input readOnly value={shareCode ? shareUrl : ''} aria-label="Link to share with hospital" className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-xs font-normal text-ink" />
        </label>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={copyCode} disabled={!shareCode} className="h-11 rounded-xl border border-line px-5 text-sm font-bold disabled:opacity-50">{copiedCode ? 'Code copied' : 'Copy code'}</button>
          <button type="button" onClick={copy} disabled={!shareCode} className="h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white disabled:opacity-50">{copied ? 'Link copied' : 'Copy share link'}</button>
          <button type="button" onClick={rotateCode} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-bold"><RefreshCw size={16} /> Generate new QR</button>
          <button type="button" onClick={() => downloadText('medifile-card-details.txt', `MediFile Card\nName: ${profile.name}\nTemporary share code: ${shareCode}\nShare link: ${shareUrl}\nExpires in: ${remainingTime}\n\nPatient approval is required before records can be accessed.`)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-bold"><Download size={16} /> Download card details</button>
        </div>
        {copyError && <p role="alert" className="mt-3 text-xs font-bold text-error">{copyError}</p>}
      </div>
    </div>
  </>
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<Awaited<ReturnType<typeof listNotifications>>>([])
  const [selected, setSelected] = useState<(typeof notifications)[number] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listNotifications()
      .then((rows) => { if (active) setNotifications(rows) })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load notifications.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function markAllRead() {
    try {
      await markAllNotificationsRead()
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })))
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark notifications as read.')
    }
  }

  async function openNotification(item: (typeof notifications)[number]) {
    setSelected(item)
    if (item.read_at) return
    try {
      await markNotificationRead(item.id)
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((row) => row.id === item.id ? { ...row, read_at: readAt } : row))
      setSelected({ ...item, read_at: readAt })
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark this notification as read.')
    }
  }

  return <><div className="flex items-center justify-between"><div><h1 className="text-2xl font-extrabold">Notifications</h1><p className="mt-1 text-sm text-ink/55">Notifications from your MediFile account and care team.</p></div><button type="button" onClick={() => void markAllRead()} disabled={loading || notifications.every((item) => item.read_at)} className="text-sm font-bold text-accent-dark disabled:opacity-50">Mark all read</button></div>
    {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading notifications...</p>}
    {!loading && notifications.length === 0 && <p className="mt-7 rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink/55">No notifications yet.</p>}
    {notifications.length > 0 && <div className="mt-7 overflow-hidden rounded-xl border border-line bg-white">{notifications.map((item) => <button type="button" key={item.id} onClick={() => void openNotification(item)} className="flex w-full items-start gap-4 border-b border-line p-5 text-left last:border-0 hover:bg-[#FCFCFD]"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.read_at ? 'bg-line' : 'bg-accent'}`} /><div className="flex-1"><p className="text-sm font-extrabold">{item.title}</p><p className="mt-1 text-sm text-ink/55">{item.body}</p></div><p className="text-xs text-ink/45">{new Date(item.created_at).toLocaleString()}</p></button>)}</div>}
    {selected && <Modal title={selected.title} onClose={() => setSelected(null)}><p className="text-sm leading-6 text-ink/65">{selected.body}</p><p className="mt-4 text-xs text-ink/45">{new Date(selected.created_at).toLocaleString()}</p><button type="button" onClick={() => setSelected(null)} className="mt-5 h-10 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white">Close</button></Modal>}
  </>
}

export function AppointmentsPage() {
  const [items, setItems] = useState<Appointment[]>([])
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [hospitals, setHospitals] = useState<Array<{ id: string; name: string }>>([])
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    Promise.all([getPatientProfile(), listPatientAppointments(), listVerifiedHospitals()])
      .then(([patientProfile, appointments, verifiedHospitals]) => {
        if (!active) return
        setProfile(patientProfile)
        setItems(appointments)
        setHospitals(verifiedHospitals)
      })
      .catch((cause) => { if (active) setFormError(cause instanceof Error ? cause.message : 'Could not load patient appointments.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const visible = items

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) {
      setFormError('Patient profile is not available.')
      return
    }
    const data = new FormData(event.currentTarget)
    try {
      await createPatientAppointment({
        hospitalId: String(data.get('hospitalId')),
        concern: String(data.get('concern')).trim(),
        department: String(data.get('department')),
        date: String(data.get('date')),
        time: String(data.get('time')),
      })
      setItems(await listPatientAppointments())
      setFormError('')
      setOpen(false)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save this appointment request.')
    }
  }

  async function cancel(id: string | number) {
    try {
      await cancelPatientAppointment(id)
      setItems(await listPatientAppointments())
      setFormError('')
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not cancel this appointment.')
    }
  }

  return <>
    <PageHeader title="Appointments" subtitle="Book a visit with a hospital. The hospital reviews your request before sending it to a doctor." action="Book appointment" onAdd={() => setOpen(true)} />
    {formError && !open && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{formError}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading appointments...</p>}
    <div className="mt-7 grid gap-4 sm:grid-cols-2">{visible.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><CalendarDays size={19} /></span><h2 className="mt-5 font-extrabold">{item.concern}</h2><p className="mt-2 text-sm text-ink/55">{item.hospitalName} · {item.department}</p><p className="mt-2 text-sm text-ink/55">Doctor: {item.doctor}{item.acceptedBy ? ` · Accepted by ${item.acceptedBy}` : ''}</p><p className="mt-4 text-xs font-bold">{item.date} · {formatAppointmentTime(item.time)}</p><span className={`mt-3 inline-flex rounded-full px-2 py-1 text-xs font-bold ${item.status === 'Accepted' ? 'bg-success/10 text-success' : item.status === 'Cancelled' || item.status === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.status === 'Sent' ? 'Sent to doctor' : item.status}</span>{item.status === 'Pending' && <p className="mt-3 text-xs text-ink/55">Waiting for hospital review.</p>}{item.status === 'Pending' && <button type="button" onClick={() => void cancel(item.id)} className="mt-5 block text-xs font-bold text-error">Cancel appointment</button>}</article>)}</div>
    {!loading && visible.length === 0 && <div className="mt-7 rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink/55">No appointments yet. Book a visit to send a request to a hospital.</div>}
    {open && <Modal title="Book an appointment" onClose={() => { setOpen(false); setFormError('') }}><form onSubmit={add} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Reason for visit<input required name="concern" className={field} /></label><label className="text-sm font-bold">Hospital<select required name="hospitalId" className={field} defaultValue=""><option value="" disabled>Select a hospital</option>{hospitals.map((hospital) => <option key={hospital.id} value={hospital.id}>{hospital.name}</option>)}</select></label><label className="text-sm font-bold">Department<select name="department" className={field}><option>General</option><option>Cardiology</option><option>Neurology</option><option>Orthopedics</option><option>Emergency</option></select></label><label className="text-sm font-bold">Date<input required min={localDate(0)} type="date" name="date" defaultValue={localDate(1)} className={field} /></label><label className="text-sm font-bold">Time<input required type="time" name="time" className={field} /></label>{hospitals.length === 0 && <p className="text-sm text-error sm:col-span-2">No hospitals are currently available.</p>}{formError && <p role="alert" className="rounded-lg bg-error/5 p-3 text-sm text-error sm:col-span-2">{formError}</p>}<p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">This request first goes to the hospital for review. A doctor sees it only after the hospital sends it onward.</p><button disabled={hospitals.length === 0} type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Send request to hospital</button></form></Modal>}
  </>
}

function PageHeader({ title, subtitle, action, onAdd }: { title: string, subtitle: string, action?: string, onAdd?: () => void }) { return <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">{title}</h1><p className="mt-1 text-sm text-ink/55">{subtitle}</p></div>{action && onAdd && <button type="button" onClick={onAdd} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> {action}</button>}</div> }

type MedicationItem = {
  id: string
  name: string
  dosage: string
  quantity: string
  times: string[] | string
  frequency: string
  daysOfWeek: string[]
  active: boolean
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function medicationTimes(item: MedicationItem) {
  return Array.isArray(item.times) ? item.times : [item.times]
}

function medicationDays(item: MedicationItem) {
  return item.daysOfWeek?.length ? item.daysOfWeek : weekdays
}

function timesPerDay(frequency: string) {
  if (frequency === 'Twice a day') return 2
  if (frequency === 'Three times a day') return 3
  if (frequency === 'Four times a day') return 4
  return 1
}

export function MedicationsPage() {
  const [items, setItems] = useState<MedicationItem[]>([])
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<MedicationItem | null>(null)
  const [editing, setEditing] = useState<MedicationItem | null>(null)
  const [frequency, setFrequency] = useState('Once a day')
  const [selectedDays, setSelectedDays] = useState<string[]>(weekdays)
  const [reminderStatus, setReminderStatus] = useState('')

  useEffect(() => {
    let active = true
    listMedications()
      .then((rows) => { if (active) setItems(rows as MedicationItem[]) })
      .catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not load medications.') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    function checkReminders() {
      const now = new Date()
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const weekday = weekdays[now.getDay()]
      items.filter((item) => medicationIsDue(item, weekday, time)).forEach((item) => {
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

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const times = data.getAll('times').map(String)
    setSaving(true)
    try {
      const input = {
        name: String(data.get('name')).trim(),
        dosage: String(data.get('dosage')).trim(),
        quantity: String(data.get('quantity')).trim(),
        times,
        frequency: String(data.get('frequency')),
        daysOfWeek: selectedDays,
      }
      const item = editing
        ? await updateMedication(editing.id, input)
        : await createMedication(input)
      setItems((current) => editing
        ? current.map((row) => row.id === item.id ? item as MedicationItem : row)
        : [item as MedicationItem, ...current])
      setLoadError('')
      setOpen(false)
      setEditing(null)
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not save this medication.')
    } finally {
      setSaving(false)
    }
  }

  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold">Medications</h1><p className="mt-1 text-sm text-ink/55">Manage doses, days of the week and reminders.</p></div><div className="flex gap-2"><button type="button" onClick={() => void enableReminders()} className="h-11 rounded-xl border border-line px-4 text-sm font-bold">Enable reminders</button><button type="button" onClick={() => { setEditing(null); setFrequency('Once a day'); setSelectedDays(weekdays); setOpen(true) }} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white"><Plus className="mr-1 inline" size={16} /> Add medication</button></div></div>
    {reminderStatus && <p role="status" className="mt-4 rounded-lg bg-surface p-3 text-sm text-ink/65">{reminderStatus}</p>}
    {loadError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{loadError}</p>}
    <p className="mt-4 rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55">Browser reminders run while this page is open and notification permission is enabled. Background and locked-screen reminders require backend push notifications.</p>
    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><Activity size={19} /></span><button type="button" onClick={() => setSelected(item)} className="text-xs font-bold text-accent-dark">Open</button></div><h2 className="mt-5 font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">{item.dosage} · {item.quantity}</p><p className="mt-3 text-xs font-bold">{item.frequency}</p><p className="mt-2 text-xs text-ink/50">Days: {medicationDays(item).join(', ')}</p><div className="mt-3 flex flex-wrap gap-2">{medicationTimes(item).map((time, index) => <span key={`${item.id}-${index}`} className="rounded-full bg-surface px-2 py-1 text-xs font-bold">{formatAppointmentTime(time)}</span>)}</div><div className="mt-4 flex items-center justify-between border-t border-line pt-4"><span className="text-xs text-ink/50">{medicationTimes(item).length} reminder{medicationTimes(item).length === 1 ? '' : 's'} per dose cycle</span><button type="button" onClick={() => void updateMedicationActive(item.id, !item.active).then(() => setItems((current) => current.map((row) => row.id === item.id ? { ...row, active: !item.active } : row))).catch((cause) => setLoadError(cause instanceof Error ? cause.message : 'Could not update medication.'))} className={`rounded-md px-2 py-1 text-xs font-bold ${item.active ? 'bg-success/10 text-success' : 'bg-surface text-ink/45'}`}>{item.active ? 'Active' : 'Paused'}</button></div></article>)}</div>
    {open && <Modal title={editing ? 'Edit medication' : 'Add medication'} onClose={() => { setOpen(false); setEditing(null) }}><form onSubmit={save} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold sm:col-span-2">Medication name<input required name="name" defaultValue={editing?.name ?? ''} className={field} /></label><label className="text-sm font-bold">Dosage<input required name="dosage" placeholder="10 mg" defaultValue={editing?.dosage ?? ''} className={field} /></label><label className="text-sm font-bold">Quantity per dose<input required name="quantity" placeholder="1 tablet" defaultValue={editing?.quantity ?? ''} className={field} /></label><label className="text-sm font-bold sm:col-span-2">How often<select name="frequency" value={frequency} onChange={(event) => setFrequency(event.target.value)} className={field}><option>Once a day</option><option>Twice a day</option><option>Three times a day</option><option>Four times a day</option><option>Every other day</option><option>Weekly</option><option>As needed</option></select></label><fieldset className="sm:col-span-2"><legend className="text-sm font-bold">Days to take this medicine</legend><div className="mt-2 flex flex-wrap gap-2">{weekdays.map((day) => <button key={day} type="button" aria-pressed={selectedDays.includes(day)} onClick={() => setSelectedDays((current) => current.includes(day) ? current.filter((value) => value !== day) : [...current, day])} className={`rounded-full border px-3 py-2 text-xs font-bold ${selectedDays.includes(day) ? 'border-accent-dark bg-accent-dark text-white' : 'border-line text-ink/60'}`}>{day}</button>)}</div>{selectedDays.length === 0 && <p role="alert" className="mt-2 text-xs text-error">Select at least one day.</p>}</fieldset>{Array.from({ length: timesPerDay(frequency) }, (_, index) => <label key={index} className="text-sm font-bold">Dose {index + 1} reminder<input required type="time" name="times" defaultValue={medicationTimes(editing ?? { times: [], id: '', name: '', dosage: '', quantity: '', frequency: '', daysOfWeek: weekdays, active: true })[index] ?? ''} className={field} /></label>)}<button disabled={saving || selectedDays.length === 0} type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{saving ? 'Saving…' : 'Save medication schedule'}</button></form></Modal>}
    {selected && <Modal title={selected.name} onClose={() => setSelected(null)}><div className="grid gap-4 text-sm"><p><b>Dosage:</b> {selected.dosage}</p><p><b>Quantity per dose:</b> {selected.quantity}</p><p><b>Frequency:</b> {selected.frequency}</p><p><b>Days:</b> {medicationDays(selected).join(', ')}</p><div><b>Reminder times:</b><ul className="mt-2 list-inside list-disc">{medicationTimes(selected).map((time, index) => <li key={`${selected.id}-${index}`}>{formatAppointmentTime(time)}</li>)}</ul></div><button type="button" onClick={() => { setEditing(selected); setFrequency(selected.frequency); setSelectedDays(medicationDays(selected)); setSelected(null); setOpen(true) }} className="h-11 rounded-xl border border-line text-sm font-bold">Edit medication</button><button type="button" onClick={() => void deleteMedication(selected.id).then(() => { setItems((current) => current.filter((row) => row.id !== selected.id)); setSelected(null) }).catch((cause) => setLoadError(cause instanceof Error ? cause.message : 'Could not delete medication.'))} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete medication</button></div></Modal>}
  </>
}

export function AllergiesPage() {
  const [items, setItems] = useState<Array<{ id: string; name: string; reaction: string | null; severity: string | null }>>([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    listAllergies().then((rows) => { if (active) setItems(rows as typeof items) })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load allergies.') })
    return () => { active = false }
  }, [])
  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const item = await createAllergy({ name: String(data.get('name')).trim(), reaction: String(data.get('reaction')).trim(), severity: String(data.get('severity')) })
      setItems((current) => [item as typeof current[number], ...current])
      setError('')
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this allergy.')
    }
  }
  return <><PageHeader title="Allergies" subtitle="Track allergens and the reactions you experience." action="Add allergy" onAdd={() => setOpen(true)} />{error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}<div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-accent-dark"><ShieldAlert size={19} /></span><span className={`rounded-md px-2 py-1 text-xs font-bold ${item.severity === 'High' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.severity}</span></div><h2 className="mt-5 font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">Reaction: {item.reaction}</p><button type="button" onClick={() => void deleteAllergy(item.id).then(() => setItems((current) => current.filter((row) => row.id !== item.id))).catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not remove allergy.'))} className="mt-5 text-xs font-bold text-error">Remove</button></article>)}</div>{items.length === 0 && !error && <p className="mt-7 text-sm text-ink/55">No allergies have been recorded.</p>}{open && <Modal title="Add allergy" onClose={() => setOpen(false)}><form onSubmit={add} className="grid gap-4"><label className="text-sm font-bold">Allergen<input required name="name" placeholder="Peanuts, pollen, medicine..." className={field} /></label><label className="text-sm font-bold">Reaction<input required name="reaction" placeholder="Describe the reaction" className={field} /></label><label className="text-sm font-bold">Severity<select name="severity" className={field}><option>Moderate</option><option>High</option><option>Severe</option></select></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">Save allergy</button></form></Modal>}</>
}

export function ConditionsPage() {
  const [items, setItems] = useState<Array<{ id: string; name: string; diagnosed: string | null; status: string | null; notes: string | null }>>([])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)
  const [editing, setEditing] = useState<(typeof items)[number] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    listConditions().then((rows) => { if (active) setItems(rows as typeof items) })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load conditions.') })
    return () => { active = false }
  }, [])
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const input = { name: String(data.get('name')).trim(), diagnosed: String(data.get('diagnosed')), status: String(data.get('status')), notes: String(data.get('notes')).trim() }
      const item = editing
        ? await updateCondition(editing.id, input)
        : await createCondition(input)
      setItems((current) => editing
        ? current.map((row) => row.id === item.id ? item as typeof current[number] : row)
        : [item as typeof current[number], ...current])
      setError('')
      setOpen(false)
      setEditing(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this condition.')
    }
  }
  return <><PageHeader title="Conditions" subtitle="Add and manage ongoing medical conditions." action="Add condition" onAdd={() => { setEditing(null); setOpen(true) }} />{error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}<div className="mt-7 grid gap-4 sm:grid-cols-2">{items.map((item) => <article key={item.id} className="rounded-xl border border-line bg-white p-5"><div className="flex items-start justify-between"><div><h2 className="font-extrabold">{item.name}</h2><p className="mt-2 text-sm text-ink/55">Diagnosed {item.diagnosed || 'date not specified'}</p></div><span className="rounded-md bg-success/10 px-2 py-1 text-xs font-bold text-success">{item.status}</span></div><button type="button" onClick={() => setSelected(item)} className="mt-5 text-xs font-bold text-accent-dark">View / manage</button></article>)}</div>{items.length === 0 && !error && <p className="mt-7 text-sm text-ink/55">No conditions have been recorded.</p>}{open && <Modal title={editing ? 'Edit condition' : 'Add condition'} onClose={() => { setOpen(false); setEditing(null) }}><form onSubmit={save} className="grid gap-4"><label className="text-sm font-bold">Condition name<input required name="name" defaultValue={editing?.name ?? ''} className={field} /></label><label className="text-sm font-bold">Diagnosed date<input type="date" name="diagnosed" defaultValue={editing?.diagnosed ?? ''} className={field} /></label><label className="text-sm font-bold">Status<select name="status" defaultValue={editing?.status ?? 'Managed'} className={field}><option>Managed</option><option>Monitoring</option><option>Active</option><option>Resolved</option></select></label><label className="text-sm font-bold">Notes<textarea name="notes" defaultValue={editing?.notes ?? ''} className={`${field} h-24 py-3`} /></label><button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">{editing ? 'Save changes' : 'Save condition'}</button></form></Modal>}{selected && <Modal title={selected.name} onClose={() => setSelected(null)}><p className="text-sm text-ink/55">Diagnosed {selected.diagnosed || 'date not specified'} · {selected.status}</p><p className="mt-4 rounded-lg bg-surface p-4 text-sm leading-6">{selected.notes || 'No notes added.'}</p><button type="button" onClick={() => { setEditing(selected); setSelected(null); setOpen(true) }} className="mt-5 h-11 w-full rounded-xl border border-line text-sm font-bold">Edit condition</button><button type="button" onClick={() => void deleteCondition(selected.id).then(() => { setItems((current) => current.filter((row) => row.id !== selected.id)); setSelected(null) }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not delete condition.'))} className="mt-3 h-11 w-full rounded-xl border border-error text-sm font-bold text-error">Delete condition</button></Modal>}</>
}

export function MedicalHistoryPage() {
  const [items, setItems] = useState<Array<{ id: string; date: string; title: string; category: string; details: string; recordId?: string }>>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<(typeof items)[number] | null>(null)
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    Promise.allSettled([listMedicalHistory(), listMedicalRecords()])
      .then(([historyResult, recordsResult]) => {
        if (!active) return
        const next: typeof items = []
        const errors: string[] = []
        if (historyResult.status === 'fulfilled') {
          next.push(...historyResult.value.map((row) => ({
            id: row.id,
            date: row.start_date ?? '',
            title: row.title,
            category: historyCategory(row.type),
            details: row.details ?? '',
          })))
        } else {
          errors.push(historyResult.reason instanceof Error ? historyResult.reason.message : 'Could not load medical history entries.')
        }
        if (recordsResult.status === 'fulfilled') {
          next.push(...recordsResult.value.map((row) => ({
            id: `record-${row.id}`,
            recordId: row.id,
            date: row.record_date,
            title: row.title,
            category: 'Medical record · ' + recordType(row.category),
            details: row.provider_name ? `Provider: ${row.provider_name}` : '',
          })))
        } else {
          errors.push(recordsResult.reason instanceof Error ? recordsResult.reason.message : 'Could not load medical records for the timeline.')
        }
        setItems(next)
        setError(errors.join(' '))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const visible = items.filter((item) => item.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date))
  const availableYears = Array.from(new Set([String(new Date().getFullYear()), ...items.map((item) => item.date.slice(0, 4)).filter(Boolean)])).sort((a, b) => b.localeCompare(a))
  const monthGroups = Array.from(new Set(visible.map((item) => item.date.slice(0, 7))))
    .sort((a, b) => b.localeCompare(a))
    .map((month) => ({
      month,
      label: new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long' }),
      entries: visible.filter((item) => item.date.startsWith(month)),
    }))
  function closeForm() {
    setOpen(false)
    setEditing(null)
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const input = {
        date: String(data.get('date')),
        title: String(data.get('title')).trim(),
        category: String(data.get('category')),
        details: String(data.get('details')).trim(),
      }
      const row = editing
        ? await updateMedicalHistory(editing.id, input)
        : await createMedicalHistory(input)
      const updated = {
        id: row.id,
        date: row.start_date ?? '',
        title: row.title,
        category: historyCategory(row.type),
        details: row.details ?? '',
      }
      setItems((current) => editing
        ? current.map((item) => item.id === editing.id ? updated : item)
        : [updated, ...current])
      setYear(input.date.slice(0, 4))
      setError('')
      closeForm()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this history entry.')
    }
  }
  return <>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="text-2xl font-extrabold">Medical History</h1><p className="mt-1 text-sm text-ink/55">Review health events and medical records by year and month.</p></div>
      <div className="flex gap-3">
        <label><span className="sr-only">History year</span><select value={year} onChange={(event) => setYear(event.target.value)} className="h-11 rounded-xl border border-line bg-white px-3 text-sm font-bold">{availableYears.map((item) => <option key={item}>{item}</option>)}</select></label>
        <button type="button" onClick={() => { setEditing(null); setOpen(true) }} className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white"><Plus size={16} /> Add history</button>
      </div>
    </div>
    {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
    {loading ? <p role="status" className="mt-5 text-sm text-ink/55">Loading medical history...</p> : <div className="mt-7 rounded-xl border border-line bg-white p-5 sm:p-7">
      <p className="text-sm font-extrabold">{year} timeline</p>
      {monthGroups.map(({ month, label, entries }) => <section key={month} className="mt-6">
        <h2 className="mb-3 text-sm font-extrabold text-accent-dark">{label}</h2>
        <div className="border-l-2 border-line pl-5">{entries.map((item) => <article key={item.id} className="relative mb-5 rounded-xl border border-line p-4 last:mb-0">
          <span className="absolute -left-[29px] top-5 h-3 w-3 rounded-full border-2 border-white bg-accent" />
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-bold text-accent-dark">{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</p><h3 className="mt-2 font-extrabold">{item.title} <span className="text-xs font-normal text-ink/50">· {item.category}</span></h3><p className="mt-1 text-sm text-ink/55">{item.details}</p></div>
            {!item.recordId && <div className="flex gap-1">
              <button type="button" onClick={() => { setEditing(item); setOpen(true) }} aria-label={`Edit ${item.title}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><Pencil size={15} /></button>
              <button type="button" onClick={() => void deleteMedicalHistory(item.id).then(() => setItems((current) => current.filter((row) => row.id !== item.id))).catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not delete history entry.'))} aria-label={`Delete ${item.title}`} className="grid h-9 w-9 place-items-center rounded-lg text-error hover:bg-error/10"><Trash2 size={15} /></button>
            </div>}
          </div>
        </article>)}</div>
      </section>)}
      {visible.length === 0 && <p className="mt-4 text-sm text-ink/55">No history entries for {year}.</p>}
    </div>}
    {open && <Modal title={editing ? 'Edit medical history' : 'Add medical history'} onClose={closeForm}>
      <form onSubmit={save} className="grid gap-4">
        <label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={editing?.date ?? ''} className={field} /></label>
        <label className="text-sm font-bold">Problem or event<input required name="title" defaultValue={editing?.title ?? ''} className={field} /></label>
        <label className="text-sm font-bold">Category<select name="category" defaultValue={editing?.category ?? 'Illness'} className={field}><option>Illness</option><option>Condition</option><option>Allergy</option><option>Surgery</option><option>Medication</option><option>Family history</option></select></label>
        <label className="text-sm font-bold">Details<textarea required name="details" defaultValue={editing?.details ?? ''} className={`${field} h-24 py-3`} /></label>
        <button type="submit" className="h-11 rounded-xl bg-accent-dark text-sm font-bold text-white">{editing ? 'Save changes' : 'Save history'}</button>
      </form>
    </Modal>}
  </>
}

export function SymptomsPage() {
  type SymptomEntry = { id: string; date: string; symptom: string; severity: string; activity: string; duration: string; water: string; notes: string; filePath: string | null; fileName: string | null }
  const [items, setItems] = useState<SymptomEntry[]>([])
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null)
  const [attachmentError, setAttachmentError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    listSymptomEntries()
      .then((rows) => {
        if (active) setItems(rows.map((row) => ({
          id: row.id,
          date: row.recorded_at,
          symptom: row.symptom,
          severity: row.severity,
          activity: row.activity ?? '',
          duration: row.duration_minutes === null ? '' : String(row.duration_minutes),
          water: row.water_ml === null ? '' : String(row.water_ml),
          notes: row.notes ?? '',
          filePath: row.file_path,
          fileName: row.file_name,
        })))
      })
      .catch((cause) => { if (active) setAttachmentError(cause instanceof Error ? cause.message : 'Could not load symptoms.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const file = data.get('attachment')
    try {
      const row = await createSymptomEntry({
        date: String(data.get('date')),
        symptom: String(data.get('symptom')),
        severity: String(data.get('severity')),
        activity: String(data.get('activity')),
        duration: String(data.get('duration')),
        water: String(data.get('water')),
        notes: String(data.get('notes') ?? ''),
        file: file && typeof file !== 'string' && file.name ? file : undefined,
      })
      setItems((current) => [{
        id: row.id,
        date: row.recorded_at,
        symptom: row.symptom,
        severity: row.severity,
        activity: row.activity ?? '',
        duration: row.duration_minutes === null ? '' : String(row.duration_minutes),
        water: row.water_ml === null ? '' : String(row.water_ml),
        notes: row.notes ?? '',
        filePath: row.file_path,
        fileName: row.file_name,
      }, ...current])
      setAttachmentError('')
      setOpen(false)
    } catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : 'Could not save this symptom attachment.')
    }
  }

  async function openAttachment(item: SymptomEntry) {
    if (!item.filePath) return
    try {
      const url = await getSymptomAttachmentUrl(item.filePath)
      const link = document.createElement('a')
      link.href = url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
    } catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : 'Could not open this private attachment.')
    }
  }

  return <>
    <PageHeader title="Symptoms" subtitle="Track symptoms, activity, hydration and personal notes." action="Add symptom" onAdd={() => setOpen(true)} />
    {attachmentError && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{attachmentError}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading symptoms...</p>}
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
    {!loading && items.length === 0 && <p className="mt-5 text-sm text-ink/55">No symptoms have been recorded.</p>}

    {open && <Modal title="Add symptom" onClose={() => setOpen(false)}>
      <form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold">Date<input required type="date" name="date" defaultValue={todayDate} className={field} /></label>
        <label className="text-sm font-bold">Symptom<input required name="symptom" placeholder="Headache, fever, cough..." className={field} /></label>
        <label className="text-sm font-bold">Severity<select name="severity" className={field}><option>Mild</option><option>Moderate</option><option>Severe</option></select></label>
        <label className="text-sm font-bold">Physical activity<select name="activity" className={field}><option>Did not exercise</option><option>Exercise - unspecified</option><option>Yoga</option><option>Aerobic</option><option>Dance</option><option>Swimming</option><option>Sports</option><option>Running</option><option>Cycling</option><option>Walking</option></select></label>
        <label className="text-sm font-bold">Activity duration (minutes)<input name="duration" type="number" min="0" placeholder="30" className={field} /></label>
        <label className="text-sm font-bold">Water intake (ml)<input name="water" type="number" min="0" placeholder="2000" className={field} /></label>
        <label className="text-sm font-bold sm:col-span-2">Notes<textarea name="notes" placeholder="How did you feel? What helped or triggered the symptom?" className={`${field} h-24 py-3`} /></label>
        <label className="text-sm font-bold sm:col-span-2">Attach symptom photo or report<input type="file" name="attachment" accept="application/pdf,image/jpeg,image/png,image/webp" className="mt-2 block w-full text-sm" /></label>
        <p className="rounded-lg bg-surface p-3 text-xs leading-5 text-ink/55 sm:col-span-2">Attachments are stored in your private MediFile storage.</p>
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
        {selected.filePath && <button type="button" onClick={() => void openAttachment(selected)} className="h-11 rounded-xl border border-line text-sm font-bold">Open private attachment · {selected.fileName}</button>}
        <button type="button" onClick={() => void deleteSymptomEntry(selected.id, selected.filePath).then(() => { setItems((current) => current.filter((row) => row.id !== selected.id)); setSelected(null) }).catch((cause) => setAttachmentError(cause instanceof Error ? cause.message : 'Could not delete symptom.'))} className="h-11 rounded-xl border border-error text-sm font-bold text-error">Delete symptom</button>
      </div>
    </Modal>}
  </>
}

export function SharedAccessPage() {
  type HospitalPermission = { id: string; hospital_id: string; family_member_id: string | null; categories: string[]; expires_at: string; status: string; family_members: { full_name: string } | { full_name: string }[] | null; hospitals: { name: string } | { name: string }[] | null }
  type AccessRequest = { id: string; purpose: string; categories: string[]; requested_duration_hours: number; status: string; created_at: string; family_member_id: string | null; family_members: { full_name: string } | { full_name: string }[] | null; hospitals: { name: string } | { name: string }[] | null }
  type DoctorPermission = { id: string; doctor_profile_id: string; doctor_name: string; expires_at: string; revoked_at: string | null; family_member_id: string | null; family_member_name: string | null }
  const [items, setItems] = useState<HospitalPermission[]>([])
  const [requests, setRequests] = useState<AccessRequest[]>([])
  const [doctorGrants, setDoctorGrants] = useState<DoctorPermission[]>([])
  const [familyMembers, setFamilyMembers] = useState<Array<{ id: string; full_name: string }>>([])
  const [familyMemberId, setFamilyMemberId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [revoking, setRevoking] = useState<HospitalPermission | null>(null)
  const [doctorCode, setDoctorCode] = useState('')
  const [doctorEndDate, setDoctorEndDate] = useState(() => localDate(1))
  const [requestEndDates, setRequestEndDates] = useState<Record<string, string>>({})
  const [grantError, setGrantError] = useState('')
  const [scanOpen, setScanOpen] = useState(false)
  const [doctorPreview, setDoctorPreview] = useState<Extract<Awaited<ReturnType<typeof resolveShare>>, { type: 'doctor' }> | null>(null)

  async function refresh() {
    setError('')
    try {
      const [nextRequests, nextPermissions, nextDoctorGrants, nextFamilyMembers] = await Promise.all([
        listPatientAccessRequests(),
        listHospitalPermissions(),
        listDoctorPermissions(),
        listFamilyMembers(),
      ])
      setRequests(nextRequests as AccessRequest[])
      setItems(nextPermissions as HospitalPermission[])
      setDoctorGrants(nextDoctorGrants as DoctorPermission[])
      setFamilyMembers(nextFamilyMembers.map(({ id, full_name }) => ({ id, full_name })))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load sharing permissions.')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void refresh() }, [])
  useEffect(() => {
    let active = true
    if (!doctorCode.trim()) { setDoctorPreview(null); return }
    resolveShare(doctorCode, 'doctor')
      .then((result) => { if (active && result.type === 'doctor') setDoctorPreview(result) })
      .catch(() => { if (active) setDoctorPreview(null) })
    return () => { active = false }
  }, [doctorCode])

  async function grantAccess() {
    setGrantError('')
    try {
      await grantDoctorAccess(doctorCode, hoursThroughLocalDate(doctorEndDate), familyMemberId || undefined)
      setDoctorCode('')
      setDoctorPreview(null)
      setFamilyMemberId('')
      await refresh()
    } catch (cause) {
      setGrantError(cause instanceof Error ? cause.message : 'Could not grant doctor access.')
    }
  }

  async function respond(request: AccessRequest, approve: boolean) {
    setBusyId(request.id)
    try {
      if (approve) {
        const defaultEndDate = localDateFromDate(new Date(Date.now() + request.requested_duration_hours * 60 * 60 * 1000))
        const endDate = requestEndDates[request.id] ?? defaultEndDate
        await approveAccessRequest(request.id, hoursThroughLocalDate(endDate), request.categories)
      }
      else await rejectAccessRequest(request.id)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the access request.')
    } finally {
      setBusyId('')
    }
  }

  async function revokeHospitalAccess(permission: HospitalPermission) {
    setBusyId(permission.id)
    try {
      await revokeHospitalPermission(permission.id)
      setRevoking(null)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not revoke access.')
    } finally {
      setBusyId('')
    }
  }

  async function revokeDoctorGrant(permissionId: string) {
    setBusyId(permissionId)
    try {
      await revokeDoctorPermission(permissionId)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not revoke doctor access.')
    } finally {
      setBusyId('')
    }
  }

  return <>
    <PageHeader title="Shared Access" subtitle="Review requests and control access to your records." />
    {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
    {loading && <p role="status" className="mt-4 text-sm text-ink/55">Loading access permissions...</p>}
    <section className="mt-5 rounded-xl border border-line bg-white p-5">
      <h2 className="font-extrabold">Hospital access requests</h2>
      {requests.filter((request) => request.status === 'pending').length === 0
        ? <p className="mt-3 text-sm text-ink/55">No pending hospital requests.</p>
        : <div className="mt-4 grid gap-3">{requests.filter((request) => request.status === 'pending').map((request) => {
          const hospital = Array.isArray(request.hospitals) ? request.hospitals[0]?.name : request.hospitals?.name
          const familyMember = Array.isArray(request.family_members) ? request.family_members[0]?.full_name : request.family_members?.full_name
          return <article key={request.id} className="rounded-lg border border-line p-4">
            <p className="font-bold">{hospital ?? 'Verified hospital'}</p>
            {familyMember && <p className="mt-1 text-sm font-bold text-accent-dark">Request for {familyMember}’s profile</p>}
            <p className="mt-1 text-sm text-ink/55">{request.purpose} · {request.categories.join(', ')} · requested {request.requested_duration_hours} hours</p>
            <label className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold text-ink/65">Grant access until<input type="date" aria-label={`Access end date for ${hospital ?? 'hospital'}`} min={localDate(0)} max={localDate(29)} value={requestEndDates[request.id] ?? localDateFromDate(new Date(Date.now() + request.requested_duration_hours * 60 * 60 * 1000))} onChange={(event) => setRequestEndDates((current) => ({ ...current, [request.id]: event.target.value }))} className="h-10 rounded-lg border border-line px-2 text-sm" /></label>
            <div className="mt-3 flex gap-2"><button type="button" disabled={busyId === request.id} onClick={() => void respond(request, true)} className="h-9 rounded-lg bg-accent-dark px-3 text-xs font-bold text-white disabled:opacity-50">Approve requested access</button><button type="button" disabled={busyId === request.id} onClick={() => void respond(request, false)} className="h-9 rounded-lg border border-line px-3 text-xs font-bold disabled:opacity-50">Reject</button></div>
          </article>
        })}</div>}
    </section>
    <section className="mt-5 rounded-xl border border-line bg-white p-5">
      <h2 className="font-extrabold">Grant a doctor access to a profile</h2>
      <p className="mt-1 text-sm text-ink/55">Choose your profile or one family member, then enter or scan the doctor’s active link. Choose an end date; access can be revoked earlier.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select value={familyMemberId} onChange={(event) => setFamilyMemberId(event.target.value)} aria-label="Profile to share with doctor" className="h-11 rounded-xl border border-line px-3 text-sm"><option value="">My profile</option>{familyMembers.map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select>
        <label className="flex items-center gap-2 text-xs font-bold text-ink/65">Access until<input type="date" aria-label="Doctor access end date" min={localDate(0)} max={localDate(29)} value={doctorEndDate} onChange={(event) => setDoctorEndDate(event.target.value)} className="h-11 rounded-xl border border-line px-2 text-sm" /></label>
        <input value={doctorCode} onChange={(event) => { setDoctorCode(event.target.value); setGrantError('') }} aria-label="Doctor access link" placeholder="Paste doctor share link" className="h-11 flex-1 rounded-xl border border-line px-3 text-sm" />
        <button type="button" onClick={() => setScanOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-bold"><QrCode size={16} />Scan code</button>
        <button type="button" disabled={!doctorPreview || Boolean(busyId)} onClick={() => void grantAccess()} className="h-11 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-50">Grant access</button>
      </div>
      {doctorPreview && <p className="mt-3 rounded-lg bg-success/5 p-3 text-sm text-success">Verified profile for {doctorPreview.fullName} · {doctorPreview.specialization}.</p>}
      {doctorCode && !doctorPreview && <p className="mt-3 text-xs text-ink/45">The link is being checked or is invalid/expired.</p>}
      {grantError && <p role="alert" className="mt-3 text-sm text-error">{grantError}</p>}
      <div className="mt-5 grid gap-3">
        {doctorGrants.map((grant) => <article key={grant.id} className="flex flex-col gap-3 rounded-lg border border-line p-4 sm:flex-row sm:items-center">
          <div className="flex-1"><p className="font-bold">{grant.doctor_name}</p><p className="mt-1 text-xs text-ink/50">Access to {grant.family_member_name ?? 'your profile'} · expires {new Date(grant.expires_at).toLocaleString()}</p></div>
          {!grant.revoked_at && new Date(grant.expires_at) > new Date() ? <button type="button" disabled={busyId === grant.id} onClick={() => void revokeDoctorGrant(grant.id)} className="h-9 rounded-lg border border-error px-3 text-xs font-bold text-error disabled:opacity-50">Revoke doctor access</button> : <span className="text-xs text-ink/45">Access ended</span>}
        </article>)}
      </div>
    </section>
    <section className="mt-7 grid gap-4">{items.map((item) => {
      const hospital = Array.isArray(item.hospitals) ? item.hospitals[0]?.name : item.hospitals?.name
      const active = item.status === 'active' && new Date(item.expires_at) > new Date()
      const familyMember = Array.isArray(item.family_members) ? item.family_members[0]?.full_name : item.family_members?.full_name
      return <article key={item.id} className="grid gap-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-[1fr_auto] sm:items-center"><div><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-accent-dark"><HeartPulse size={16} /></span><h2 className="font-extrabold">{hospital ?? 'Hospital'}</h2><span className={`rounded-full px-2 py-1 text-xs font-bold ${active ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{active ? 'Active' : 'Ended'}</span></div><p className="mt-3 text-sm text-ink/55">Access to {familyMember ?? 'your profile'} · categories: {item.categories.join(', ')}</p><p className="mt-2 text-xs font-bold">Access until {new Date(item.expires_at).toLocaleString()}</p></div>{active && <button type="button" onClick={() => setRevoking(item)} className="h-10 rounded-xl border border-error px-4 text-sm font-bold text-error">Revoke access</button>}</article>
    })}</section>
    {items.length === 0 && !loading && <div className="mt-5 rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="font-extrabold">No hospital access granted</p><p className="mt-2 text-sm text-ink/55">A hospital can request access after you share a temporary QR code.</p></div>}
    {scanOpen && <Modal title="Scan doctor profile code" onClose={() => setScanOpen(false)}><QrScanner instructions="Scan the doctor's temporary profile QR code to verify their identity." onScan={(code) => { setDoctorCode(code); setGrantError(''); setScanOpen(false) }} /></Modal>}
    {revoking && <Modal title="Revoke access" onClose={() => setRevoking(null)}><p className="text-sm leading-6 text-ink/60">End this hospital’s access to your records? The hospital will lose access immediately.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRevoking(null)} className="h-10 rounded-xl border border-line px-4 text-sm font-bold">Keep access</button><button type="button" disabled={Boolean(busyId)} onClick={() => void revokeHospitalAccess(revoking)} className="h-10 rounded-xl bg-error px-4 text-sm font-bold text-white disabled:opacity-50">Confirm revoke</button></div></Modal>}
  </>
}
