import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { acceptHospitalStaffInvitation } from '@/services/hospitalService'
import { useAuth } from '@/contexts/AuthContext'

export function HospitalStaffInvitePage() {
  const { token = '' } = useParams()
  const location = useLocation()
  const { userId, loading, refresh } = useAuth()
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const returnTo = `${location.pathname}${location.search}`
  const accountUrl = (path: string) => `${path}?returnTo=${encodeURIComponent(returnTo)}`

  async function accept() {
    setBusy(true)
    setError('')
    try {
      await acceptHospitalStaffInvitation(token)
      await refresh()
      setAccepted(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not accept this staff invitation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-line bg-white p-7 shadow-subtle sm:p-9">
        <p className="text-xs font-extrabold uppercase text-accent-dark">Hospital staff invitation</p>
        <h1 className="mt-3 text-2xl font-extrabold">Join a hospital team</h1>
        {accepted ? (
          <>
            <p role="status" className="mt-4 text-sm leading-6 text-ink/65">Your invitation was accepted. Your hospital access is ready.</p>
            <Link to="/hospital/status" className="mt-6 inline-flex h-11 items-center rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Continue to hospital portal</Link>
          </>
        ) : loading ? (
          <p role="status" className="mt-4 text-sm text-ink/60">Checking your sign-in...</p>
        ) : !userId ? (
          <>
            <p className="mt-4 text-sm leading-6 text-ink/65">Sign in with the email address this invitation was sent to. If you need an account, create one first and return to this link.</p>
            <div className="mt-6 flex gap-3">
              <Link to={accountUrl('/login')} className="inline-flex h-11 items-center rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Log in</Link>
              <Link to={accountUrl('/register')} className="inline-flex h-11 items-center rounded-xl border border-line px-5 text-sm font-bold">Create account</Link>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm leading-6 text-ink/65">Accepting changes this account to hospital staff access. To keep patient records separate, use a staff account without existing patient records.</p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
            <button disabled={busy} type="button" onClick={() => void accept()} className="mt-6 h-11 rounded-xl bg-accent-dark px-5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Accepting...' : 'Accept invitation'}</button>
          </>
        )}
      </section>
    </main>
  )
}
