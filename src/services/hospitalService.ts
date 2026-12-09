import { supabase } from '@/lib/supabase'
import { resolveShare } from '@/services/sharingService'

export async function registerHospital(input: {
  name: string
  registrationNumber: string
  address?: string
  phone?: string
  email?: string
}) {
  const { data, error } = await supabase.functions.invoke('register-hospital', {
    body: {
      name: input.name,
      registration_number: input.registrationNumber,
      address: input.address,
      phone: input.phone,
      email: input.email,
    },
  })
  if (error) throw error
  return data
}

export async function resolveMediFileCode(code: string) {
  return resolveShare(code, 'patient')
}

export async function listHospitalPatientRequests(hospitalId: string) {
  const { data, error } = await supabase.rpc('list_hospital_patient_requests')
    .eq('hospital_id', hospitalId)
  if (error) throw error
  return data as Array<{
    hospital_id: string
    request_id: string
    patient_profile_id: string
    patient_name: string
    purpose: string
    categories: string[]
    request_status: string
    requested_duration_hours: number
    created_at: string
    permission_expires_at: string | null
  }>
}

export async function uploadHospitalRecord(input: {
  hospitalId: string
  patientId: string
  title: string
  category: 'blood_test' | 'prescription' | 'discharge_summary' | 'other'
  date: string
}) {
  const { data, error } = await supabase.functions.invoke('hospital-upload-record', {
    body: {
      hospital_id: input.hospitalId,
      patient_profile_id: input.patientId,
      title: input.title,
      category: input.category,
      record_date: input.date,
    },
  })
  if (error) throw error
  return data
}

export async function getHospitalProfile(hospitalId: string) {
  const { data, error } = await supabase.from('hospitals')
    .select('id,name,registration_number,address,phone,email,website,status')
    .eq('id', hospitalId)
    .single()
  if (error) throw error
  return data
}

export async function saveHospitalProfile(input: {
  hospitalId: string
  name: string
  address: string
  phone: string
  email: string
  website: string
}) {
  const { data, error } = await supabase.rpc('save_hospital_profile', {
    target_hospital: input.hospitalId,
    hospital_name: input.name,
    hospital_address: input.address,
    hospital_phone: input.phone,
    hospital_email: input.email,
    hospital_website: input.website,
  })
  if (error) throw error
  return data
}

export async function listHospitalDoctors(hospitalId: string) {
  const { data, error } = await supabase.from('hospital_staff')
    .select('profile_id,is_active,profiles!inner(full_name,email,phone,doctor_profiles!inner(qualification,experience_years,registration_number,specialization,availability))')
    .eq('hospital_id', hospitalId)
    .eq('staff_role', 'doctor')
    .eq('is_active', true)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
    const doctor = Array.isArray(profile.doctor_profiles) ? profile.doctor_profiles[0] : profile.doctor_profiles
    return {
      id: row.profile_id,
      fullName: profile.full_name,
      email: profile.email ?? '',
      phone: profile.phone ?? '',
      qualification: doctor.qualification,
      experience: String(doctor.experience_years),
      registrationNumber: doctor.registration_number,
      specialization: doctor.specialization,
      availability: doctor.availability,
    }
  })
}

export async function unlinkDoctorFromHospital(doctorId: string, hospitalId: string) {
  const { error } = await supabase.rpc('unlink_doctor_from_hospital', {
    doctor: doctorId,
    hospital: hospitalId,
  })
  if (error) throw error
}

export async function listHospitalNursingStaff(hospitalId: string) {
  const { data, error } = await supabase.from('hospital_staff')
    .select('profile_id,is_active,staff_role,department,profiles!inner(full_name,email)')
    .eq('hospital_id', hospitalId)
    .in('staff_role', ['nurse', 'paramedical'])
    .eq('is_active', true)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
    return {
      id: row.profile_id,
      fullName: profile.full_name,
      email: profile.email ?? '',
      role: row.staff_role,
      department: row.department ?? 'Unassigned',
      isActive: row.is_active,
    }
  })
}

export async function createHospitalStaffInvitation(input: {
  hospitalId: string
  email: string
  role: 'nurse' | 'paramedical'
  department: string
}) {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const tokenHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const { error } = await supabase.rpc('create_hospital_staff_invitation', {
    target_hospital: input.hospitalId,
    invite_email: input.email.trim().toLowerCase(),
    target_role: input.role,
    target_department: input.department,
    target_token_hash: tokenHash,
  })
  if (error) throw error
  return token
}

export async function acceptHospitalStaffInvitation(token: string) {
  const { error } = await supabase.rpc('accept_hospital_staff_invitation', {
    invitation_token: token,
  })
  if (error) throw error
}

export async function setHospitalStaffActive(input: {
  hospitalId: string
  profileId: string
  active: boolean
}) {
  const { error } = await supabase.rpc('set_hospital_staff_active', {
    target_hospital: input.hospitalId,
    target_profile: input.profileId,
    active: input.active,
  })
  if (error) throw error
}

export async function listHospitalDepartments(hospitalId: string) {
  const { data, error } = await supabase.from('hospital_departments')
    .select('id,name,bed_count,occupied_beds')
    .eq('hospital_id', hospitalId)
    .order('name', { ascending: true })
  if (error) throw error
  return data.map((department) => ({
    id: department.id,
    name: department.name,
    beds: department.bed_count,
    occupied: department.occupied_beds,
  }))
}

export async function createHospitalDepartment(input: {
  hospitalId: string
  name: string
  beds: number
  occupied: number
}) {
  const { error } = await supabase.from('hospital_departments').insert({
    hospital_id: input.hospitalId,
    name: input.name.trim(),
    bed_count: input.beds,
    occupied_beds: input.occupied,
  })
  if (error) throw error
}

export async function updateHospitalDepartment(input: {
  id: string
  beds: number
  occupied: number
}) {
  const { error } = await supabase.from('hospital_departments')
    .update({ bed_count: input.beds, occupied_beds: input.occupied })
    .eq('id', input.id)
    .select('id')
    .single()
  if (error) throw error
}

export async function createHospitalAdmission(input: {
  hospitalId: string
  patientName: string
  department: string
  room: string
  expectedDischargeDate: string | null
}) {
  const { data, error } = await supabase.rpc('create_hospital_admission', {
    target_hospital: input.hospitalId,
    patient_name: input.patientName,
    department: input.department,
    room: input.room,
    expected_discharge_date: input.expectedDischargeDate,
  })
  if (error) throw error
  return data
}

export async function setHospitalAdmissionStatus(input: {
  admissionId: string
  status: 'Admitted' | 'Outpatient' | 'Discharged' | 'Scheduled'
  room?: string
}) {
  const { data, error } = await supabase.rpc('set_hospital_admission_status', {
    admission: input.admissionId,
    target_status: input.status,
    target_room: input.room ?? null,
  })
  if (error) throw error
  return data
}
