import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Moon, Scale, X } from 'lucide-react'
import { deleteDailySymptom, listDailySymptoms, saveDailySymptom } from '@/services/patientDataService'

type TrackerData = {
  mood: string
  symptoms: string[]
  genitalHealth: string
  weight: string
  sleep: string
  water: string
  activity: string
  notes: string
}

const emptyTracker: TrackerData = {
  mood: '', symptoms: [], genitalHealth: '', weight: '', sleep: '', water: '', activity: '', notes: '',
}

const moodOptions = ['Normal', 'Happy', 'Frisky', 'Mood swings', 'Angry']
const symptomOptions = ['Everything is fine', 'Cramps', 'Tender breasts', 'Headache', 'Acne', 'Fatigue', 'Nausea', 'Back pain', 'Bloating']
const genitalHealthOptions = ['No issues', 'Irritation', 'Itching', 'Pain', 'Swelling', 'Unusual odor', 'Skin changes', 'Other']

function trackerHasEntry(entry: TrackerData | undefined) {
  if (!entry) return false
  return Boolean(entry.mood || entry.symptoms.length || entry.genitalHealth || entry.weight || entry.sleep || entry.water || entry.activity || entry.notes)
}

function SelectionButton({ label, selected, onClick, compact = false }: { label: string, selected: boolean, onClick: () => void, compact?: boolean }) {
  return <button type="button" aria-pressed={selected} onClick={onClick} className={`flex shrink-0 flex-col items-center justify-between ${compact ? 'w-[84px]' : 'w-[92px]'} text-center`}>
    <span className={`grid ${compact ? 'h-14 w-14' : 'h-16 w-16'} place-items-center rounded-full border text-sm font-extrabold transition ${selected ? 'border-[#F0A1C2] bg-[#F06FA4] text-white shadow-[0_8px_18px_rgba(240,111,164,.22)]' : 'border-[#F4C9DC] bg-[#FFF4F8] text-[#CE5D8A]'}`}>
      {label === 'Normal' ? 'N' : label === 'Happy' ? 'H' : label === 'Frisky' ? 'F' : label === 'Mood swings' ? 'MS' : label === 'Angry' ? 'A' : label === 'Everything is fine' ? 'OK' : label === 'Cramps' ? 'CR' : label === 'Tender breasts' ? 'TB' : label === 'Headache' ? 'HE' : label === 'Acne' ? 'AC' : label === 'Fatigue' ? 'F' : label === 'Nausea' ? 'N' : label === 'Back pain' ? 'BP' : label === 'Bloating' ? 'BL' : label.slice(0, 2).toUpperCase()}
    </span>
    <span className="mt-2 min-h-8 w-full text-[11px] leading-4 text-ink/55">{label}</span>
  </button>
}

