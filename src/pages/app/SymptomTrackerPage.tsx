import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Moon, Scale } from 'lucide-react'
import { localDate, localDateFromDate } from '@/lib/appointments'
import { deleteDailySymptom, listDailySymptoms, saveDailySymptom } from '@/services/patientDataService'

type TrackerData = {
  mood: string
  symptoms: string[]
  customSymptoms: string
  genitalHealth: string[]
  genitalNotes: string
  digestiveSymptoms: string[]
  otherActivities: string[]
  customOtherActivity: string
  activities: string[]
  weight: string
  sleep: string
  water: string
  bodyTemperature: string
  notes: string
}

const emptyTracker: TrackerData = {
  mood: '',
  symptoms: [],
  customSymptoms: '',
  genitalHealth: [],
  genitalNotes: '',
  digestiveSymptoms: [],
  otherActivities: [],
  customOtherActivity: '',
  activities: [],
  weight: '',
  sleep: '',
  water: '',
  bodyTemperature: '',
  notes: '',
}

const moodOptions = [
  'Calm', 'Happy', 'Energetic', 'Frisky', 'Moody', 'Irritated', 'Sad', 'Anxious',
  'Suppressed', 'Feeling guilty', 'Obsessive thoughts', 'Low energy', 'Apathetic',
  'Confused', 'Worried', 'Self-critical', 'Relaxed', 'Overwhelmed', 'Motivated',
  'Tense', 'Lonely', 'Hopeful', 'Restless', 'Emotional',
]
const symptomOptions = [
  'Everything is fine', 'Cramps', 'Tender breasts', 'Headache', 'Backache', 'Fatigue',
  'Cravings', 'Insomnia', 'Back pain', 'Hot flashes', 'Night sweats', 'Joint pain',
  'Brain fog', 'Dry skin', 'Dry eyes', 'Nausea', 'Acne', 'Dizziness', 'Fever',
]
const genitalHealthOptions = [
  'No issues', 'Itching', 'Pain', 'Irritation', 'Soreness', 'Swelling', 'Unusual odor',
  'Dryness', 'Discharge: clear', 'Discharge: white', 'Discharge: yellow/green',
  'Discharge: bloody', 'Discharge: other',
]
const digestiveOptions = ['Nausea', 'Bloating', 'Constipation', 'Diarrhea', 'Vomiting']
const otherActivityOptions = [
  'Travel', 'Stress', 'Meditation', 'Journaling', 'Kegel exercises', 'Breathing exercises',
  'Disease or injury', 'Alcohol',
]
const physicalActivityOptions = [
  'Exercise', "Didn't exercise", 'Yoga', 'Gym', 'Aerobic', 'Dancing', 'Swimming',
  'Team sports', 'Running', 'Cycling', 'Walking', 'Skipping',
]

function splitList(value: string | null | undefined) {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : []
}

function trackerHasEntry(entry: TrackerData | undefined) {
  if (!entry) return false
  return Boolean(entry.mood || entry.symptoms.length || entry.customSymptoms || entry.genitalHealth.length
    || entry.genitalNotes || entry.digestiveSymptoms.length || entry.otherActivities.length
    || entry.customOtherActivity || entry.activities.length || entry.weight || entry.sleep
    || entry.water || entry.bodyTemperature || entry.notes)
}

function Choice({ label, selected, onClick }: { label: string, selected: boolean, onClick: () => void }) {
  return <button
    type="button"
    aria-pressed={selected}
    onClick={onClick}
    className={`rounded-full border px-3 py-2 text-xs font-bold transition ${selected
      ? 'border-[#D85F91] bg-[#F06FA4] text-white'
      : 'border-[#F4C9DC] bg-[#FFF4F8] text-[#A34C73] hover:border-[#E58BAE]'}`}
  >
    {label}
  </button>
}

