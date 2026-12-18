import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, HeartPulse } from 'lucide-react'
import { passwordRecoveryStorageKey, requestPasswordReset, updatePassword } from '@/services/authService'
import { supabase } from '@/lib/supabase'

const recoveryErrorMessage = 'This reset link is invalid or has expired. Request a new password reset link.'

function hasRecoveryUrlError(search: string, hash: string) {
  const searchParams = new URLSearchParams(search)
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''))
  return [searchParams, hashParams].some((params) =>
    params.has('error') || params.has('error_code') || params.has('error_description'))
}

function isInvalidRecoverySession(cause: unknown) {
  if (!(cause instanceof Error)) return false
  const details = cause as Error & { code?: string; status?: number }
  return details.status === 401
    || ['bad_jwt', 'invalid_token', 'otp_expired', 'session_not_found', 'token_expired'].includes(details.code ?? '')
    || /expired|invalid.*(token|session)|(token|session).*invalid|session missing/i.test(details.message)
}

export function PasswordRecoveryPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [recoveryReady, setRecoveryReady] = useState(false)
  const invalidRecoveryUrl = hasRecoveryUrlError(location.search, location.hash)
  const [checkingRecovery, setCheckingRecovery] = useState(!invalidRecoveryUrl)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(invalidRecoveryUrl ? recoveryErrorMessage : '')
  const [notice, setNotice] = useState('')
  const requestedReturnTo = new URLSearchParams(location.search).get('returnTo')
  const returnTo = requestedReturnTo && ['/login', '/doctor/login', '/hospital/login'].includes(requestedReturnTo)
    ? requestedReturnTo
    : '/login'

  useEffect(() => {
    let active = true
    if (hasRecoveryUrlError(location.search, location.hash)) {
      sessionStorage.removeItem(passwordRecoveryStorageKey)
      return () => { active = false }
    }

    let recoveryEventSeen = false
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        recoveryEventSeen = true
        sessionStorage.setItem(passwordRecoveryStorageKey, session.user.id)
        setRecoveryReady(true)
        setCheckingRecovery(false)
      } else if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        sessionStorage.removeItem(passwordRecoveryStorageKey)
      }
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (recoveryEventSeen) return
      if (sessionError) {
        if (isInvalidRecoverySession(sessionError)) sessionStorage.removeItem(passwordRecoveryStorageKey)
        setError(isInvalidRecoverySession(sessionError) ? recoveryErrorMessage : sessionError.message)
      }
      else if (data.session && sessionStorage.getItem(passwordRecoveryStorageKey) === data.session.user.id) setRecoveryReady(true)
      setCheckingRecovery(false)
    }).catch((cause: unknown) => {
      if (!active || recoveryEventSeen) return
      if (isInvalidRecoverySession(cause)) {
        sessionStorage.removeItem(passwordRecoveryStorageKey)
        setError(recoveryErrorMessage)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not verify the password reset link.')
      }
      setCheckingRecovery(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [location.hash, location.search])

  async function sendResetLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    sessionStorage.removeItem(passwordRecoveryStorageKey)
    try {
      await requestPasswordReset(email, returnTo)
      setNotice('If an account exists for that email, a password reset link will be sent.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not request a password reset.')
    } finally {
      setBusy(false)
    }
  }

  async function saveNewPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      setBusy(false)
      return
    }
    try {
      await updatePassword(password)
      sessionStorage.removeItem(passwordRecoveryStorageKey)
    } catch (cause) {
      if (isInvalidRecoverySession(cause)) {
        sessionStorage.removeItem(passwordRecoveryStorageKey)
        setRecoveryReady(false)
        setPassword('')
        setConfirmPassword('')
        setError(recoveryErrorMessage)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not update your password.')
      }
      setBusy(false)
      return
    }

    try {
      await supabase.auth.signOut()
      navigate(returnTo, { replace: true })
    } catch {
      setRecoveryReady(false)
      setPassword('')
      setConfirmPassword('')
      setNotice('Your password was updated, but you are still signed in. Sign out from your dashboard when finished.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto mb-6 max-w-3xl">
        <Link to={returnTo} className="inline-flex items-center gap-2 text-sm font-bold text-ink/60 hover:text-accent-dark">
          <ArrowLeft size={16} /> Back to login
        </Link>
      </div>
      <section className="mx-auto max-w-lg rounded-2xl border border-line bg-white p-6 shadow-subtle sm:p-10">
        <Link to="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-dark text-white"><HeartPulse size={18} /></span>
          <span className="text-lg font-extrabold">MediFile</span>
        </Link>
        <h1 className="mt-8 text-2xl font-extrabold">{recoveryReady ? 'Set a new password' : 'Reset your password'}</h1>
        <p className="mt-2 text-sm leading-6 text-ink/55">
          {recoveryReady
            ? 'Choose a new password for your MediFile account.'
            : 'Enter your account email and we will send a secure password reset link if an account exists.'}
        </p>
        {checkingRecovery ? (
          <p role="status" className="mt-6 text-sm text-ink/55">Checking your password reset link…</p>
        ) : recoveryReady ? (
          <form onSubmit={saveNewPassword} className="mt-6 grid gap-4">
            <label className="text-sm font-bold">New password
              <input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-line px-4 text-sm" />
            </label>
            <label className="text-sm font-bold">Confirm new password
              <input required minLength={8} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-line px-4 text-sm" />
            </label>
            <button disabled={busy} type="submit" className="h-12 rounded-xl bg-accent-dark text-sm font-extrabold text-white disabled:opacity-60">
              {busy ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        ) : (
          <form onSubmit={sendResetLink} className="mt-6 grid gap-4">
            <label className="text-sm font-bold">Email address
              <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-line px-4 text-sm" />
            </label>
            <button disabled={busy} type="submit" className="h-12 rounded-xl bg-accent-dark text-sm font-extrabold text-white disabled:opacity-60">
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg bg-success/5 p-3 text-sm text-success">{notice}</p>}
      </section>
    </main>
  )
}
