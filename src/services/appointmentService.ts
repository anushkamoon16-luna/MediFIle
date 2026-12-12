import { supabase } from '@/lib/supabase'
import type { DemoAppointment } from '@/lib/demoAppointments'
import type { ClinicalSummary } from '@/services/patientDataService'

type AppointmentRow = {
  id: string
  hospital_id: string
  patient_name: string
  patient_profile_id: string | null
  family_member_id: string | null
  concern: string
  department: string
  doctor_profile_id: string | null
  doctor_name: string
  scheduled_date: string
  scheduled_time: string
  status: DemoAppointment['status']
  priority: string
  requested_by: 'hospital' | 'patient'
  accepted_by: string | null
  notes: string | null
  hospitals: { name: string } | Array<{ name: string }> | null
}

function toAppointment(row: AppointmentRow): DemoAppointment & {
  hospitalId: string
  doctorProfileId: string | null
  patientProfileId: string | null
  familyMemberId: string | null
} {
  const hospital = Array.isArray(row.hospitals) ? row.hospitals[0] : row.hospitals
  return {
    id: row.id,
    hospitalId: row.hospital_id,
    doctorProfileId: row.doctor_profile_id,
    patientProfileId: row.patient_profile_id,
    familyMemberId: row.family_member_id,
    patient: row.patient_name,
    concern: row.concern,
    department: row.department,
    doctor: row.doctor_name,
    date: row.scheduled_date,
    time: row.scheduled_time.slice(0, 5),
    status: row.status,
    priority: row.priority,
    hospitalName: hospital?.name ?? '',
    sentToDoctor: row.status !== 'Pending',
    acceptedBy: row.accepted_by ?? undefined,
    requestedBy: row.requested_by,
    notes: row.notes ?? undefined,
  }
}

const appointmentSelection = 'id,hospital_id,patient_name,patient_profile_id,family_member_id,concern,department,doctor_profile_id,doctor_name,scheduled_date,scheduled_time,status,priority,requested_by,accepted_by,notes,hospitals(name)'

export async function listHospitalAppointments(hospitalId: string) {
  const { data, error } = await supabase.from('hospital_appointments')
    .select(appointmentSelection)
    .eq('hospital_id', hospitalId)
    .order('scheduled_date', { ascending: true })
    .order('scheduled_time', { ascending: true })
  if (error) throw error
  return (data as unknown as AppointmentRow[]).map(toAppointment)
}

export async function listDoctorAppointments() {
  const { data, error } = await supabase.from('hospital_appointments')
    .select(appointmentSelection)
    .order('scheduled_date', { ascending: true })
    .order('scheduled_time', { ascending: true })
  if (error) throw error
  return (data as unknown as AppointmentRow[]).map(toAppointment)
}

export async function listPatientAppointments() {
  const { data, error } = await supabase.from('hospital_appointments')
    .select(appointmentSelection)
    .order('scheduled_date', { ascending: true })
    .order('scheduled_time', { ascending: true })
  if (error) throw error
  return (data as unknown as AppointmentRow[]).map(toAppointment)
}

export async function listVerifiedHospitals() {
  const { data, error } = await supabase.from('hospitals')
    .select('id,name')
    .eq('status', 'verified')
    .order('name', { ascending: true })
  if (error) throw error
  return data
}

export async function createPatientAppointment(input: {
  hospitalId: string
  concern: string
  department: string
  date: string
  time: string
}) {
  const { data, error } = await supabase.rpc('create_patient_hospital_appointment', {
    target_hospital: input.hospitalId,
    concern: input.concern,
    department: input.department,
    appointment_date: input.date,
    appointment_time: input.time,
    priority: 'Normal',
  })
  if (error) throw error
  return data as string
}

export async function cancelPatientAppointment(appointmentId: string | number) {
  const { error } = await supabase.from('hospital_appointments')
    .update({ status: 'Cancelled' })
    .eq('id', String(appointmentId))
    .select('id')
    .single()
  if (error) throw error
}

export async function createHospitalAppointment(input: {
  hospitalId: string
  patientName: string
  patientProfileId: string | null
  familyMemberId: string | null
  concern: string
  department: string
  doctorProfileId: string | null
  doctorName: string
  date: string
  time: string
  priority: string
  notes: string
}) {
  const { data, error } = await supabase.from('hospital_appointments').insert({
    hospital_id: input.hospitalId,
    patient_profile_id: input.patientProfileId,
    family_member_id: input.familyMemberId,
    patient_name: input.patientName,
    concern: input.concern,
    department: input.department,
    doctor_profile_id: input.doctorProfileId,
    doctor_name: input.doctorName,
    scheduled_date: input.date,
    scheduled_time: input.time,
    priority: input.priority,
    notes: input.notes,
    status: input.doctorProfileId ? 'Sent' : 'Pending',
  }).select('id').single()
  if (error) throw error
  return data.id as string
}

export async function getDoctorAppointmentPatientSummary(appointmentId: string | number) {
  const { data, error } = await supabase.rpc('get_doctor_appointment_patient_summary', {
    appointment_id: String(appointmentId),
  })
  if (error) throw error
  return data as ClinicalSummary
}

export async function listDoctorAppointmentNotifications() {
  const { data, error } = await supabase.from('notifications')
    .select('id,title,body,link,read_at,created_at')
    .eq('type', 'appointment_request')
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return data
}

export async function markDoctorNotificationRead(notificationId: string) {
  const { error } = await supabase.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .is('read_at', null)
    .select('id')
    .single()
  if (error) throw error
}

export async function respondToHospitalAppointment(
  appointmentId: string | number,
  response: 'Accepted' | 'Rejected' | 'Completed',
) {
  const { error } = await supabase.rpc('respond_to_hospital_appointment', {
    appointment_id: String(appointmentId),
    response,
  })
  if (error) throw error
}

export async function rescheduleDoctorAppointment(
  appointmentId: string | number,
  date: string,
  time: string,
) {
  const { error } = await supabase.rpc('reschedule_hospital_appointment', {
    appointment_id: String(appointmentId),
    scheduled_date: date,
    scheduled_time: time,
  })
  if (error) throw error
}

export async function updateHospitalAppointment(
  appointmentId: string | number,
  changes: Partial<{
    status: DemoAppointment['status']
    doctorProfileId: string | null
    doctorName: string
    date: string
    time: string
    acceptedBy: string | null
  }>,
) {
  const update: Record<string, string | null> = {}
  if (changes.status !== undefined) update.status = changes.status
  if (changes.doctorProfileId !== undefined) update.doctor_profile_id = changes.doctorProfileId
  if (changes.doctorName !== undefined) update.doctor_name = changes.doctorName
  if (changes.date !== undefined) update.scheduled_date = changes.date
  if (changes.time !== undefined) update.scheduled_time = changes.time
  if (changes.acceptedBy !== undefined) update.accepted_by = changes.acceptedBy
  const { error } = await supabase.from('hospital_appointments')
    .update(update)
    .eq('id', String(appointmentId))
    .select('id')
    .single()
  if (error) throw error
}
