import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, HeartPulse, ShieldCheck, Stethoscope, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { resolveShare, type ResolvedShare } from '@/services/sharingService'

export default function ShareDestinationPage() {
  const { type, code } = useParams()
  const { loading, userId } = useAuth()
  const [share, setShare] = useState<ResolvedShare | null>(null)
  const [error, setError] = useState('')
  const shareType = type === 'patient' || type === 'doctor' ? type : null

  useEffect(() => {
    let active = true
    if (loading || !userId || !shareType || !code) return
    resolveShare(code, shareType)
      .then((result) => { if (active) setShare(result) })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not open this share link.') })
    return () => { active = false }
  }, [loading, userId, shareType, code])

  if (loading) return <ShareMessage title="Checking your MediFile session..." />
  if (!shareType) return <ShareMessage title="This share link is invalid" />
  if (!userId) return <ShareMessage title="Sign in to open this secure share">
    <Link to={`/login?returnTo=${encodeURIComponent(`/share/${shareType}/${code ?? ''}`)}`} className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-accent-dark px-5 text-sm font-bold text-white">Sign in</Link>
  </ShareMessage>
  if (error) return <ShareMessage title="Could not open this share" detail={error} />
  if (!share) return <ShareMessage title="Loading secure profile..." />

  if (share.type === 'doctor') {
    return (
      <ShareCard icon={<Stethoscope size={28} />} eyebrow="MediFile doctor profile" title={share.fullName} subtitle={`${share.specialization} · ${share.qualification}`}>
        <Detail label="Registration" value={share.registrationNumber} />
        <Detail label="Experience" value={`${share.experienceYears} years`} />
        <Detail label="Availability" value={share.availability} />
        <Detail label="Phone" value={share.phone || 'Not provided'} />
      </ShareCard>
    )
  }

  return (
    <ShareCard
      icon={<UserRound size={28} />}
      eyebrow={share.familyMemberId ? 'MediFile family member profile' : 'MediFile patient profile'}
      title={share.fullName}
      subtitle={share.familyMemberId
        ? 'This code identifies only this family profile. Its guardian must approve any hospital access request.'
        : 'Patient identity confirmed. Medical records remain private until the patient approves an access request.'}
    />
  )
}

function ShareMessage({ title, detail, children }: { title: string, detail?: string, children?: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-surface p-5">
      <section className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-subtle">
        <ShieldCheck className="mx-auto text-accent-dark" size={36} />
        <h1 className="mt-5 text-2xl font-extrabold">{title}</h1>
        {detail && <p className="mt-3 text-sm leading-6 text-ink/55">{detail}</p>}
        {children}
        <Link to="/" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-accent-dark"><ArrowLeft size={16} />Back to MediFile</Link>
      </section>
    </main>
  )
}

function ShareCard({ icon, eyebrow, title, subtitle, children }: { icon: React.ReactNode, eyebrow: string, title: string, subtitle: string, children?: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-surface p-5">
      <section className="w-full max-w-xl rounded-2xl border border-line bg-white p-6 shadow-subtle sm:p-8">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-accent-dark text-white">{icon}</span>
          <div>
            <p className="flex items-center gap-1 text-xs font-extrabold uppercase text-accent-dark"><HeartPulse size={13} />{eyebrow}</p>
            <h1 className="mt-1 text-2xl font-extrabold">{title}</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-ink/55">{subtitle}</p>
        {children && <div className="mt-6 grid gap-3 sm:grid-cols-2">{children}</div>}
      </section>
    </main>
  )
}

function Detail({ label, value }: { label: string, value: string }) {
  return <div className="rounded-xl border border-line p-4"><p className="text-xs font-bold text-ink/45">{label}</p><p className="mt-2 text-sm font-extrabold">{value}</p></div>
}
