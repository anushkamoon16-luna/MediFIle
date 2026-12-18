export type AppointmentStatus = 'Pending' | 'Sent' | 'Accepted' | 'Completed' | 'Cancelled' | 'Rejected'

export type Appointment = {
  id: string | number
  patient: string
  concern: string
  department: string
  doctor: string
  date: string
  time: string
  status: AppointmentStatus
  priority: string
  hospitalName: string
  sentToDoctor?: boolean
  acceptedBy?: string
  requestedBy?: 'patient' | 'hospital'
  notes?: string
  patientProfileId?: string | null
  familyMemberId?: string | null
}

export function localDate(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return localDateFromDate(date)
}

export function localDateFromDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function formatAppointmentTime(time: string) {
  const match = time.match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return time
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]))
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function formatAppointmentDate(date: string) {
  if (date === localDate(0)) return 'Today'
  if (date === localDate(1)) return 'Tomorrow'
  if (date === localDate(-1)) return 'Yesterday'
  return new Date(`${date}T00:00:00`).toLocaleDateString()
}
