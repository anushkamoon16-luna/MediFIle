import { Building2, CalendarDays, ShieldCheck, Users } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

export function HospitalDashboardPage() {
  const { hospitalMemberships, activeHospitalId, setActiveHospitalId, signOut } = useAuth()
  const membership = hospitalMemberships.find((item) => item.hospitalId === activeHospitalId) ?? hospitalMemberships[0]

  return (
    <main className="min-h-screen bg-[#FAFAFB] p-5 text-ink lg:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-dark text-white"><Building2 size={21} /></span>
            <div>
              <p className="text-xs font-bold text-ink/45">Verified hospital</p>
              <h1 className="text-xl font-extrabold">{membership?.hospitalName ?? 'Hospital portal'}</h1>
            </div>
          </div>
          <div className="flex gap-2">
            {hospitalMemberships.length > 1 && (
              <select value={activeHospitalId ?? ''} onChange={(event) => setActiveHospitalId(event.target.value)} className="h-10 rounded-lg border border-line px-3 text-sm">
                {hospitalMemberships.map((item) => <option key={item.hospitalId} value={item.hospitalId}>{item.hospitalName}</option>)}
              </select>
            )}
            <button type="button" onClick={() => void signOut()} className="h-10 rounded-lg border border-line px-4 text-sm font-bold">Sign out</button>
          </div>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Patient directory', detail: 'View consented patients', icon: Users },
            { label: 'Appointments', detail: 'Manage hospital workflow', icon: CalendarDays },
            { label: 'Active permissions', detail: 'Consent-controlled access', icon: ShieldCheck },
          ].map(({ label, detail, icon: Icon }) => (
            <div key={label} className="rounded-2xl border border-line bg-white p-5">
              <Icon size={20} className="text-accent-dark" />
              <h2 className="mt-5 font-extrabold">{label}</h2>
              <p className="mt-1 text-sm text-ink/55">{detail}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  )
}
