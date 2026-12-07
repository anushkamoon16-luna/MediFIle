import { Building2, CheckCircle2, Clock3, RefreshCcw, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

export function HospitalStatusPage() {
  const { loading, hospitalMemberships, activeHospitalId, setActiveHospitalId, refresh } = useAuth()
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
          <h1 className="mt-5 text-2xl font-extrabold">{membership.hospitalName} is verified</h1>
          <p className="mt-3 text-sm leading-6 text-ink/55">Your hospital portal is ready.</p>
          <Link to="/hospital" className="mt-6 inline-flex h-11 items-center rounded-xl bg-accent-dark px-5 text-sm font-extrabold text-white">Open hospital portal</Link>
        </div>
      </main>
    )
  }

  const rejected = membership.hospitalStatus === 'rejected'
  return (
    <main className="grid min-h-screen place-items-center bg-surface px-5">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-subtle">
        {rejected ? <XCircle className="mx-auto text-error" size={38} /> : <Clock3 className="mx-auto text-accent-dark" size={38} />}
        <h1 className="mt-5 text-2xl font-extrabold">{rejected ? 'Verification rejected' : 'Verification pending'}</h1>
        <p className="mt-3 text-sm leading-6 text-ink/55">
          {rejected
            ? `${membership.hospitalName}'s documents were not accepted. Review the notice from the verification team, correct the details, and resubmit.`
            : `${membership.hospitalName}'s documents are under review. Patient features remain locked until verification is complete.`}
        </p>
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
