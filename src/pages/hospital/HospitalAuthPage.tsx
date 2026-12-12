import { useState } from 'react'
import { ArrowLeft, Building2, Eye, EyeOff, HeartPulse, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { signInWithPassword, signUpWithPassword } from '@/services/authService'
import { registerHospital } from '@/services/hospitalService'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'

export function HospitalAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate()
  const { refresh, userId, loading: authLoading } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isRegister = mode === 'register'

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))

    try {
      if (isRegister) {
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!user) {
          const result = await signUpWithPassword({
            name: String(form.get('administratorName')),
            email,
            password,
          })
          if (!result.session) {
            setNotice('Account created. Confirm your email, then sign in and revisit this page to submit hospital details and verification documents.')
            return
          }
        }
        await registerHospital({
          name: String(form.get('hospitalName')),
          registrationNumber: String(form.get('registrationNumber')),
          address: String(form.get('address')) || undefined,
          phone: String(form.get('phone')) || undefined,
          email,
          verificationDocuments: form.getAll('verificationDocuments').filter((file): file is File => file instanceof File),
        })
      } else {
        await signInWithPassword(email, password)
      }
      await refresh()
      navigate('/hospital')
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
          <Link to="/" className="flex items-center gap-2" aria-label="MediFile home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-accent-dark"><HeartPulse size={21} /></span>
            <span className="text-xl font-extrabold">MediFile</span>
          </Link>
          <div>
            <span className="inline-flex rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-white/80">Hospital portal</span>
            <h1 className="mt-5 max-w-md text-5xl font-extrabold leading-[1.05]">Secure care, clear permissions.</h1>
            <p className="mt-5 max-w-md text-base leading-7 text-white/65">Manage hospital workflows with patient consent for every record access.</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[['Patient', 'Consent'], ['Access', 'Controlled'], ['Audit', 'Logged']].map(([title, label]) => (
              <div key={title} className="rounded-xl border border-white/15 p-4"><ShieldCheck size={18} /><p className="mt-4 text-sm font-extrabold">{title}</p><p className="mt-1 text-xs text-white/55">{label}</p></div>
            ))}
          </div>
        </section>

        <section className="flex items-center px-6 py-10 sm:px-12 lg:px-16">
          <div className="w-full">
            <p className="text-xs font-extrabold uppercase text-accent-dark">{isRegister ? 'Hospital registration' : 'Hospital staff login'}</p>
            <h2 className="mt-3 text-3xl font-extrabold">{isRegister ? 'Register your hospital' : 'Log in to your hospital'}</h2>
            <p className="mt-3 text-sm leading-6 text-ink/55">{isRegister ? 'Create the hospital and its administrator account.' : 'Use your individual staff account.'}</p>

            <form className="mt-7 space-y-4" onSubmit={submit}>
              {isRegister && (
                <>
                  <Field label="Hospital name" name="hospitalName" icon={<Building2 size={18} />} placeholder="General Hospital" />
                  <Field label="Registration number" name="registrationNumber" icon={<ShieldCheck size={18} />} placeholder="Official registration number" />
                  <Field label="Administrator full name" name="administratorName" icon={<UserRound size={18} />} placeholder="Full name" />
                  <Field label="Hospital address" name="address" icon={<Building2 size={18} />} placeholder="Complete address" required={false} />
                  <Field label="Hospital phone" name="phone" icon={<Mail size={18} />} placeholder="+91..." required={false} />
                  <label className="block">
                    <span className="mb-2 block text-sm font-bold">Verification documents</span>
                    <input required multiple type="file" name="verificationDocuments" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="w-full rounded-xl border border-line p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-2 file:text-xs file:font-bold" />
                    <span className="mt-2 block text-xs leading-5 text-ink/50">Upload 1–5 registration or licensing documents (PDF, JPG, PNG; up to 10 MB each).</span>
                  </label>
                </>
              )}
              <Field label="Email address" name="email" type="email" icon={<Mail size={18} />} placeholder="admin@hospital.org" />
              {!(isRegister && userId) && (
                <label className="block">
                  <span className="mb-2 block text-sm font-bold">Password</span>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" size={18} />
                    <input required minLength={8} type={showPassword ? 'text' : 'password'} name="password" autoComplete={isRegister ? 'new-password' : 'current-password'} className="h-12 w-full rounded-xl border border-line pl-11 pr-12 text-sm outline-none transition focus:border-accent" placeholder="Minimum 8 characters" />
                    <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink/45 hover:bg-surface" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                  </span>
                </label>
              )}
              {error && <p role="alert" className="rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm font-bold text-error">{error}</p>}
              <button disabled={busy || authLoading} type="submit" className="h-12 w-full rounded-xl bg-accent-dark text-sm font-extrabold text-white shadow-subtle transition hover:bg-[#3E0D30] disabled:cursor-wait disabled:opacity-60">{busy ? 'Please wait...' : isRegister ? userId ? 'Submit for verification' : 'Create hospital account' : 'Log in'}</button>
              <button type="button" onClick={() => navigate('/hospital')} className="h-11 w-full rounded-xl border border-line text-sm font-bold hover:bg-surface">Preview hospital portal</button>
            </form>
            {notice && <p role="status" className="mt-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm font-bold text-success">{notice}</p>}
            <p className="mt-7 text-center text-sm text-ink/55">{isRegister ? 'Already registered?' : 'Need a hospital account?'} <Link to={isRegister ? '/hospital/login' : '/hospital/register'} className="font-extrabold text-accent-dark hover:underline">{isRegister ? 'Log in' : 'Register hospital'}</Link></p>
          </div>
        </section>
      </div>
    </main>
  )
}

function Field({ label, name, type = 'text', icon, placeholder, required = true }: { label: string; name: string; type?: string; icon: React.ReactNode; placeholder: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold">{label}</span>
      <span className="relative block">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35">{icon}</span>
        <input required={required} type={type} name={name} className="h-12 w-full rounded-xl border border-line pl-11 pr-4 text-sm outline-none transition focus:border-accent" placeholder={placeholder} />
      </span>
    </label>
  )
}
