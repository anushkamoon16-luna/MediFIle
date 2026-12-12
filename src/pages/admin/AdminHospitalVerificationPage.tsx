import { useEffect, useState } from 'react'
import { ArrowLeft, Building2, CheckCircle2, FileText, RefreshCcw, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  decideHospitalVerification,
  getHospitalVerificationDocumentUrl,
  listPendingHospitalVerifications,
} from '@/services/hospitalService'

type PendingHospitals = Awaited<ReturnType<typeof listPendingHospitalVerifications>>

function currentVerificationSubmission(hospital: PendingHospitals[number]) {
  const submissions = [...(hospital.hospital_verifications ?? [])]
    .sort((left, right) =>
      new Date(right.submitted_at).getTime() - new Date(left.submitted_at).getTime()
      || right.id.localeCompare(left.id))
  const latest = submissions[0]
  return latest?.decision === null ? latest : null
}

export default function AdminHospitalVerificationPage() {
  const [hospitals, setHospitals] = useState<PendingHospitals>([])
  const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({})
  const [validDocumentsByHospital, setValidDocumentsByHospital] = useState<Record<string, boolean>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyHospitalId, setBusyHospitalId] = useState('')
  const [error, setError] = useState('')

  async function loadPendingHospitals() {
    try {
      const rows = await listPendingHospitalVerifications()
      const currentSubmissions = rows.map((hospital) => [
        hospital.id,
        currentVerificationSubmission(hospital),
      ] as const)
      const documentResults = await Promise.allSettled(currentSubmissions.flatMap(([hospitalId, verification]) =>
        (verification?.document_paths ?? []).map(async (path) => ({
          hospitalId,
          path,
          url: await getHospitalVerificationDocumentUrl(path),
        })),
      ))
      const documents = documentResults.flatMap((result) => result.status === 'fulfilled'
        ? [[result.value.path, result.value.url] as const]
        : [])
      const failedDocument = documentResults.find((result) => result.status === 'rejected')
      const urls = Object.fromEntries(documents)
      const validDocuments = Object.fromEntries(currentSubmissions.map(([hospitalId, verification]) => {
        const paths = verification?.document_paths ?? []
        const previousPaths = new Set((rows.find((hospital) => hospital.id === hospitalId)?.hospital_verifications ?? [])
          .filter((submission) => submission.id !== verification?.id)
          .flatMap((submission) => submission.document_paths))
        const valid = Boolean(
          verification
          && paths.length >= 1
          && paths.length <= 5
          && new Set(paths).size === paths.length
          && paths.every((path) => Boolean(urls[path]) && !previousPaths.has(path)),
        )
        return [hospitalId, valid] as const
      }))
      setHospitals(rows)
      setDocumentUrls(urls)
      setValidDocumentsByHospital(validDocuments)
      setError('')
      if (failedDocument?.status === 'rejected') {
        setError(failedDocument.reason instanceof Error ? failedDocument.reason.message : 'Could not open one or more verification documents.')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load hospital verification requests.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadPendingHospitals)
  }, [])

  async function decide(hospitalId: string, status: 'verified' | 'rejected') {
    const reviewNotes = notes[hospitalId] ?? ''
    if (status === 'rejected' && !reviewNotes.trim()) {
      setError('Add a reason before rejecting a hospital verification request.')
      return
    }
    setBusyHospitalId(hospitalId)
    setError('')
    try {
      await decideHospitalVerification(hospitalId, status, reviewNotes)
      await loadPendingHospitals()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the hospital verification status.')
    } finally {
      setBusyHospitalId('')
    }
  }

  return (
    <main className="min-h-screen bg-surface px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-ink/60 hover:text-accent-dark">
          <ArrowLeft size={16} /> Back to MediFile
        </Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase text-accent-dark">Platform administration</p>
            <h1 className="mt-2 text-3xl font-extrabold">Hospital verification</h1>
            <p className="mt-2 text-sm text-ink/55">Review registration details and submitted documents before enabling hospital access.</p>
          </div>
          <button type="button" onClick={() => void loadPendingHospitals()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-bold hover:bg-surface">
            <RefreshCcw size={15} /> Refresh
          </button>
        </header>

        {error && <p role="alert" className="mt-5 rounded-xl border border-error/30 bg-white px-4 py-3 text-sm font-bold text-error">{error}</p>}
        {loading ? (
          <p className="mt-8 text-sm font-bold text-ink/55">Loading verification requests...</p>
        ) : hospitals.length === 0 ? (
          <section className="mt-8 rounded-2xl border border-line bg-white p-8 text-center">
            <CheckCircle2 className="mx-auto text-accent-dark" size={30} />
            <h2 className="mt-4 text-lg font-extrabold">No pending hospital requests</h2>
          </section>
        ) : (
          <div className="mt-7 space-y-5">
            {hospitals.map((hospital) => (
              <article key={hospital.id} className="rounded-2xl border border-line bg-white p-5 shadow-subtle sm:p-7">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface text-accent-dark"><Building2 size={21} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-extrabold">{hospital.name}</h2>
                    <p className="mt-1 text-sm text-ink/55">Registration: {hospital.registration_number}</p>
                    <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                      <p><span className="font-bold">Address:</span> {hospital.address || 'Not provided'}</p>
                      <p><span className="font-bold">Phone:</span> {hospital.phone || 'Not provided'}</p>
                      <p><span className="font-bold">Email:</span> {hospital.email || 'Not provided'}</p>
                      <p><span className="font-bold">Submitted:</span> {new Date(hospital.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <h3 className="text-sm font-extrabold">Verification documents</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(currentVerificationSubmission(hospital)?.document_paths ?? []).map((path) => (
                      documentUrls[path]
                        ? <a key={path} href={documentUrls[path]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-bold text-accent-dark hover:bg-surface"><FileText size={14} /> Open document</a>
                        : <span key={path} className="rounded-lg bg-surface px-3 py-2 text-xs text-ink/55">Document unavailable</span>
                    ))}
                    {!currentVerificationSubmission(hospital)?.document_paths.length && (
                      <span className="text-sm text-error">No current verification documents were submitted.</span>
                    )}
                  </div>
                </div>

                <label className="mt-5 block">
                  <span className="mb-2 block text-sm font-bold">Review notes</span>
                  <textarea value={notes[hospital.id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [hospital.id]: event.target.value }))} rows={3} className="w-full rounded-xl border border-line p-3 text-sm outline-none focus:border-accent" placeholder="Required when rejecting; shared with the hospital administrator." />
                </label>
                <div className="mt-4 flex flex-wrap justify-end gap-3">
                  <button type="button" disabled={busyHospitalId === hospital.id} onClick={() => void decide(hospital.id, 'rejected')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-error/30 px-4 text-sm font-bold text-error disabled:opacity-50">
                    <XCircle size={16} /> Reject
                  </button>
                  <button type="button" disabled={busyHospitalId === hospital.id || !validDocumentsByHospital[hospital.id]} onClick={() => void decide(hospital.id, 'verified')} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-50">
                    <CheckCircle2 size={16} /> Approve
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