export default function SymptomTrackerPage() {
  const [trackers, setTrackers] = useState<Record<string, TrackerData>>({})
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const entry = trackers[selectedDate] ?? emptyTracker
  const [saveMessage, setSaveMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    listDailySymptoms()
      .then((rows) => {
        if (!active) return
        setTrackers(Object.fromEntries(rows.map((row) => [row.recorded_at, {
          mood: row.mood ?? '',
          symptoms: row.symptom ? String(row.symptom).split(',').map((item: string) => item.trim()).filter(Boolean) : [],
          genitalHealth: row.genital_health ?? '',
          weight: row.weight_kg === null ? '' : String(row.weight_kg),
          sleep: row.sleep_hours === null ? '' : String(row.sleep_hours),
          water: row.water_ml === null ? '' : String(row.water_ml),
          activity: row.activity ?? '',
          notes: row.notes ?? '',
        }])))
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load daily symptom entries.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function update(next: Partial<TrackerData>) {
    const updated = { ...entry, ...next }
    setTrackers((current) => ({ ...current, [selectedDate]: updated }))
    setSaveMessage('')
    setError('')
  }

  async function saveEntry() {
    setSaving(true)
    setError('')
    try {
      await saveDailySymptom({
        recordedAt: selectedDate,
        mood: entry.mood,
        symptoms: entry.symptoms,
        genitalHealth: entry.genitalHealth,
        weight: entry.weight,
        sleep: entry.sleep,
        water: entry.water,
        activity: entry.activity,
        notes: entry.notes,
      })
      setSaveMessage(`Symptoms saved for ${new Date(`${selectedDate}T12:00:00`).toLocaleDateString()}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save daily symptoms.')
    } finally {
      setSaving(false)
    }
  }

  async function clearDay() {
    setError('')
    try {
      await deleteDailySymptom(selectedDate)
      setTrackers((current) => {
        const next = { ...current }
        delete next[selectedDate]
        return next
      })
      setSaveMessage('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not clear this day.')
    }
  }

  function moveMonth(offset: number) {
    const date = new Date(`${selectedDate}T12:00:00`)
    date.setMonth(date.getMonth() + offset, 1)
    setSelectedDate(date.toISOString().slice(0, 10))
  }

  const monthStart = new Date(`${selectedDate.slice(0, 7)}-01T12:00:00`)
  const monthDates = Array.from({ length: new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate() }, (_, index) => new Date(monthStart.getFullYear(), monthStart.getMonth(), index + 1, 12))

  function toggleSymptom(label: string) {
    const symptoms = entry.symptoms.includes(label) ? entry.symptoms.filter((item) => item !== label) : [...entry.symptoms, label]
    update({ symptoms })
  }

  return <div className="mx-auto max-w-5xl">
    <div className="mx-auto max-w-3xl">
      <section className="mb-6 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => moveMonth(-1)} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Previous month"><ChevronLeft size={18} /></button>
          <label className="flex items-center gap-2"><CalendarDays size={18} className="text-[#D36A9B]" /><span className="sr-only">Choose month</span><input type="month" value={selectedDate.slice(0, 7)} onChange={(event) => setSelectedDate(`${event.target.value}-01`)} className="h-9 border-0 bg-transparent text-base font-extrabold text-ink outline-none" /></label>
          <button type="button" onClick={() => moveMonth(1)} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Next month"><ChevronRight size={18} /></button>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2" aria-label="Days in selected month">
          {monthDates.map((date) => {
            const dateKey = date.toISOString().slice(0, 10)
            const hasEntry = trackerHasEntry(trackers[dateKey])
            const selected = dateKey === selectedDate
            const today = dateKey === new Date().toISOString().slice(0, 10)
            return <button type="button" key={dateKey} onClick={() => setSelectedDate(dateKey)} aria-label={date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })} aria-pressed={selected} className="shrink-0 text-center">
              <span className="block text-[10px] font-bold uppercase text-ink/45">{date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
              <span className={`mt-2 grid h-11 w-11 place-items-center rounded-full text-sm font-extrabold transition ${selected ? 'bg-[#F06FA4] text-white ring-2 ring-[#F06FA4] ring-offset-2' : hasEntry ? 'bg-[#FFB4D1] text-white' : today ? 'border-2 border-[#F06FA4] text-[#D36A9B]' : 'bg-surface text-ink/65'}`}>{date.getDate()}</span>
            </button>
          })}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <label className="rounded-2xl border border-line bg-white p-3 text-center"><Scale className="mx-auto text-[#66BFD1]" size={21} /><span className="mt-2 block text-sm font-extrabold">Weight</span><input aria-label="Weight" type="number" value={entry.weight} onChange={(event) => update({ weight: event.target.value })} placeholder="kg" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
        <label className="rounded-2xl border border-line bg-white p-3 text-center"><Moon className="mx-auto fill-[#55BED1] text-[#55BED1]" size={23} /><span className="mt-2 block text-sm font-extrabold">Sleep</span><input aria-label="Sleep hours" type="number" value={entry.sleep} onChange={(event) => update({ sleep: event.target.value })} placeholder="hours" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
        <label className="rounded-2xl border border-line bg-white p-3 text-center"><span className="mx-auto block h-6 w-6 rounded-b-lg rounded-t-sm bg-[#39AFC8]" /><span className="mt-2 block text-sm font-extrabold">Water</span><input aria-label="Water intake" type="number" value={entry.water} onChange={(event) => update({ water: event.target.value })} placeholder="ml" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
      </div>

      <section className="mt-7"><h2 className="text-lg font-extrabold">Mood</h2><div className="mt-4 flex gap-2 overflow-x-auto pb-2">{moodOptions.map((label) => <SelectionButton key={label} label={label} selected={entry.mood === label} onClick={() => update({ mood: entry.mood === label ? '' : label })} compact />)}</div></section>

      <section className="mt-7"><h2 className="text-lg font-extrabold">Symptoms</h2><div className="mt-4 flex gap-2 overflow-x-auto pb-2">{symptomOptions.map((label) => <SelectionButton key={label} label={label} selected={entry.symptoms.includes(label)} onClick={() => toggleSymptom(label)} />)}</div></section>

      <section className="mt-7"><h2 className="text-lg font-extrabold">Genital health</h2><div className="mt-4 flex gap-2 overflow-x-auto pb-2">{genitalHealthOptions.map((label) => <SelectionButton key={label} label={label} selected={entry.genitalHealth === label} onClick={() => update({ genitalHealth: entry.genitalHealth === label ? '' : label })} compact />)}</div></section>

      <section className="mt-7"><h2 className="text-lg font-extrabold">Physical activity</h2><select value={entry.activity} onChange={(event) => update({ activity: event.target.value })} className="mt-3 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm"><option value="">Select activity</option><option>Did not exercise</option><option>Yoga</option><option>Aerobic</option><option>Dance</option><option>Swimming</option><option>Sports</option><option>Running</option><option>Cycling</option><option>Walking</option></select></section>

      <section className="mt-7"><h2 className="text-lg font-extrabold">Notes</h2><textarea value={entry.notes} onChange={(event) => update({ notes: event.target.value })} placeholder="Add a note for this day..." className="mt-3 h-28 w-full resize-none rounded-xl border border-line bg-white p-4 text-sm outline-none focus:border-accent" /></section>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4"><div><p className="text-sm text-ink/55">Entries are saved to your MediFile account.</p>{loading && <p role="status" className="mt-1 text-xs text-ink/45">Loading symptom entries...</p>}{error && <p role="alert" className="mt-1 text-xs text-error">{error}</p>}{saveMessage && <p role="status" className="mt-1 text-xs font-bold text-success">{saveMessage}</p>}</div><div className="flex gap-2"><button type="button" disabled={saving || loading} onClick={() => void saveEntry()} className="h-10 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save symptoms'}</button><button type="button" disabled={saving || loading} onClick={() => void clearDay()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-error px-3 text-sm font-bold text-error disabled:opacity-50"><X size={15} /> Clear day</button></div></div>
    </div>
  </div>
}
