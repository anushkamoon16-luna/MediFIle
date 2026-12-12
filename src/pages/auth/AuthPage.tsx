import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Building2, Eye, EyeOff, HeartPulse, LockKeyhole, Mail, ShieldCheck, Stethoscope, UserRound } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { signInWithPassword, signUpWithPassword } from '@/services/authService'
import { supabase } from '@/lib/supabase'

type AuthMode = 'login' | 'register'
export function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isRegister = mode === 'register'
  const requestedReturnTo = new URLSearchParams(location.search).get('returnTo')
  const returnTo = (requestedReturnTo?.startsWith('/hospital/invite/')
    || (requestedReturnTo !== null && /^\/share\/(patient|doctor)\/[0-9a-f]{64}$/.test(requestedReturnTo)))
    ? requestedReturnTo
    : null

  async function finishAuthentication(user: User) {
    if (returnTo) {
      navigate(returnTo)
      return
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) throw profileError
    if (profile?.role === 'hospital_staff') navigate('/hospital')
    else if (profile?.role === 'doctor') navigate('/doctor')
    else if (profile?.role === 'platform_admin') navigate('/admin')
    else navigate('/app')
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    const data = new FormData(event.currentTarget)
    const email = String(data.get('email'))
    const password = String(data.get('password'))

    try {
      if (isRegister) {
        const result = await signUpWithPassword({ name: String(data.get('name')), email, password })
        if (!result.session) {
          setNotice('Account created. Email confirmation is enabled for this project. Confirm your email, then log in.')
          return
        }
      } else {
        await signInWithPassword(email, password)
        const { data: authData, error: authError } = await supabase.auth.getUser()
        if (authError) throw authError
        if (authData.user) {
          await finishAuthentication(authData.user)
          return
        }
      }
      navigate(returnTo ?? '/app')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto mb-6 max-w-6xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-ink/60 hover:text-accent-dark">
          <ArrowLeft size={16} /> Back to MediFile
        </Link>
      </div>

      <div className="mx-auto grid min-h-[650px] max-w-6xl overflow-hidden rounded-2xl border border-line bg-white shadow-subtle lg:grid-cols-[1.05fr_.95fr]">
        <section className="hidden flex-col justify-between bg-accent-dark p-10 text-white lg:flex">
          <div>
            <Link to="/" className="flex items-center gap-2" aria-label="MediFile home">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-accent-dark"><HeartPulse size={21} /></span>
              <span className="text-xl font-extrabold">MediFile</span>
            </Link>
            <div className="mt-20">
              <span className="inline-flex rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-white/80">Private by design</span>
              <h1 className="mt-5 max-w-md text-5xl font-extrabold leading-[1.05]">Your health belongs to you.</h1>
              <p className="mt-5 max-w-md text-base leading-7 text-white/65">Keep medical records organized and share them only with hospitals you approve.</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[['Private', 'Storage'], ['Consent', 'Sharing'], ['Full', 'Audit trail']].map(([title, label]) => (
              <div key={title} className="rounded-xl border border-white/15 p-4"><ShieldCheck size={18} /><p className="mt-4 text-sm font-extrabold">{title}</p><p className="mt-1 text-xs text-white/55">{label}</p></div>
            ))}
          </div>
        </section>

        <section className="flex items-center px-6 py-12 sm:px-12 lg:px-16">
          <div className="w-full">
            <div className="mb-10 lg:hidden">
              <Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-dark text-white"><HeartPulse size={18} /></span><span className="text-lg font-extrabold">MediFile</span></Link>
            </div>
            <p className="text-xs font-extrabold uppercase text-accent-dark">{isRegister ? 'Create your account' : 'Welcome back'}</p>
            <h2 className="mt-3 text-3xl font-extrabold">{isRegister ? 'Start protecting your health records' : 'Log in to MediFile'}</h2>
            <p className="mt-3 text-sm leading-6 text-ink/55">{isRegister ? 'Choose the account type you want to create.' : 'Choose who is logging in.'}</p>

            <div className="mt-6 grid grid-cols-3 gap-2">
              <div className="rounded-xl border-2 border-accent-dark bg-accent-dark/[0.03] p-3 text-center">
                <UserRound className="mx-auto text-accent-dark" size={19} />
                <p className="mt-2 text-xs font-extrabold">Patient</p>
              </div>
              <Link to={isRegister ? '/doctor/register' : '/doctor/login'} className="rounded-xl border border-line p-3 text-center transition hover:border-accent-dark hover:bg-accent-dark/[0.03]">
                <Stethoscope className="mx-auto text-ink/55" size={19} />
                <p className="mt-2 text-xs font-extrabold">Doctor</p>
              </Link>
              <Link to={isRegister ? '/hospital/register' : '/hospital/login'} className="rounded-xl border border-line p-3 text-center transition hover:border-accent-dark hover:bg-accent-dark/[0.03]">
                <Building2 className="mx-auto text-ink/55" size={19} />
                <p className="mt-2 text-xs font-extrabold">Hospital</p>
              </Link>
            </div>

            <form className="mt-8 space-y-5" onSubmit={submit}>
              {isRegister && (
                <label className="block">
                  <span className="mb-2 block text-sm font-bold">Full name</span>
                  <span className="relative block"><UserRound className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required name="name" autoComplete="name" className="h-12 w-full rounded-xl border border-line pl-11 pr-4 text-sm outline-none transition focus:border-accent" placeholder="Your full name" /></span>
                </label>
              )}
              <label className="block">
                <span className="mb-2 block text-sm font-bold">Email address</span>
                <span className="relative block"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required type="email" name="email" autoComplete="email" className="h-12 w-full rounded-xl border border-line pl-11 pr-4 text-sm outline-none transition focus:border-accent" placeholder="you@example.com" /></span>
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-bold">Password</span>
                <span className="relative block"><LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} /><input required minLength={8} type={showPassword ? 'text' : 'password'} name="password" autoComplete={isRegister ? 'new-password' : 'current-password'} className="h-12 w-full rounded-xl border border-line pl-11 pr-12 text-sm outline-none transition focus:border-accent" placeholder="Minimum 8 characters" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink/45 hover:bg-surface" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
              </label>
              {isRegister && <label className="flex items-start gap-3 text-sm leading-5 text-ink/60"><input required type="checkbox" className="mt-1 h-4 w-4 accent-[#5B1343]" /><span>I agree to the Terms and acknowledge the Privacy Policy.</span></label>}
              {error && <p role="alert" className="rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm font-bold text-error">{error}</p>}
              <button disabled={busy} type="submit" className="h-12 w-full rounded-xl bg-accent-dark text-sm font-extrabold text-white shadow-subtle transition hover:bg-[#3E0D30] disabled:cursor-wait disabled:opacity-60">{busy ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}</button>
            </form>
            {notice && <p role="status" className="mt-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">{notice}</p>}

            <p className="mt-7 text-center text-sm text-ink/55">{isRegister ? 'Already have an account?' : 'New to MediFile?'} <Link to={`${isRegister ? '/login' : '/register'}${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`} className="font-extrabold text-accent-dark hover:underline">{isRegister ? 'Log in' : 'Create account'}</Link></p>
          </div>
        </section>
      </div>
    </main>
  )
}