function toggleList(values: string[], value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

function extractCustom(values: string[], prefix: string) {
  const custom = values.find((value) => value.startsWith(prefix))
  return {
    selected: values.filter((value) => !value.startsWith(prefix)),
    custom: custom ? custom.slice(prefix.length).trim() : '',
  }
}

export default function SymptomTrackerPage() {
  const [trackers, setTrackers] = useState<Record<string, TrackerData>>({})
  const [selectedDate, setSelectedDate] = useState(() => localDate(0))
  const [calendarOpen, setCalendarOpen] = useState(false)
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
        setTrackers(Object.fromEntries(rows.map((row) => {
          const symptoms = splitList(row.symptom)
          const genital = extractCustom(splitList(row.genital_health), 'Other: ')
          const activities = extractCustom(splitList(row.activity), 'Other: ')
          const otherActivities = extractCustom(row.other_activities ?? [], 'Other: ')
          return [row.recorded_at, {
            mood: row.mood ?? '',
            symptoms: symptoms.filter((value) => !value.startsWith('Other: ')),
            customSymptoms: extractCustom(symptoms, 'Other: ').custom,
            genitalHealth: genital.selected,
            genitalNotes: genital.custom,
            digestiveSymptoms: row.digestive_symptoms ?? [],
            otherActivities: otherActivities.selected,
            customOtherActivity: otherActivities.custom,
            activities: activities.selected,
            weight: row.weight_kg === null ? '' : String(row.weight_kg),
            sleep: row.sleep_hours === null ? '' : String(row.sleep_hours),
            water: row.water_ml === null ? '' : String(row.water_ml),
            bodyTemperature: row.body_temperature_c === null ? '' : String(row.body_temperature_c),
            notes: row.notes ?? '',
          }]
        })))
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
        symptoms: [...entry.symptoms, ...(entry.customSymptoms.trim() ? [`Other: ${entry.customSymptoms.trim()}`] : [])],
        genitalHealth: [...entry.genitalHealth, ...(entry.genitalNotes.trim() ? [`Other: ${entry.genitalNotes.trim()}`] : [])],
        digestiveSymptoms: entry.digestiveSymptoms,
        otherActivities: [...entry.otherActivities, ...(entry.customOtherActivity.trim() ? [`Other: ${entry.customOtherActivity.trim()}`] : [])],
        activities: entry.activities,
        bodyTemperature: entry.bodyTemperature,
        weight: entry.weight,
        sleep: entry.sleep,
        water: entry.water,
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
    setSelectedDate(localDateFromDate(date))
  }

  const selectedDateValue = new Date(`${selectedDate}T12:00:00`)
  const monthStart = new Date(selectedDateValue.getFullYear(), selectedDateValue.getMonth(), 1, 12)
  const monthDates = Array.from(
    { length: new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate() },
    (_, index) => new Date(monthStart.getFullYear(), monthStart.getMonth(), index + 1, 12),
  )
  const calendarCells: Array<Date | null> = [
    ...Array.from({ length: monthStart.getDay() }, () => null),
    ...monthDates,
  ]
  const dateStrip = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(selectedDateValue)
    date.setDate(date.getDate() + index - 3)
    return date
  })

  function toggleSymptom(label: string) {
    update({ symptoms: toggleList(entry.symptoms, label) })
  }

  function toggleActivity(label: string) {
    if (label === "Didn't exercise") {
      update({ activities: entry.activities.includes(label) ? [] : [label] })
      return
    }
    update({
      activities: toggleList(entry.activities.filter((item) => item !== "Didn't exercise"), label),
    })
  }

  function toggleGenital(label: string) {
    if (label === 'No issues') {
      update({ genitalHealth: entry.genitalHealth.includes(label) ? [] : [label] })
      return
    }
    update({ genitalHealth: toggleList(entry.genitalHealth.filter((item) => item !== 'No issues'), label) })
  }

  return <div className="mx-auto max-w-5xl">
    <div className="mx-auto max-w-3xl">
      <section className="mb-6 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setSelectedDate((current) => {
            const date = new Date(`${current}T12:00:00`)
            date.setDate(date.getDate() - 1)
            return localDateFromDate(date)
          })} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Previous day"><ChevronLeft size={18} /></button>
          <p className="text-sm font-extrabold">{selectedDateValue.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
          <button type="button" onClick={() => setSelectedDate((current) => {
            const date = new Date(`${current}T12:00:00`)
            date.setDate(date.getDate() + 1)
            return localDateFromDate(date)
          })} className="grid h-9 w-9 place-items-center rounded-lg border border-line" aria-label="Next day"><ChevronRight size={18} /></button>
          <button type="button" onClick={() => setCalendarOpen((open) => !open)} className="ml-2 inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-bold" aria-label={calendarOpen ? 'Close full calendar' : 'Open full calendar'}>
            <CalendarDays size={16} /> {calendarOpen ? 'Close' : 'Calendar'}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1" aria-label="Selected date strip">
          {dateStrip.map((date) => {
            const dateKey = localDateFromDate(date)
            const hasEntry = trackerHasEntry(trackers[dateKey])
            const selected = dateKey === selectedDate
            return <button type="button" key={dateKey} onClick={() => setSelectedDate(dateKey)} aria-label={date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })} aria-pressed={selected} data-has-entry={hasEntry} className="flex min-w-0 flex-col items-center rounded-xl py-2">
              <span className="text-[10px] font-bold uppercase text-ink/45">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className={`mt-1 grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold ${selected ? 'bg-[#F06FA4] text-white ring-2 ring-[#F06FA4] ring-offset-2' : hasEntry ? 'bg-[#FFB4D1] text-white' : 'text-ink/65'}`}>{date.getDate()}</span>
            </button>
          })}
        </div>
        {calendarOpen && <div className="mt-3 border-t border-line pt-4">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month" className="grid h-8 w-8 place-items-center rounded-lg border border-line"><ChevronLeft size={16} /></button>
            <p className="text-sm font-extrabold">{monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
            <button type="button" onClick={() => moveMonth(1)} aria-label="Next month" className="grid h-8 w-8 place-items-center rounded-lg border border-line"><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day} className="py-2 text-[10px] font-bold uppercase text-ink/45">{day}</span>)}
            {calendarCells.map((date, index) => {
              if (!date) return <span key={`empty-${index}`} aria-hidden="true" />
              const dateKey = localDateFromDate(date)
              const hasEntry = trackerHasEntry(trackers[dateKey])
              const selected = dateKey === selectedDate
              return <button type="button" key={dateKey} onClick={() => setSelectedDate(dateKey)} aria-label={date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })} aria-pressed={selected} data-has-entry={hasEntry} className={`mx-auto grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${selected ? 'bg-[#F06FA4] text-white' : hasEntry ? 'bg-[#FFB4D1] text-white' : 'text-ink/70 hover:bg-surface'}`}>{date.getDate()}</button>
            })}
          </div>
          <p className="mt-3 text-center text-xs text-ink/50">Pink dates have saved symptom information.</p>
        </div>}
      </section>

      <section>
        <h2 className="text-lg font-extrabold">Mood</h2>
        <div className="mt-3 flex flex-wrap gap-2">{moodOptions.map((label) => <Choice key={label} label={label} selected={entry.mood === label} onClick={() => update({ mood: entry.mood === label ? '' : label })} />)}</div>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Symptoms</h2>
        <div className="mt-3 flex flex-wrap gap-2">{symptomOptions.map((label) => <Choice key={label} label={label} selected={entry.symptoms.includes(label)} onClick={() => toggleSymptom(label)} />)}</div>
        <label className="mt-3 block text-sm font-bold">Add another symptom<input value={entry.customSymptoms} onChange={(event) => update({ customSymptoms: event.target.value })} placeholder="Describe another symptom" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Genital &amp; reproductive health</h2>
        <p className="mt-1 text-xs text-ink/50">Optional; choose only what is relevant to you.</p>
        <div className="mt-3 flex flex-wrap gap-2">{genitalHealthOptions.map((label) => <Choice key={label} label={label} selected={entry.genitalHealth.includes(label)} onClick={() => toggleGenital(label)} />)}</div>
        <label className="mt-3 block text-sm font-bold">Other genital or discharge details<input value={entry.genitalNotes} onChange={(event) => update({ genitalNotes: event.target.value })} placeholder="Optional details" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Digestion &amp; stool</h2>
        <div className="mt-3 flex flex-wrap gap-2">{digestiveOptions.map((label) => <Choice key={label} label={label} selected={entry.digestiveSymptoms.includes(label)} onClick={() => update({ digestiveSymptoms: toggleList(entry.digestiveSymptoms, label) })} />)}</div>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Other</h2>
        <div className="mt-3 flex flex-wrap gap-2">{otherActivityOptions.map((label) => <Choice key={label} label={label} selected={entry.otherActivities.includes(label)} onClick={() => update({ otherActivities: toggleList(entry.otherActivities, label) })} />)}</div>
        <label className="mt-3 block text-sm font-bold">Other activity or event<input value={entry.customOtherActivity} onChange={(event) => update({ customOtherActivity: event.target.value })} placeholder="Add another activity or event" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm" /></label>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Physical activity</h2>
        <div className="mt-3 flex flex-wrap gap-2">{physicalActivityOptions.map((label) => <Choice key={label} label={label} selected={entry.activities.includes(label)} onClick={() => toggleActivity(label)} />)}</div>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Daily measurements</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="rounded-2xl border border-line bg-white p-3 text-center"><Scale className="mx-auto text-[#66BFD1]" size={21} /><span className="mt-2 block text-sm font-extrabold">Weight</span><input aria-label="Weight" type="number" min="0" step="0.1" value={entry.weight} onChange={(event) => update({ weight: event.target.value })} placeholder="kg" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
          <label className="rounded-2xl border border-line bg-white p-3 text-center"><Moon className="mx-auto fill-[#55BED1] text-[#55BED1]" size={23} /><span className="mt-2 block text-sm font-extrabold">Sleep</span><input aria-label="Sleep hours" type="number" min="0" max="24" step="0.1" value={entry.sleep} onChange={(event) => update({ sleep: event.target.value })} placeholder="hours" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
          <label className="rounded-2xl border border-line bg-white p-3 text-center"><span className="mx-auto block h-6 w-6 rounded-b-lg rounded-t-sm bg-[#39AFC8]" /><span className="mt-2 block text-sm font-extrabold">Water</span><input aria-label="Water intake" type="number" min="0" value={entry.water} onChange={(event) => update({ water: event.target.value })} placeholder="ml" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
          <label className="rounded-2xl border border-line bg-white p-3 text-center"><span className="mx-auto block h-6 w-6 text-lg">°C</span><span className="mt-2 block text-sm font-extrabold">Temperature</span><input aria-label="Body temperature" type="number" min="30" max="45" step="0.1" value={entry.bodyTemperature} onChange={(event) => update({ bodyTemperature: event.target.value })} placeholder="°C" className="mt-2 h-8 w-full rounded-lg border border-line text-center text-xs outline-none" /></label>
        </div>
      </section>

      <section className="mt-7">
        <h2 className="text-lg font-extrabold">Notes</h2>
        <textarea value={entry.notes} onChange={(event) => update({ notes: event.target.value })} placeholder="Add a note for this day..." className="mt-3 h-28 w-full resize-none rounded-xl border border-line bg-white p-4 text-sm outline-none focus:border-accent" />
      </section>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4"><div><p className="text-sm text-ink/55">Entries are saved to your MediFile account.</p>{loading && <p role="status" className="mt-1 text-xs text-ink/45">Loading symptom entries...</p>}{error && <p role="alert" className="mt-1 text-xs text-error">{error}</p>}{saveMessage && <p role="status" className="mt-1 text-xs font-bold text-success">{saveMessage}</p>}</div><div className="flex gap-2"><button type="button" disabled={saving || loading} onClick={() => void saveEntry()} className="h-10 rounded-lg bg-accent-dark px-4 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save symptoms'}</button><button type="button" disabled={saving || loading} onClick={() => void clearDay()} className="h-10 rounded-lg border border-error px-3 text-sm font-bold text-error disabled:opacity-50">Clear day</button></div></div>
    </div>
  </div>
}
