import { supabase } from '@/lib/supabase'

export type PatientProfile = {
  id: string
  name: string
  dob: string
  phone: string
  email: string
  bloodGroup: string
  height: string
  weight: string
}

export type DoctorProfile = {
  profileId: string
  fullName: string
  phone: string
  qualification: string
  experience: string
  registrationNumber: string
  specialization: string
  availability: string
  history: string
}

export async function getPatientProfile(): Promise<PatientProfile> {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Sign in to view your profile.')

  const [{ data: profile, error: profileError }, { data: health, error: healthError }] = await Promise.all([
    supabase.from('profiles').select('id,full_name,dob,phone,email').eq('id', authData.user.id).single(),
    supabase.from('health_profile').select('blood_group,height_cm,weight_kg').eq('profile_id', authData.user.id).maybeSingle(),
  ])
  if (profileError) throw profileError
  if (healthError) throw healthError
  return {
    id: profile.id,
    name: profile.full_name,
    dob: profile.dob ?? '',
    phone: profile.phone ?? '',
    email: profile.email ?? authData.user.email ?? '',
    bloodGroup: health?.blood_group ?? '',
    height: health?.height_cm?.toString() ?? '',
    weight: health?.weight_kg?.toString() ?? '',
  }
}

export async function savePatientProfile(profile: Omit<PatientProfile, 'id'>) {
  const { error } = await supabase.rpc('save_profile', {
    full_name: profile.name.trim(),
    dob: profile.dob || null,
    phone: profile.phone || null,
    email: profile.email || null,
    blood_group: profile.bloodGroup || null,
    height_cm: profile.height ? Number(profile.height) : null,
    weight_kg: profile.weight ? Number(profile.weight) : null,
  })
  if (error) throw error
}

export async function getDoctorProfile(): Promise<DoctorProfile> {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Sign in to view your doctor profile.')

  const [{ data: profile, error: profileError }, { data: doctor, error: doctorError }] = await Promise.all([
    supabase.from('profiles').select('id,full_name,phone').eq('id', authData.user.id).single(),
    supabase.from('doctor_profiles').select('qualification,experience_years,registration_number,specialization,availability,professional_history').eq('profile_id', authData.user.id).single(),
  ])
  if (profileError) throw profileError
  if (doctorError) throw doctorError
  return {
    profileId: profile.id,
    fullName: profile.full_name,
    phone: profile.phone ?? '',
    qualification: doctor.qualification,
    experience: String(doctor.experience_years),
    registrationNumber: doctor.registration_number,
    specialization: doctor.specialization,
    availability: doctor.availability,
    history: doctor.professional_history,
  }
}

export async function registerDoctorProfile(input: {
  qualification: string
  experienceYears: number
  registrationNumber: string
  specialization: string
}) {
  const { error } = await supabase.rpc('register_doctor', {
    qualification: input.qualification,
    experience_years: input.experienceYears,
    registration_number: input.registrationNumber,
    specialization: input.specialization,
  })
  if (error) throw error
}

export async function saveDoctorProfile(input: Omit<DoctorProfile, 'profileId' | 'registrationNumber'>) {
  const { error } = await supabase.rpc('save_doctor_profile', {
    full_name: input.fullName,
    phone: input.phone,
    qualification: input.qualification,
    experience_years: Number(input.experience),
    specialization: input.specialization,
    availability: input.availability,
    professional_history: input.history,
  })
  if (error) throw error
}
