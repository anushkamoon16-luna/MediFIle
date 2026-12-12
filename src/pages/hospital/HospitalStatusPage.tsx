import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Clock3, RefreshCcw, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { getLatestHospitalVerificationNotes, resubmitHospitalVerification } from '@/services/hospitalService'

function VerificationReviewNotes({ hospitalId }: { hospitalId: string }) {
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getLatestHospitalVerificationNotes(hospitalId)
      .then((result) => { if (active) setNotes(result?.notes ?? '') })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load review notes.') })
    return () => { active = false }
  }, [hospitalId])

  if (error) return <p role="alert" className="mt-4 text-left text-sm text-error">{error}</p>
  if (!notes) return null
  return <p className="mt-4 rounded-xl bg-surface p-4 text-left text-sm leading-6"><span className="font-bold">Review notes: </span>{notes}</p>
}

export function HospitalStatusPage() {
  const { loading, hospitalMemberships, activeHospitalId, setActiveHospitalId, refresh } = useAuth()
  const [resubmitting, setResubmitting] = useState(false)
  const [resubmitError, setResubmitError] = useState('')
  if (loading) return <div className="grid min-h-screen place-items-center text-sm font-bold text-ink/55">Loading verification status...</div>

  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]

  if (!membership) {
    return (
      <main className="grid min-h-screen place-items-center bg-surface px-5">
        <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-subtle">
          <Building2 className="mx-auto text-accent-dark" size={32} />
          <h1 className="mt-5 text-2xl font-extrabold">No hospital membership found</h1>
          <p className="mt-3 text-sm leading-6 text-ink/55">Register a hospital or ask an administrator to add your staff account.</p>
          <Link to="/hospital/register" className="mt-6 inline-flex h-11 items-center rounded-xl bg-accent-dark px-5 text-sm font-extrabold text-white">Register hospital</Link>
        </div>
      </main>
    )
  }

  if (membership.hospitalStatus === 'verified') {
    return (
      <main className="grid min-h-screen place-items-center bg-surface px-5">
        <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-subtle">
          <CheckCircle2 className="mx-auto text-accent-dark" size={38} />
          <h1 className="mt-5 text-2xl font-extrabold">Hospital portal ready</h1>
          <p className="mt-3 text-sm leading-6 text-ink/55">{membership.hospitalName} is active. Patient-record actions still require patient consent.</p>
          <Link to="/hospital" className="mt-6 inline-flex h-11 items-center rounded-xl bg-accent-dark px-5 text-sm font-extrabold text-white">Open hospital portal</Link>
        </div>
      </main>
    )
  }

  const rejected = membership.hospitalStatus === 'rejected'
  async function submitUpdatedDocuments(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResubmitError('')
    setResubmitting(true)
    const files = new FormData(event.currentTarget).getAll('verificationDocuments')
      .filter((file): file is File => file instanceof File)
    try {
      await resubmitHospitalVerification(membership.hospitalId, files)
      await refresh()
    } catch (cause) {
      setResubmitError(cause instanceof Error ? cause.message : 'Could not resubmit verification documents.')
    } finally {
      setResubmitting(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface px-5">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-subtle">
        {rejected ? <XCircle className="mx-auto text-error" size={38} /> : <Clock3 className="mx-auto text-accent-dark" size={38} />}
        <h1 className="mt-5 text-2xl font-extrabold">{rejected ? 'Verification rejected' : 'Verification pending'}</h1>
        <p className="mt-3 text-sm leading-6 text-ink/55">
          {rejected
            ? `${membership.hospitalName}'s documents were not accepted. Review the feedback, correct the documents, and resubmit them for review.`
            : `${membership.hospitalName}'s documents are under review. Patient features remain locked until verification is complete.`}
        </p>
        <VerificationReviewNotes hospitalId={membership.hospitalId} />
        {rejected && membership.staffRole === 'hospital_admin' && (
          <form onSubmit={submitUpdatedDocuments} className="mt-5 border-t border-line pt-5 text-left">
            <label className="block text-sm font-bold">
              Updated verification documents
              <input required multiple type="file" name="verificationDocuments" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="mt-2 w-full rounded-xl border border-line p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-2 file:text-xs file:font-bold" />
            </label>
            {resubmitError && <p role="alert" className="mt-3 text-sm font-bold text-error">{resubmitError}</p>}
            <button disabled={resubmitting} type="submit" className="mt-4 h-11 w-full rounded-xl bg-accent-dark text-sm font-extrabold text-white disabled:opacity-60">
              {resubmitting ? 'Submitting...' : 'Resubmit for verification'}
            </button>
          </form>
        )}
        {hospitalMemberships.length > 1 && (
          <label className="mx-auto mt-5 block max-w-sm text-left">
            <span className="mb-2 block text-sm font-bold">Active hospital</span>
            <select value={membership.hospitalId} onChange={(event) => setActiveHospitalId(event.target.value)} className="h-12 w-full rounded-xl border border-line px-4 text-sm">
              {hospitalMemberships.map((item) => <option key={item.hospitalId} value={item.hospitalId}>{item.hospitalName}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={() => void refresh()} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-extrabold hover:bg-surface">
          <RefreshCcw size={16} /> Refresh status
        </button>
      </div>
    </main>
  )
}
