export type AppointmentStatus = 'Pending' | 'Sent' | 'Accepted' | 'Completed' | 'Cancelled' | 'Rejected'

export type DemoAppointment = {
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
}

export const demoAppointmentsKey = 'medifile-demo-appointments'

export function localDate(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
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

export const initialDemoAppointments: DemoAppointment[] = [
  {
    id: 1,
    patient: 'Anika Sharma',
    concern: 'Chest pain follow-up',
    department: 'Cardiology',
    doctor: 'Dr. Sarah Johnson',
    date: localDate(0),
    time: '10:30',
    status: 'Sent',
    priority: 'Normal',
    hospitalName: 'City General Hospital',
    sentToDoctor: true,
    requestedBy: 'hospital',
  },
  {
    id: 2,
    patient: 'Rahul Verma',
    concern: 'Migraine evaluation',
    department: 'Neurology',
    doctor: 'Dr. Amit Rao',
    date: localDate(0),
    time: '11:15',
    status: 'Accepted',
    priority: 'Normal',
    hospitalName: 'City General Hospital',
    sentToDoctor: true,
    acceptedBy: 'Dr. Amit Rao',
    requestedBy: 'hospital',
  },
  {
    id: 3,
    patient: 'Meera Patel',
    concern: 'Post-surgery check',
    department: 'Orthopedics',
    doctor: 'Unassigned',
    date: localDate(1),
    time: '14:00',
    status: 'Pending',
    priority: 'Normal',
    hospitalName: 'City General Hospital',
    sentToDoctor: false,
    requestedBy: 'hospital',
  },
]
