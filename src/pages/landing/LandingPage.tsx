import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  Clock3,
  HeartPulse,
  LockKeyhole,
  Menu,
  ShieldCheck,
  Users,
  X,
  FileText,
  Activity,
  QrCode,
  History,
} from 'lucide-react'

const navLinks = ['How it works', 'Features', 'For Hospitals', 'Security']

const featureCards = [
  { icon: LockKeyhole, title: 'Secure storage', text: 'Private, encrypted record storage you control.' },
  { icon: ShieldCheck, title: 'Consent-based sharing', text: 'Nothing leaves your account without approval.' },
  { icon: History, title: 'Health timeline', text: 'See diagnoses, visits and uploads in one clear sequence.' },
  { icon: Users, title: 'Family profiles', text: 'Organize care for parents, children and dependants.' },
  { icon: QrCode, title: 'MediFile card', text: 'A digital identity card for fast, explicit sharing.' },
  { icon: Bell, title: 'Reminders', text: 'Stay ahead of appointments and follow-ups.' },
]

const steps = [
  { number: '01', title: 'Create account', text: 'Set up a private MediFile profile.' },
  { number: '02', title: 'Upload records', text: 'Keep reports and prescriptions together.' },
  { number: '03', title: 'Hospital requests access', text: 'A hospital asks only for what it needs.' },
  { number: '04', title: 'You approve', text: 'Grant, limit or revoke access anytime.' },
]

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="MediFile home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-dark text-white">
        <HeartPulse size={20} strokeWidth={2.4} />
      </span>
      <span className="text-xl font-extrabold text-ink">MediFile</span>
    </Link>
  )
}

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const reduceMotion = useReducedMotion()
  const reveal = reduceMotion ? {} : { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.2 }, transition: { duration: 0.55 } }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-50 border-b border-line/80 bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
            {navLinks.map((link) => (
              <a key={link} href={`#${link.toLowerCase().replaceAll(' ', '-')}`} className="text-sm font-semibold text-ink/70 transition hover:text-accent-dark">
                {link}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            <div className="relative">
              <button type="button" onClick={() => setLoginOpen((value) => !value)} aria-expanded={loginOpen} className="flex items-center gap-1 rounded-xl px-4 py-2.5 text-sm font-bold text-ink hover:bg-surface">
                Log in <ChevronDown size={16} />
              </button>
              {loginOpen && (
                <div className="absolute right-0 mt-2 w-44 rounded-xl border border-line bg-white p-2 shadow-subtle">
                  <Link to="/login" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface" onClick={() => setLoginOpen(false)}>User login</Link>
                  <Link to="/doctor/login" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface" onClick={() => setLoginOpen(false)}>Doctor login</Link>
                  <Link to="/hospital/login" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface" onClick={() => setLoginOpen(false)}>Hospital login</Link>
                </div>
              )}
            </div>
            <Link to="/register" className="rounded-xl bg-accent-dark px-5 py-3 text-sm font-bold text-white shadow-subtle transition hover:bg-[#3E0D30]">
              Get Started
            </Link>
          </div>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-line lg:hidden" onClick={() => setMenuOpen((value) => !value)} aria-label="Toggle navigation" aria-expanded={menuOpen}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {menuOpen && (
          <nav className="border-t border-line bg-bg px-5 py-5 lg:hidden" aria-label="Mobile navigation">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {navLinks.map((link) => <a key={link} href={`#${link.toLowerCase().replaceAll(' ', '-')}`} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 text-sm font-bold">{link}</a>)}
              <Link to="/login" className="mt-2 rounded-xl border border-line px-4 py-3 text-center text-sm font-bold">Log in</Link>
              <Link to="/register" className="mt-2 rounded-xl bg-accent-dark px-4 py-3 text-center text-sm font-bold text-white">Get Started</Link>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-line">
          <div className="mx-auto grid min-h-[590px] max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-[0.9fr_1.1fr] lg:px-8 lg:py-20">
            <motion.div {...reveal}>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-accent-dark">
                <ShieldCheck size={15} /> Built around patient consent
              </div>
              <h1 className="max-w-xl text-[44px] font-extrabold leading-[1.08] tracking-normal text-ink sm:text-[58px] lg:text-[68px]">
                Your Health.<br />Your Records.<br /><span className="text-accent-dark">Your Control.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-ink/65 sm:text-lg">
                A secure place to organize your medical records and share them only when you choose.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/register" className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-dark px-6 py-3.5 text-sm font-bold text-white shadow-subtle transition hover:bg-[#3E0D30]">
                  Get Started <ArrowRight size={17} />
                </Link>
                <Link to="/hospital/register" className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-6 py-3.5 text-sm font-bold text-ink transition hover:bg-surface">
                  <Building2 size={17} /> For Hospitals
                </Link>
              </div>
            </motion.div>

            <motion.div {...reveal} className="relative mx-auto w-full max-w-[620px]">
              <div className="rounded-2xl border border-line bg-surface p-3 shadow-subtle sm:p-5">
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  <div className="flex h-12 items-center justify-between border-b border-line px-4">
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-accent" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /></div>
                    <div className="h-7 w-7 rounded-full bg-surface" />
                  </div>
                  <div className="grid grid-cols-[76px_1fr] min-h-[390px] sm:grid-cols-[150px_1fr]">
                    <aside className="border-r border-line bg-[#FCFCFC] p-3 sm:p-4">
                      <div className="mb-5 h-8 rounded-lg bg-accent-dark/10" />
                      {[FileText, Activity, Users, Clock3].map((Icon, index) => <div key={index} className={`mb-2 flex h-9 items-center gap-2 rounded-lg px-2 ${index === 0 ? 'bg-accent-dark text-white' : 'text-ink/40'}`}><Icon size={16} /><span className="hidden text-xs font-bold sm:block">{['Records', 'Timeline', 'Family', 'Access'][index]}</span></div>)}
                    </aside>
                    <div className="p-4 sm:p-6">
                      <div className="mb-5 flex items-end justify-between"><div><p className="text-xs font-bold text-ink/45">Overview</p><p className="mt-1 text-lg font-extrabold">Good morning, Anika</p></div><div className="grid h-9 w-9 place-items-center rounded-lg border border-line"><QrCode size={16} /></div></div>
                      <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        {[['12', 'Records'], ['4', 'Requests'], ['3', 'Profiles']].map(([value, label]) => <div key={label} className="rounded-xl border border-line p-3"><p className="text-lg font-extrabold sm:text-xl">{value}</p><p className="mt-1 text-[10px] font-bold text-ink/45 sm:text-xs">{label}</p></div>)}</div>
                      <div className="mt-4 rounded-xl border border-line p-4">
                        <div className="flex items-center justify-between"><p className="text-xs font-extrabold">Recent records</p><p className="text-xs font-bold text-accent-dark">View all</p></div>
                        {[['Blood test', 'Dec 03'], ['Consultation', 'Nov 28'], ['Prescription', 'Nov 16']].map(([title, date]) => <div key={title} className="mt-3 flex items-center gap-3 border-t border-line pt-3"><div className="grid h-8 w-8 place-items-center rounded-lg bg-surface"><FileText size={14} /></div><div className="flex-1"><p className="text-xs font-bold">{title}</p><p className="mt-0.5 text-[10px] text-ink/45">Verified upload</p></div><p className="text-[10px] font-bold text-ink/45">{date}</p></div>)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-5 -left-2 hidden rounded-xl border border-line bg-white p-4 shadow-subtle sm:block">
                <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-success/10 text-success"><Check size={18} /></span><div><p className="text-xs font-extrabold">Access approved</p><p className="mt-1 text-[10px] text-ink/45">City Hospital · 10 min ago</p></div></div>
              </div>
            </motion.div>
          </div>
        </section>

        <section id="how-it-works" className="py-20 lg:py-24">
          <motion.div {...reveal} className="mx-auto max-w-7xl px-5 lg:px-8">
            <div className="max-w-xl"><p className="text-xs font-extrabold uppercase text-accent-dark">How MediFile works</p><h2 className="mt-3 text-3xl font-extrabold leading-tight sm:text-4xl">Four steps. One clear record of your care.</h2></div>
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step) => <div key={step.number} className="bg-white p-6 lg:p-8"><p className="text-xs font-extrabold text-accent">{step.number}</p><h3 className="mt-8 text-lg font-extrabold">{step.title}</h3><p className="mt-3 text-sm leading-6 text-ink/55">{step.text}</p></div>)}
            </div>
          </motion.div>
        </section>

        <section id="features" className="border-y border-line bg-surface py-20 lg:py-24">
          <motion.div {...reveal} className="mx-auto max-w-7xl px-5 lg:px-8">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div className="max-w-xl"><p className="text-xs font-extrabold uppercase text-accent-dark">Features</p><h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Everything needed to stay in control</h2></div><p className="max-w-sm text-sm leading-6 text-ink/55">Built for the moments when you need the right information, available quickly and only by permission.</p></div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featureCards.map(({ icon: Icon, title, text }) => <div key={title} className="rounded-xl border border-line bg-white p-6"><span className="grid h-11 w-11 place-items-center rounded-xl bg-surface text-accent-dark"><Icon size={21} /></span><h3 className="mt-5 text-base font-extrabold">{title}</h3><p className="mt-2 text-sm leading-6 text-ink/55">{text}</p></div>)}
            </div>
          </motion.div>
        </section>

        <section id="for-hospitals" className="py-20 lg:py-24">
          <motion.div {...reveal} className="mx-auto grid max-w-7xl gap-5 px-5 lg:grid-cols-2 lg:px-8">
            <div className="rounded-2xl border border-line p-7 sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-xl bg-surface text-accent-dark"><HeartPulse size={23} /></span><p className="mt-8 text-xs font-extrabold uppercase text-accent-dark">For users</p><h2 className="mt-3 text-3xl font-extrabold">One home for every health record.</h2><p className="mt-4 max-w-md text-sm leading-7 text-ink/55">Upload reports, track your history and decide exactly who can view it.</p><Link to="/register" className="mt-7 inline-flex items-center gap-2 text-sm font-extrabold text-accent-dark">Create free account <ArrowRight size={16} /></Link></div>
            <div className="rounded-2xl bg-accent-dark p-7 text-white sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-xl bg-white/10"><Building2 size={23} /></span><p className="mt-8 text-xs font-extrabold uppercase text-accent">For hospitals</p><h2 className="mt-3 text-3xl font-extrabold">Request access. Receive consent.</h2><p className="mt-4 max-w-md text-sm leading-7 text-white/65">A secure workflow for hospitals to request records and complete care with patient approval.</p><Link to="/hospital/register" className="mt-7 inline-flex items-center gap-2 text-sm font-extrabold text-white">Register hospital <ArrowRight size={16} /></Link></div>
          </motion.div>
        </section>

        <section id="security" className="border-t border-line py-20 lg:py-24">
          <motion.div {...reveal} className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
            <div><p className="text-xs font-extrabold uppercase text-accent-dark">Security & privacy</p><h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Privacy is a permission, not a setting.</h2></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[['Private storage', 'Files stay private and are delivered through short-lived access links.'], ['Time-limited access', 'Approved access ends when its permitted window is over.'], ['Complete audit trail', 'Every record access is logged for patient visibility.'], ['Revoke anytime', 'Withdraw access and keep control of future sharing.']].map(([title, text]) => <div key={title} className="border-t border-line pt-5"><div className="flex items-center gap-2 text-sm font-extrabold"><ShieldCheck size={16} className="text-success" />{title}</div><p className="mt-2 text-sm leading-6 text-ink/55">{text}</p></div>)}
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
          <div className="flex flex-col justify-between gap-8 sm:flex-row sm:items-center"><Logo /><div className="flex flex-wrap gap-5 text-sm font-bold text-ink/60"><Link to="/privacy" className="hover:text-ink">Privacy</Link><Link to="/terms" className="hover:text-ink">Terms</Link><a href="mailto:support@medifile.app" className="hover:text-ink">Contact</a></div></div>
          <div className="mt-8 border-t border-line pt-6 text-xs text-ink/45">© 2026 MediFile. Your health, records and control.</div>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
